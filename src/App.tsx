import { type CSSProperties, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Brush, Check, ChevronsDown, ChevronsUp, Download, Eraser, Keyboard, Magnet, Pencil, Play, Redo2, Shuffle, Square, SquareDashedMousePointer, Trash2, Undo2, Unlink } from 'lucide-react'
import { Tabs } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Slider } from '@/components/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import * as act from './editor/actions.ts'
import { chordColor, NOTES, ROWS } from './editor/colors.ts'
import { ChordsPanel } from './editor/ChordsPanel.tsx'
import { PianoRoll } from './editor/PianoRoll.tsx'
import { Knob } from './editor/Knob.tsx'
import { Pick } from './editor/Pick.tsx'
import { SideHandle } from './editor/SideHandle.tsx'
import { Toggle } from './editor/Toggle.tsx'
import { useKeys } from './editor/useKeys.ts'
import { INSTRUMENTS, PAD, type ChordSound, type Instrument } from './instruments.ts'
import { toggle } from './player.ts'
import type { Feel } from './rules/generate.ts'
import { explain } from './rules/explain.ts'
import type { Rules } from './rules/rules.ts'
import { BAR, melodyOf, PPQ, type Melody } from './rules/theory.ts'
import { canRedo, canUndo, endOf, loopOf, placed, redo, ruleSong, set, undo, useStore, type LoopMode, type State, type Tab, type Tool, type Track } from './store.ts'

const cmd = /Mac|iP(hone|ad)/.test(navigator.userAgent) ? '⌘' : 'Ctrl+'
const alt = cmd === '⌘' ? '⌥' : 'Alt '
const TOOLS: [Tool, string, string, ReactNode][] = [
  ['draw', 'Draw', 'P', <Pencil key="i" />], ['paint', 'Paint', 'B', <Brush key="i" />],
  ['select', 'Select', 'E', <SquareDashedMousePointer key="i" />], ['erase', 'Delete', 'D', <Eraser key="i" />],
]
const MOVES: [1 | -1, boolean, string, string, ReactNode][] = [
  [-1, true, 'Down an octave', `${alt}Shift ↓`, <ChevronsDown key="i" />], [-1, false, 'Down a step', `${alt}↓`, <ArrowDown key="i" />],
  [1, false, 'Up a step', `${alt}↑`, <ArrowUp key="i" />], [1, true, 'Up an octave', `${alt}Shift ↑`, <ChevronsUp key="i" />],
]
const STEPS: [string, string][] = [[String(PPQ), '1 beat'], [String(PPQ / 2), '1/2 beat'], [String(PPQ / 3), '1/3 beat'], [String(PPQ / 4), '1/4 beat'], [String(PPQ / 8), '1/8 beat']]
const KEYS: [string, string][] = [
  ['Click an empty spot', 'Draw a note; keep holding to move it'], ['Drag a note', 'Move it (with Draw or Select; Paint always paints)'], ['Drag its right edge', 'Make it longer or shorter'],
  ['Shift click an empty spot', 'Draw a free note, outside the rules'], ['Double-click a note', 'Free it, or snap it again (F for selected notes)'], ['Press Shift during a drag', 'Free the note as you drag'],
  ['Right-click', 'Delete (drag to delete several)'], [`${cmd} drag`, 'Select with a box'], [`${cmd} Shift click`, 'Add or remove one note'],
  ['Shift drag a note', 'Drag a copy'], ['Hold Option / Alt', 'Ignore the grid while dragging'], [`${cmd}A  ${cmd}D`, 'Select all, select none'],
  [`${cmd}C  ${cmd}X  ${cmd}V`, 'Copy, cut, paste'], [`${cmd}B`, 'Repeat right after'], ['Delete', 'Delete the selected notes'],
  ['Shift ↑ ↓', 'Next pitch up or down'], [`${cmd} ↑ ↓`, 'Up or down an octave'], [`${alt}↑ ↓`, 'Move the whole melody up or down: about one chord note, or a semitone with Snap to chords off'], [`${alt}Shift ↑ ↓`, 'Move the whole melody an octave'], ['Shift ← →', 'Move by one grid step'], ['Shift Q', 'Move note starts to the grid'],
  ['Drag across the bar numbers', 'Loop that stretch; drag either end to change it'], ['Click a bar number', 'Loop that bar; click again for the whole song'],
  [`${cmd} Enter`, 'Loop around the selected notes'], ['Space', 'Play or stop'], [`${cmd}Z  ${cmd}Shift Z`, 'Undo, redo'], ['1  2', 'Draw in melody 1 or 2; selected notes move to it'], ['P  B  E  D', 'Draw, Paint, Select, Delete tools'],
]

