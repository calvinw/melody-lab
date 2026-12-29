import { type CSSProperties, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Brush, ChevronsDown, ChevronsUp, Download, Eraser, Keyboard, PanelRightClose, PanelRightOpen, Pencil, Piano, Play, Redo2, Shuffle, Square, SquareDashedMousePointer, Trash2, Undo2 } from 'lucide-react'
import { Tabs } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import * as act from './editor/actions.ts'
import { NOTES } from './editor/colors.ts'
import { ChordsPanel } from './editor/ChordsPanel.tsx'
import { PianoRoll } from './editor/PianoRoll.tsx'
import { Pick } from './editor/Pick.tsx'
import { SideHandle } from './editor/SideHandle.tsx'
import { useMidi } from './editor/hands.ts'
import { useKeys } from './editor/useKeys.ts'
import { useSmall } from './editor/useMedia.ts'
import { Phone } from './Phone.tsx'
import { SettingsPanel } from './SettingsPanel.tsx'
import { toggle } from './player.ts'
import type { Feel } from './rules/generate.ts'
import { BAR, melodyOf, PPQ, type Melody } from './rules/theory.ts'
import { canRedo, canUndo, endOf, loopOf, placed, redo, set, undo, useStore, type State, type Tab, type Tool } from './store.ts'

const cmd = /Mac|iP(hone|ad)/.test(navigator.userAgent) ? '⌘' : 'Ctrl+'
const alt = cmd === '⌘' ? '⌥' : 'Alt '
const TOOLS: [Tool, string, string, ReactNode][] = [
  ['draw', 'Draw', 'P', <Pencil key="i" />], ['paint', 'Paint', 'B', <Brush key="i" />],
  ['select', 'Select', 'E', <SquareDashedMousePointer key="i" />], ['erase', 'Delete', 'D', <Eraser key="i" />], ['live', 'Live', 'L', <Piano key="i" />],
]
const MOVES: [1 | -1, boolean, string, string, ReactNode][] = [
  [-1, true, 'Down an octave', `${alt}Shift ↓`, <ChevronsDown key="i" />], [-1, false, 'Down a step', `${alt}↓`, <ArrowDown key="i" />],
  [1, false, 'Up a step', `${alt}↑`, <ArrowUp key="i" />], [1, true, 'Up an octave', `${alt}Shift ↑`, <ChevronsUp key="i" />],
]
const KEYS: [string, string][] = [
  ['Click an empty spot', 'Draw a note; keep holding to move it'], ['Drag a note', 'Move it (with Draw or Select; Paint always paints)'], ['Drag its right edge', 'Make it longer or shorter'],
  ['Shift click an empty spot', 'Draw a free note, outside the rules'], ['Double-click a note', 'Free it, or snap it again (F for selected notes)'], ['Press Shift during a drag', 'Free the note as you drag'],
  ['Right-click', 'Delete (drag to delete several)'], [`${cmd} drag`, 'Select with a box'], [`${cmd} Shift click`, 'Add or remove one note'],
  ['Shift drag a note', 'Drag a copy'], ['Hold Option / Alt', 'Ignore the grid while dragging'], [`${cmd}A  ${cmd}D`, 'Select all, select none'],
  [`${cmd}C  ${cmd}X  ${cmd}V`, 'Copy, cut, paste'], [`${cmd}B`, 'Repeat right after'], ['Delete', 'Delete the selected notes'],
  ['Shift ↑ ↓', 'Next pitch up or down'], [`${cmd} ↑ ↓`, 'Up or down an octave'], [`${alt}↑ ↓`, 'Move the whole melody up or down: about one chord note, or a semitone with Snap to chords off'], [`${alt}Shift ↑ ↓`, 'Move the whole melody an octave'], ['Shift ← →', 'Move by one grid step'], ['Shift Q', 'Move note starts to the grid'],
  [`${cmd} wheel, or pinch`, 'Zoom in or out (PageUp, PageDown)'], [`${cmd} ${alt}wheel`, 'Taller or shorter rows'], ['Shift 1  2  4', 'Show one bar, four bars, or all of them'],
  ['Strip above the piano roll', 'Drag the box to scroll, its ends to zoom; double-click to show everything'],
  ['L', 'Live tool: play by hand with the chord of the bar you are in; nothing is added'], ['Z to M, Q to I, in Live', 'Play the computer keys as a piano; ↑ ↓ change the octave, ← → the bar when stopped'], ['Esc', 'Leave Live'], ['Live with a paint rhythm', 'Hold the mouse or a key, and it plays in that rhythm'],
  ['S', 'Hide or show the sidebar'],
  ['Drag across the bar numbers', 'Loop that stretch; drag either end to change it'], ['Click a bar number', 'Loop that bar'], ['Drag the loop', 'Move it'], ['Click the loop, or Esc', 'Remove it, to loop the whole song again'],
  [`${cmd} Enter`, 'Loop around the selected notes'], ['Space', 'Play or stop'], [`${cmd}Z  ${cmd}Shift Z`, 'Undo, redo'], ['1  2', 'Draw in melody 1 or 2; selected notes move to it'], ['P  B  E  D', 'Draw, Paint, Select, Delete tools'],
]

