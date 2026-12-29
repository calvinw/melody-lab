import { useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Brush, Check, ChevronsDown, ChevronsUp, ClipboardPaste, Copy, Download, Eraser, Music, Pencil, Piano, Play, Redo2, Repeat, Scan, Shuffle, SlidersHorizontal, Square, SquareDashedMousePointer, Trash2, Undo2, Unlink, X } from 'lucide-react'
import { Dialog, Tabs } from 'radix-ui'
import { Button } from '@/components/ui/button'
import * as act from './editor/actions.ts'
import { ChordsPanel } from './editor/ChordsPanel.tsx'
import { NOTES } from './editor/colors.ts'
import { LivePanel } from './editor/LivePanel.tsx'
import { PianoRoll } from './editor/PianoRoll.tsx'
import { Pick } from './editor/Pick.tsx'
import { useMedia } from './editor/useMedia.ts'
import { view } from './editor/view.ts'
import { toggle } from './player.ts'
import type { Feel } from './rules/generate.ts'
import { melodyOf } from './rules/theory.ts'
import { SettingsPanel } from './SettingsPanel.tsx'
import { canRedo, canUndo, placed, redo, set, undo, useStore, type State, type Tool } from './store.ts'

const TOOLS: [Tool, string, ReactNode][] = [
  ['paint', 'Paint', <Brush key="i" />], ['draw', 'Draw', <Pencil key="i" />], ['select', 'Select', <SquareDashedMousePointer key="i" />], ['erase', 'Erase', <Eraser key="i" />], ['live', 'Live', <Piano key="i" />],
]
const MOVES: [1 | -1, boolean, string, ReactNode][] = [
  [-1, true, 'Down an octave', <ChevronsDown key="i" />], [-1, false, 'Down a step', <ArrowDown key="i" />], [1, false, 'Up a step', <ArrowUp key="i" />], [1, true, 'Up an octave', <ChevronsUp key="i" />],
]
const SHEETS = [['melody', 'Melody'], ['chords', 'Chords'], ['settings', 'Settings']] as const
type Sheet = (typeof SHEETS)[number][0]

/** A button for a finger: a sign with its name under it. */
function Key({ name, on, strong, disabled, onClick, children }: { name: string; on?: boolean; strong?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={name} aria-pressed={on} disabled={disabled} onClick={onClick}
      className={`flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] leading-none font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-35 [&_svg]:size-5 ${strong ? 'bg-primary text-primary-foreground' : on ? 'bg-foreground text-background' : 'text-foreground active:bg-white/15'}`}>
      {children}<span className="max-w-full truncate">{name}</span>
    </button>
  )
}