/** Turns one part on or off: a circle, filled while the part is on. */
function PartButton({ track, name, on }: { track: Track; name: string; on: boolean }) {
  return (
    <button type="button" aria-label={`${name} on`} aria-pressed={on} title={`${name} is ${on ? 'on. Click to turn it off.' : 'off. Click to turn it on.'}`} onClick={() => act.togglePart(track)}
      className="group flex size-8 items-center justify-center rounded-md border border-input outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-ring">
      <span className={`size-3.5 rounded-full border-2 border-[#c3c7d0] group-hover:border-white ${on ? 'bg-[#c3c7d0] group-hover:bg-white' : ''}`} />
    </button>
  )
}
const span = (s: State) => {
  const l = loopOf(s)
  if (!l) return 'Plays once'
  if (l[0] === 0 && l[1] === endOf(s.song)) return `Looping all ${s.song.bars} bars`
  if (l[0] % BAR === 0 && l[1] % BAR === 0) return l[1] - l[0] === BAR ? `Looping bar ${l[0] / BAR + 1}` : `Looping bars ${l[0] / BAR + 1} to ${l[1] / BAR}`
  const at = (t: number) => `bar ${Math.floor(t / BAR) + 1} beat ${(t % BAR) / PPQ + 1}`
  return `Looping ${at(l[0])} to ${at(l[1] - PPQ)}`
}