const span = (s: State) => {
  const l = loopOf(s)
  if (l[0] === 0 && l[1] === endOf(s.song)) return `Looping all ${s.song.bars} bars`
  if (l[0] % BAR === 0 && l[1] % BAR === 0) return l[1] - l[0] === BAR ? `Looping bar ${l[0] / BAR + 1}` : `Looping bars ${l[0] / BAR + 1} to ${l[1] / BAR}`
  const at = (t: number) => `bar ${Math.floor(t / BAR) + 1} beat ${(t % BAR) / PPQ + 1}`
  return `Looping ${at(l[0])} to ${at(l[1] - PPQ)}`
}

export default function App() {
  useKeys()
  useMidi()
  return useSmall() ? <Phone /> : <Desktop />
}

function Desktop() {
  const s = useStore(), { song } = s
  const notes = placed(s)
  const steps = notes.filter((n) => n.why === 'passing' || n.why === 'neighbor').length
  const [from, to] = act.randomBars(), some = to - from < song.bars

  const random = `Random melody ${s.melody}${some ? `, bar${to - from > 1 ? `s ${from + 1}–${to}` : ` ${from + 1}`}` : ''}`
  return (
    <div className="flex h-dvh flex-col gap-3 p-3">
      <header className="flex flex-wrap items-end gap-x-3 gap-y-2">
        <h1 className="mr-2 self-center text-xl font-bold">Melody Lab</h1>
        <div className="ml-auto flex gap-2">
          <Dialog>
            <DialogTrigger asChild><Button variant="secondary"><Keyboard />Shortcuts</Button></DialogTrigger>
            <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-xl">
              <DialogHeader><DialogTitle>Mouse and keys</DialogTitle><DialogDescription>These follow LYNX SHARE and FL Studio.</DialogDescription></DialogHeader>
              <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-sm">
                {KEYS.map(([k, v]) => <div key={k} className="contents"><dt className="font-medium">{k}</dt><dd className="text-muted-foreground">{v}</dd></div>)}
              </dl>
            </DialogContent>
          </Dialog>
          <Button variant="secondary" onClick={act.download}><Download />MIDI</Button>
        </div>
      </header>

      <div className="flex flex-wrap items-end gap-x-3 gap-y-2" role="toolbar" aria-label="Editor">
        <Button className="w-24" onClick={toggle}>{s.playing ? <><Square />Stop</> : <><Play />Play</>}</Button>
        <ToggleGroup type="single" variant="outline" spacing={0} value={s.tool} onValueChange={(v) => v && act.chooseTool(v as Tool)} aria-label="Tool">
          {TOOLS.map(([t, name, key, icon]) => <ToggleGroupItem key={t} value={t} title={`${name} (${key})`} className="gap-1.5 data-[state=on]:bg-foreground data-[state=on]:text-background">{icon}{name}</ToggleGroupItem>)}
        </ToggleGroup>
        <Pick label="Paint rhythm" className="w-32" value={s.paint} onChange={(v) => set({ paint: v as State['paint'], tool: s.tool === 'live' ? 'live' : 'paint' })} options={[['last', 'Last length'], ['calm', 'Calm'], ['medium', 'Medium'], ['busy', 'Busy']]} />
        <div className="grid gap-1">
          <span id="melody" className="text-xs text-muted-foreground">Melody</span>
          <ToggleGroup type="single" variant="outline" spacing={0} value={String(s.melody)} aria-labelledby="melody" onValueChange={(v) => act.chooseMelody((+v || s.melody) as Melody)}>
            {([1, 2] as const).map((m) => <ToggleGroupItem key={m} value={String(m)} aria-label={`Melody ${m}`} title={`Draw in melody ${m}, or give it the selected notes (${m})`} className="gap-1.5 data-[state=on]:bg-foreground data-[state=on]:text-background"><span className="size-3 rounded-sm" style={{ background: NOTES[m] }} />{m}</ToggleGroupItem>)}
          </ToggleGroup>
        </div>
        <div className="grid gap-1">
          <span id="move" className="text-xs text-muted-foreground">Move melody {s.melody}</span>
          <div className="flex gap-1" role="group" aria-labelledby="move">
            {MOVES.map(([dir, octave, name, key, icon]) => <Button key={name} variant="secondary" size="icon" aria-label={name} title={`${name} (${key})`} disabled={!notes.some((n) => melodyOf(n) === s.melody)} onClick={() => act.moveMelody(dir, octave)}>{icon}</Button>)}
          </div>
        </div>
        <Pick label="Random feel" className="w-26" value={s.feel} onChange={(v) => set({ feel: v as Feel })} options={[['calm', 'Calm'], ['medium', 'Medium'], ['busy', 'Busy']]} />
        {/* the bars are not on the button: a longer name could wrap the toolbar and make the piano roll jump */}
        <Button variant="secondary" onClick={act.randomise} aria-label={random} title={random}><Shuffle />Random</Button>
        <div className="flex gap-2">
          <Button variant="secondary" size="icon" aria-label="Undo" title={`Undo (${cmd}Z)`} disabled={!canUndo()} onClick={undo}><Undo2 /></Button>
          <Button variant="secondary" size="icon" aria-label="Redo" title={`Redo (${cmd}Shift Z)`} disabled={!canRedo()} onClick={redo}><Redo2 /></Button>
          <Button variant="secondary" disabled={!notes.length} onClick={act.clear}><Trash2 />Clear</Button>
        </div>
        <Button variant="secondary" className="ml-auto" aria-expanded={!s.sideHidden} title={`${s.sideHidden ? 'Show' : 'Hide'} the sidebar (S)`} onClick={() => set({ sideHidden: !s.sideHidden })}>{s.sideHidden ? <PanelRightOpen /> : <PanelRightClose />}{s.sideHidden ? 'Show sidebar' : 'Hide sidebar'}</Button>
      </div>

      <main className={`grid min-h-0 flex-1 gap-3 ${s.sideHidden ? 'grid-cols-[minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)_clamp(320px,var(--side),50vw)]'}`} style={{ '--side': `${s.side}px` } as CSSProperties}>
        <div className="min-h-0"><PianoRoll /></div>
        {!s.sideHidden && <div className="relative min-h-0"><SideHandle /><Tabs.Root asChild value={s.tab} onValueChange={(tab) => set({ tab: tab as Tab })}><aside className="flex h-full flex-col gap-2.5 overflow-auto rounded-lg border border-white/10 bg-card p-4" aria-label="Settings">
          <Tabs.List className="grid shrink-0 grid-cols-2 rounded-md border border-white/10 bg-background p-0.5" aria-label="Sidebar">
            {([['settings', 'Settings'], ['chords', 'Chords']] as const).map(([t, name]) => <Tabs.Trigger key={t} value={t} className="rounded-sm py-1 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-foreground data-[state=active]:text-background">{name}</Tabs.Trigger>)}
          </Tabs.List>
          <Tabs.Content value="chords" className="flex flex-col gap-2.5 outline-none"><ChordsPanel /></Tabs.Content>
          <Tabs.Content value="settings" className="flex flex-col gap-2.5 outline-none">
          <SettingsPanel />
          </Tabs.Content>
        </aside></Tabs.Root></div>}
      </main>
      <footer className="flex flex-wrap justify-between gap-x-6 text-sm text-muted-foreground">
        <p role="status">{s.message || `${notes.length} notes, ${steps} of them passing or neighbor notes.${s.selected.size ? ` ${s.selected.size} selected.` : ''}`}</p>
        <p data-testid="loop">{span(s)}</p>
      </footer>
    </div>
  )
}

