import { Button } from '@/components/ui/button'
import type { ChordRhythm } from '../rules/comping.ts'
import { chordName, NAMES, PROGRESSIONS, type Mode, type Voicing } from '../rules/theory.ts'
import { useStore } from '../store.ts'
import { chordsFor, setMode, setProgression, setSevenths, setStyle, setTonic } from './actions.ts'
import { Pick } from './Pick.tsx'
import { Toggle } from './Toggle.tsx'

const VOICINGS: [Voicing, string][] = [['root', 'Root position'], ['smooth', 'Smooth'], ['first', '1st inversion'], ['second', '2nd inversion']]
const RHYTHMS: [ChordRhythm, string][] = [['held', 'Held'], ['pulse', 'Pulse'], ['offbeat', 'Offbeat stabs'], ['syncopated', 'Syncopated'], ['up', 'Arpeggio up'], ['updown', 'Arpeggio up and down']]
const PLAYED: Record<ChordRhythm, string> = {
  held: 'One long chord in each bar.', pulse: 'The chord on every beat.', offbeat: 'Short chords between the beats.',
  syncopated: 'On beat 1, just after beat 2, and on beat 4.', up: 'One note at a time, going up twice in each bar.', updown: 'One note at a time, up and back down.',
}
const ABOUT: Record<Voicing, string> = {
  root: 'Each chord is stacked up from its root.', smooth: 'Each chord stays as close as it can to the one before.',
  first: 'The 3rd of each chord is lowest.', second: 'The 5th of each chord is lowest.',
}
const MODES: [Mode, string][] = [['minor', 'Minor'], ['major', 'Major']]

/** The key and the progression, on the sidebar's Chords tab. One after another can be tried while the song plays. */
export function ChordsPanel() {
  const { song } = useStore()
  const list = PROGRESSIONS[song.mode].filter((p) => p.steps.length <= song.bars)
  const chosen = list.find((p) => p.id === song.progression)
  return (
    <>
      <h2 className="font-semibold">Key</h2>
      <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Key">
        {NAMES.map((n, i) => <Button key={n} size="sm" aria-pressed={i === song.tonic} variant={i === song.tonic ? 'default' : 'secondary'} onClick={() => setTonic(i)}>{n}</Button>)}
      </div>
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Mode">
        {MODES.map(([m, name]) => <Button key={m} size="sm" aria-pressed={m === song.mode} variant={m === song.mode ? 'default' : 'secondary'} onClick={() => setMode(m)}>{name}</Button>)}
      </div>
      <hr />
      <h2 className="font-semibold">Style</h2>
      <Pick beside label="Rhythm" value={song.rhythm ?? 'held'} onChange={(v) => setStyle({ rhythm: v as ChordRhythm })} options={RHYTHMS} />
      <p className="text-xs text-muted-foreground">{PLAYED[song.rhythm ?? 'held']}</p>
      <Toggle label="Sevenths" note="Adds the key's 7th to each chord. Notes snap to it too." checked={!!song.sevenths} onChange={setSevenths} />
      <Pick beside label="Inversion" value={song.voicing ?? 'root'} onChange={(v) => setStyle({ voicing: v as Voicing })} options={VOICINGS} />
      <p className="text-xs text-muted-foreground">{ABOUT[song.voicing ?? 'root']}</p>
      <Toggle label="Bass note" note="The root as well, low down, held for the whole bar." checked={!!song.bass} onChange={(bass) => setStyle({ bass })} />
      <hr />
      <h2 className="font-semibold">Chords in {NAMES[song.tonic]} {song.mode}</h2>
      <div className="grid gap-1" role="group" aria-label="Progression">
        {list.map((p) => (
          <Button key={p.id} variant={p === chosen ? 'default' : 'secondary'} aria-pressed={p === chosen} className="h-auto flex-wrap justify-between gap-x-3 gap-y-0 py-1.5 whitespace-normal" onClick={() => setProgression(p.id)}>
            <span className="flex flex-wrap gap-x-2.5 font-semibold">{chordsFor(p, { ...song, bars: p.steps.length }).map((c, i) => <span key={i}>{c && chordName(c)}</span>)}</span>
            <span className="text-left text-xs font-normal opacity-75">{p.label}</span>
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{chosen ? 'Click a chord above the piano roll to change just that bar.' : 'You changed some chords yourself. Picking a progression replaces them.'}</p>
    </>
  )
}