export default function App() {
  const s = useStore(), { song, rules } = s
  useKeys()
  const notes = placed(s), rule = (change: Partial<Rules>) => set({ rules: { ...rules, ...change } })
  const one = s.selected.size === 1 ? notes.find((n) => s.selected.has(n.id)) : undefined
  const steps = notes.filter((n) => n.why === 'passing' || n.why === 'neighbor').length
  const [from, to] = act.randomBars(), some = to - from < song.bars
  const allFree = s.selected.size > 0 && notes.filter((n) => s.selected.has(n.id)).every((n) => n.free)

  return (
    <div className="flex min-h-dvh flex-col gap-3 p-3 lg:h-dvh">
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
        <ToggleGroup type="single" variant="outline" spacing={0} value={s.tool} onValueChange={(v) => v && set({ tool: v as Tool })} aria-label="Tool">
          {TOOLS.map(([t, name, key, icon]) => <ToggleGroupItem key={t} value={t} title={`${name} (${key})`} className="gap-1.5 data-[state=on]:bg-foreground data-[state=on]:text-background">{icon}{name}</ToggleGroupItem>)}
        </ToggleGroup>
        <Pick label="Paint rhythm" className="w-32" value={s.paint} onChange={(v) => set({ paint: v as State['paint'], tool: 'paint' })} options={[['last', 'Last length'], ['calm', 'Calm'], ['medium', 'Medium'], ['busy', 'Busy']]} />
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
        <Button variant="secondary" onClick={act.randomise}><Shuffle />{`Random melody ${s.melody}`}{some && `, bar${to - from > 1 ? `s ${from + 1}–${to}` : ` ${from + 1}`}`}</Button>
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" size="icon" aria-label="Undo" title={`Undo (${cmd}Z)`} disabled={!canUndo()} onClick={undo}><Undo2 /></Button>
          <Button variant="secondary" size="icon" aria-label="Redo" title={`Redo (${cmd}Shift Z)`} disabled={!canRedo()} onClick={redo}><Redo2 /></Button>
          <Button variant="secondary" disabled={!notes.length} onClick={act.clear}><Trash2 />Clear</Button>
        </div>
      </div>

      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_clamp(320px,var(--side),50vw)]" style={{ '--side': `${s.side}px` } as CSSProperties}>
        <div className="h-[65dvh] min-h-0 lg:h-auto"><PianoRoll /></div>
        <div className="relative min-h-0"><SideHandle /><Tabs.Root asChild value={s.tab} onValueChange={(tab) => set({ tab: tab as Tab })}><aside className="flex h-full flex-col gap-2.5 overflow-auto rounded-lg border border-white/10 bg-card p-4" aria-label="Settings">
          <Tabs.List className="grid shrink-0 grid-cols-2 rounded-md border border-white/10 bg-background p-0.5" aria-label="Sidebar">
            {([['settings', 'Settings'], ['chords', 'Chords']] as const).map(([t, name]) => <Tabs.Trigger key={t} value={t} className="rounded-sm py-1 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-foreground data-[state=active]:text-background">{name}</Tabs.Trigger>)}
          </Tabs.List>
          <Tabs.Content value="chords" className="flex flex-col gap-2.5 outline-none"><ChordsPanel /></Tabs.Content>
          <Tabs.Content value="settings" className="flex flex-col gap-2.5 outline-none">
          <h2 className="font-semibold">Song</h2>
          <Pick beside label="Length" value={String(song.bars)} onChange={(v) => act.setBars(+v as 4 | 8)} options={[['4', '4 bars'], ['8', '8 bars']]} />
          <div className="grid h-8 grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-2 text-sm">
            <span id="tempo" className="font-medium">Tempo</span>
            <Slider aria-labelledby="tempo" min={50} max={180} step={1} value={[s.bpm]} onValueChange={([bpm]) => set({ bpm })} />
            <span className="w-16 text-right text-muted-foreground tabular-nums">{s.bpm} BPM</span>
          </div>
          <hr />
          <h2 className="font-semibold">Editing</h2>
          <Pick beside label="Grid" value={String(s.step)} onChange={(v) => set({ step: +v })} options={STEPS} />
          <Pick beside label="Loop" value={s.loopMode} onChange={(v) => set({ loopMode: v as LoopMode, ...(v === 'follow' ? { range: [0, endOf(song)] as [number, number] } : {}) })}
            options={[['all', `All ${song.bars} bars`], ['follow', "Bar I'm editing"], ['range', 'Picked on ruler'], ['off', 'Off']]} />
          <Toggle label="Hear notes as you edit" note="Plays each note you draw or move." checked={s.hearEdits} onChange={(hearEdits) => set({ hearEdits })} />
          <Toggle label="Show chords as played" note="Brighter blocks on the notes you hear." checked={s.showPlayed} onChange={(showPlayed) => set({ showPlayed })} />
          <Toggle label="Show root notes" note="A lighter shade for each chord's root." checked={s.showRoots} onChange={(showRoots) => set({ showRoots })} />
          <hr />
          <h2 className="font-semibold">Sound</h2>
          {([1, 2] as const).map((m) => <Pick beside key={m} label={`Melody ${m}`} before={<><Knob track={m} name={`Melody ${m}`} color={NOTES[m]} /><PartButton track={m} name={`Melody ${m}`} on={s.on[m]} /></>} value={s.sounds[m]} onChange={(v) => act.setSound(m, v as Instrument)} options={Object.entries(INSTRUMENTS).map(([k, i]) => [k, i.label])} />)}
          <Pick beside label="Chords" before={<><Knob track="chords" name="Chords" color="#7fb0e6" /><PartButton track="chords" name="Chords" on={s.on.chords} /></>} value={s.chordSound} onChange={(v) => act.setChordSound(v as ChordSound)} options={[['pad', PAD.label], ...Object.entries(INSTRUMENTS).map(([k, i]): [string, string] => [k, i.label])]} />
          <hr />
          <h2 className="font-semibold">Rules</h2>
          <Toggle label="Snap to chords" note="Notes go to the nearest colored row. Off shows them as you drew them." checked={rules.snap} onChange={act.setSnap} />
          <Button variant="secondary" title="Makes the snapped notes your melody, in place of the ones you drew" disabled={!notes.some((n) => n.key !== n.drawn)} onClick={act.keepSnapped}><Check />Keep snapped notes</Button>
          <Toggle label="One note at a time" note="Painting keeps each melody to a single line. Painting over notes replaces them." checked={s.single} onChange={(single) => set({ single })} />
          <Toggle label="Keep passing notes" note="Quick steps between two notes, like C D E." checked={rules.passing} disabled={!rules.snap} onChange={(passing) => rule({ passing })} />
          <Toggle label="Keep neighbor notes" note="Quick steps out and back, like C D C." checked={rules.neighbor} disabled={!rules.snap} onChange={(neighbor) => rule({ neighbor })} />
          <Pick beside label="Quick is" value={String(rules.quickest)} onChange={(v) => rule({ quickest: +v })} options={[[String(PPQ / 4), 'Up to 1/4 beat'], [String(PPQ / 2), 'Up to 1/2 beat'], [String((PPQ * 3) / 4), 'Up to 3/4 beat']]} />
          <Button variant="secondary" disabled={!s.selected.size || !rules.snap} onClick={() => act.toggleFree()}>{allFree ? <Magnet /> : <Unlink />}{allFree ? 'Snap selected notes again' : 'Free selected notes'}</Button>
          <p className="text-sm" data-testid="why">{one ? explain(one, notes, ruleSong(song).blocks) : `Select one note (${cmd} click) to see why it is where it is.`}</p>
          <hr />
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-muted-foreground" aria-label="Colors">
            {s.showRoots && <li className="flex items-center gap-2"><Swatches of="root" />Chord's root</li>}
            {s.showPlayed && <li className="flex items-center gap-2"><Swatches of="played" />Chord as played</li>}
            <li className="flex items-center gap-2"><Swatches of="chord" />Chord notes</li>
            <li className="flex items-center gap-2"><span className="h-3 w-5 shrink-0 rounded-sm border border-white/15" style={{ background: ROWS.key }} />In the key</li>
            <li className="flex items-center gap-2"><span className="h-3 w-5 shrink-0 rounded-sm border border-white/15" style={{ background: ROWS.outside }} />Outside the key</li>
            <li className="col-span-2 flex items-center gap-2"><span className="flex h-3 w-5 shrink-0 items-center justify-end rounded-sm pr-0.5" style={{ background: NOTES[1] }}><span className="size-1.5 rounded-full bg-[#141519]" /></span>Dot: a free note, outside the rules</li>
          </ul>
          </Tabs.Content>
        </aside></Tabs.Root></div>
      </main>
      <footer className="flex flex-wrap justify-between gap-x-6 text-sm text-muted-foreground">
        <p role="status">{s.message || `${notes.length} notes, ${steps} of them passing or neighbor notes.${s.selected.size ? ` ${s.selected.size} selected.` : ''}`}</p>
        <p data-testid="loop">{span(s)}</p>
      </footer>
    </div>
  )
}

/** The four chord colors side by side, for the color key. */
function Swatches({ of }: { of: 'root' | 'chord' | 'played' }) {
  return <span className="flex h-3 shrink-0 overflow-hidden rounded-sm">{[0, 1, 2, 3].map((i) => <span key={i} className="w-2.5" style={{ background: chordColor(i)[of] }} />)}</span>
}
