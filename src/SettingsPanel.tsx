import { Check, Magnet, Unlink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import * as act from './editor/actions.ts'
import { chordColor, NOTES, ROWS } from './editor/colors.ts'
import { canMidi } from './editor/hands.ts'
import { LivePanel } from './editor/LivePanel.tsx'
import { Knob } from './editor/Knob.tsx'
import { Pick } from './editor/Pick.tsx'
import { Toggle } from './editor/Toggle.tsx'
import { useSmall } from './editor/useMedia.ts'
import { INSTRUMENTS, PAD, type ChordSound, type Instrument } from './instruments.ts'
import { wake } from './player.ts'
import { explain } from './rules/explain.ts'
import type { Rules } from './rules/rules.ts'
import { PPQ } from './rules/theory.ts'
import { placed, ruleSong, set, useStore, type Track } from './store.ts'

const cmd = /Mac|iP(hone|ad)/.test(navigator.userAgent) ? '⌘' : 'Ctrl+'
const STEPS: [string, string][] = [[String(PPQ), '1 beat'], [String(PPQ / 2), '1/2 beat'], [String(PPQ / 3), '1/3 beat'], [String(PPQ / 4), '1/4 beat'], [String(PPQ / 8), '1/8 beat']]

/** Turns one part on or off: a circle, filled while the part is on. */
function PartButton({ track, name, on }: { track: Track; name: string; on: boolean }) {
  return (
    <button type="button" aria-label={`${name} on`} aria-pressed={on} title={`${name} is ${on ? 'on. Click to turn it off.' : 'off. Click to turn it on.'}`} onClick={() => act.togglePart(track)}
      className="group flex size-8 items-center justify-center rounded-md border border-input outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-ring">
      <span className={`size-3.5 rounded-full border-2 border-[#c3c7d0] group-hover:border-white ${on ? 'bg-[#c3c7d0] group-hover:bg-white' : ''}`} />
    </button>
  )
}
/** Song, editing, sound and rules: the sidebar's Settings tab, and a sheet on a phone. */
export function SettingsPanel() {
  const s = useStore(), small = useSmall(), { song, rules } = s
  const notes = placed(s), rule = (change: Partial<Rules>) => set({ rules: { ...rules, ...change } })
  const one = s.selected.size === 1 ? notes.find((n) => s.selected.has(n.id)) : undefined
  const allFree = s.selected.size > 0 && notes.filter((n) => s.selected.has(n.id)).every((n) => n.free)
  return (
    <>
          {s.tool === 'live' && !small && <LivePanel />}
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
          <Toggle label="Hear notes as you edit" note="Plays each note you draw or move." checked={s.hearEdits} onChange={(hearEdits) => set({ hearEdits })} />
          <Toggle label="MIDI keyboard" note={canMidi ? 'Play along on a connected keyboard. Nothing is added.' : 'This browser has no MIDI. Chrome does.'} checked={canMidi && s.midiKeys} disabled={!canMidi} onChange={(midiKeys) => { wake(); set({ midiKeys }) }} />
          <Toggle label="Show chords as played" note="Brighter blocks on the notes you hear." checked={s.showPlayed} onChange={(showPlayed) => set({ showPlayed })} />
          <Toggle label="Show root notes" note="A lighter shade for each chord's root." checked={s.showRoots} onChange={(showRoots) => set({ showRoots })} />
          <hr />
          <h2 className="font-semibold">Sound</h2>
          {([1, 2] as const).map((m) => <Pick beside key={m} label={`Melody ${m}`} before={<><Knob track={m} name={`Melody ${m}`} color={NOTES[m]} /><PartButton track={m} name={`Melody ${m}`} on={s.on[m]} /></>} value={s.sounds[m]} onChange={(v) => act.setSound(m, v as Instrument)} options={Object.entries(INSTRUMENTS).map(([k, i]) => [k, i.label])} />)}
          <Pick beside label="Chords" before={<><Knob track="chords" name="Chords" color="#7fb0e6" /><PartButton track="chords" name="Chords" on={s.on.chords} /></>} value={s.chordSound} onChange={(v) => act.setChordSound(v as ChordSound)} options={[['pad', PAD.label], ...Object.entries(INSTRUMENTS).map(([k, i]): [string, string] => [k, i.label])]} />
          <Toggle label="MIDI out" note={canMidi ? 'Plays another program, such as LYNX with Serum, instead of the sounds here. Melody 1 is on MIDI channel 1, melody 2 on 2, the chords on 3.' : 'This browser has no MIDI. Chrome does.'} checked={canMidi && s.midiOut} disabled={!canMidi} onChange={(midiOut) => { wake(); set({ midiOut }) }} />
          {canMidi && s.midiOut && (s.ports.length
            ? <Pick beside label="Port" value={s.ports.some((p) => p.id === s.midiPort) ? s.midiPort : ''} onChange={(midiPort) => set({ midiPort })} options={s.ports.map((p) => [p.id, p.name] as const)} />
            : <p className="text-xs text-muted-foreground">No port yet. On a Mac, open Audio MIDI Setup, choose Window, Show MIDI Studio, double-click IAC Driver and tick “Device is online”.</p>)}
          <hr />
          <h2 className="font-semibold">Rules</h2>
          <Toggle label="Snap to chords" note="Notes go to the nearest colored row. Off shows them as you drew them." checked={rules.snap} onChange={act.setSnap} />
          <Button variant="secondary" title="Makes the snapped notes your melody, in place of the ones you drew" disabled={!notes.some((n) => n.key !== n.drawn)} onClick={act.keepSnapped}><Check />Keep snapped notes</Button>
          <Toggle label="One note at a time" note="Each paint stroke is a single line. A new stroke goes on top." checked={s.single} onChange={(single) => set({ single })} />
          <Toggle label="Keep passing notes" note="Quick steps between two notes, like C D E." checked={rules.passing} disabled={!rules.snap} onChange={(passing) => rule({ passing })} />
          <Toggle label="Keep neighbor notes" note="Quick steps out and back, like C D C." checked={rules.neighbor} disabled={!rules.snap} onChange={(neighbor) => rule({ neighbor })} />
          <Pick beside label="Quick is" value={String(rules.quickest)} onChange={(v) => rule({ quickest: +v })} options={[[String(PPQ / 4), 'Up to 1/4 beat'], [String(PPQ / 2), 'Up to 1/2 beat'], [String((PPQ * 3) / 4), 'Up to 3/4 beat']]} />
          <Button variant="secondary" disabled={!s.selected.size || !rules.snap} onClick={() => act.toggleFree()}>{allFree ? <Magnet /> : <Unlink />}{allFree ? 'Snap selected notes again' : 'Free selected notes'}</Button>
          <p className="text-sm" data-testid="why">{one ? explain(one, notes, ruleSong(song).blocks) : `${small ? 'Hold a note' : `Select one note (${cmd} click)`} to see why it is where it is.`}</p>
          <hr />
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-muted-foreground" aria-label="Colors">
            {s.showRoots && <li className="flex items-center gap-2"><Swatches of="root" />Chord's root</li>}
            {s.showPlayed && <li className="flex items-center gap-2"><Swatches of="played" />Chord as played</li>}
            <li className="flex items-center gap-2"><Swatches of="chord" />Chord notes</li>
            <li className="flex items-center gap-2"><span className="h-3 w-5 shrink-0 rounded-sm border border-white/15" style={{ background: ROWS.key }} />In the key</li>
            <li className="flex items-center gap-2"><span className="h-3 w-5 shrink-0 rounded-sm border border-white/15" style={{ background: ROWS.outside }} />Outside the key</li>
            <li className="col-span-2 flex items-center gap-2"><span className="flex h-3 w-5 shrink-0 items-center justify-end rounded-sm pr-0.5" style={{ background: NOTES[1] }}><span className="size-1.5 rounded-full bg-[#141519]" /></span>Dot: a free note, outside the rules</li>
          </ul>
    </>
  )
}

/** The four chord colors side by side, for the color key. */
function Swatches({ of }: { of: 'root' | 'chord' | 'played' }) {
  return <span className="flex h-3 shrink-0 overflow-hidden rounded-sm">{[0, 1, 2, 3].map((i) => <span key={i} className="w-2.5" style={{ background: chordColor(i)[of] }} />)}</span>
}