/** The layout for small screens: the piano roll fills it, tools at the thumb, everything else in a sheet. */
export function Phone() {
  const s = useStore(), wide = useMedia('(orientation: landscape)'), [sheet, setSheet] = useState<Sheet | null>(null), [open, setOpen] = useState(false)
  const show = (which: Sheet) => { setSheet(which); setOpen(true) }
  const play = <Key name={s.playing ? 'Stop' : 'Play'} strong onClick={toggle}>{s.playing ? <Square /> : <Play />}</Key>
  const tools = (
    <div className={`flex gap-0.5 ${wide ? 'min-w-0 flex-[8]' : ''}`} role="toolbar" aria-label="Tools">
      {play}
      {TOOLS.map(([t, name, icon]) => <Key key={t} name={name} on={s.tool === t} onClick={() => act.chooseTool(t)}>{icon}</Key>)}
      {([1, 2] as const).map((m) => <Key key={m} name={`Mel. ${m}`} on={s.melody === m} onClick={() => act.chooseMelody(m)}><span className="size-5 rounded-md border border-black/40" style={{ background: NOTES[m] }} /></Key>)}
    </div>
  )
  const back = <Key name="Undo" disabled={!canUndo()} onClick={undo}><Undo2 /></Key>
  const top = (
    <div className={`flex gap-1 ${wide ? 'min-w-0 flex-[6]' : ''}`} role="toolbar" aria-label={s.selected.size ? 'Selected notes' : 'Song'}>
      {back}
      {s.selected.size ? <>
        <Key name="Copy" onClick={act.copyNotes}><Copy /></Key>
        <Key name="Paste" onClick={act.pasteNotes}><ClipboardPaste /></Key>
        <Key name="Repeat" onClick={act.repeat}><Repeat /></Key>
        <Key name="Free" disabled={!s.rules.snap} onClick={() => act.toggleFree()}><Unlink /></Key>
        <Key name="Delete" onClick={() => act.removeNotes()}><Trash2 /></Key>
        <Key name="Done" onClick={act.deselect}><Check /></Key>
      </> : <>
        <Key name="Redo" disabled={!canRedo()} onClick={redo}><Redo2 /></Key>
        <Key name="Fit" onClick={() => view.bars('all')}><Scan /></Key>
        <Key name="Melody" onClick={() => show('melody')}><Shuffle /></Key>
        <Key name="Chords" onClick={() => show('chords')}><Music /></Key>
        <Key name="Settings" onClick={() => show('settings')}><SlidersHorizontal /></Key>
      </>}
    </div>
  )
  return (
    <div className="phone fixed inset-0 flex flex-col gap-1 bg-background" style={{ padding: 'max(4px, env(safe-area-inset-top)) max(4px, env(safe-area-inset-right)) max(4px, env(safe-area-inset-bottom)) max(4px, env(safe-area-inset-left))' }}>
      <h1 className="sr-only">Melody Lab</h1>
      {wide ? <div className="flex gap-3">{tools}{top}</div> : top}
      <main className="relative min-h-0 flex-1">
        <PianoRoll />
        <div role="status" className="pointer-events-none absolute inset-x-3 bottom-3 z-30 flex justify-center">
          {s.message && <p key={s.message} className="toast rounded-lg bg-foreground/95 px-3 py-1.5 text-center text-sm text-background shadow-lg">{s.message}</p>}
        </div>
      </main>
      {!wide && tools}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/30" />
          <Dialog.Content aria-describedby={undefined} onOpenAutoFocus={(e) => e.preventDefault()}
            className={`sheet fixed z-40 flex flex-col border-white/15 bg-card shadow-2xl outline-none data-open:animate-in ${wide ? 'inset-y-0 right-0 w-[min(380px,60vw)] border-l pr-[env(safe-area-inset-right)] data-open:slide-in-from-right' : 'inset-x-0 bottom-0 h-[62dvh] rounded-t-2xl border-t data-open:slide-in-from-bottom'}`}>
            <Dialog.Title className="sr-only">Controls</Dialog.Title>
            <Tabs.Root value={sheet ?? 'melody'} onValueChange={(v) => setSheet(v as Sheet)} className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center gap-2 border-b border-white/10 p-2">
                <Button size="icon" className="size-11" aria-label={s.playing ? 'Stop' : 'Play'} onClick={toggle}>{s.playing ? <Square /> : <Play />}</Button>
                <Tabs.List className="grid flex-1 grid-cols-3 rounded-md border border-white/10 bg-background p-0.5" aria-label="Controls">
                  {SHEETS.map(([t, name]) => <Tabs.Trigger key={t} value={t} className="rounded-sm text-sm font-medium text-muted-foreground outline-none data-[state=active]:bg-foreground data-[state=active]:text-background">{name}</Tabs.Trigger>)}
                </Tabs.List>
                <Dialog.Close asChild><Button variant="secondary" size="icon" className="size-11" aria-label="Close"><X /></Button></Dialog.Close>
              </div>
              {SHEETS.map(([t]) => (
                <Tabs.Content key={t} value={t} className="flex min-h-0 flex-col gap-3 overflow-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none *:shrink-0">
                  {t === 'melody' ? <MelodyPanel /> : t === 'chords' ? <ChordsPanel /> : <SettingsPanel />}
                </Tabs.Content>
              ))}
            </Tabs.Root>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}

/** What the toolbar has on a big screen, for the current melody. */
function MelodyPanel() {
  const s = useStore(), notes = placed(s), [from, to] = act.randomBars(), some = to - from < s.song.bars
  const feels = [['calm', 'Calm'], ['medium', 'Medium'], ['busy', 'Busy']] as const
  return (
    <>
      <h2 className="font-semibold">Paint</h2>
      <Pick beside label="Rhythm" value={s.paint} onChange={(v) => set({ paint: v as State['paint'], tool: s.tool === 'live' ? 'live' : 'paint' })} options={[['last', 'Last length'], ...feels]} />
      <hr />
      {s.tool === 'live' && <LivePanel />}
      <h2 className="font-semibold">Random melody</h2>
      <Pick beside label="Feel" value={s.feel} onChange={(v) => set({ feel: v as Feel })} options={feels.map((f) => f)} />
      <Button variant="secondary" onClick={act.randomise}><Shuffle />{`Random melody ${s.melody}`}{some && `, bar${to - from > 1 ? `s ${from + 1}–${to}` : ` ${from + 1}`}`}</Button>
      <hr />
      <h2 className="font-semibold">Move melody {s.melody}</h2>
      <div className="grid grid-cols-4 gap-2">
        {MOVES.map(([dir, octave, name, icon]) => <Button key={name} variant="secondary" aria-label={name} disabled={!notes.some((n) => melodyOf(n) === s.melody)} onClick={() => act.moveMelody(dir, octave)}>{icon}</Button>)}
      </div>
      <hr />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={act.download}><Download />MIDI file</Button>
        <Button variant="secondary" disabled={!notes.length} onClick={act.clear}><Trash2 />Clear</Button>
      </div>
      <ul className="grid gap-1 text-sm text-muted-foreground">
        <li>One finger uses the tool.</li><li>Two fingers move around; spread them to zoom.</li>
        <li>Hold a note to select it, then copy, repeat or delete it.</li><li>Tap a bar number to loop that bar; tap the loop to remove it.</li>
      </ul>
    </>
  )
}
