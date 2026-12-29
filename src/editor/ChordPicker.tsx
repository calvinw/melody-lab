import type { CSSProperties } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { CHORD_TYPES, chordName, chordNotes, diatonic, NAMES, seventh, type Chord, type ChordType } from '../rules/theory.ts'
import { useStore } from '../store.ts'
import { chordColor } from './colors.ts'
import { setChord } from './actions.ts'
import { Pick } from './Pick.tsx'

export function ChordPicker({ bar, chord, left, width, sounding }: { bar: number; chord: Chord | null; left: number; width: number; /** null when the song is stopped */ sounding: boolean | null }) {
  const { song } = useStore(), color = chordColor(bar).name
  return (
    <Popover>
      <PopoverTrigger data-sounding={sounding ?? undefined}
        className="absolute inset-y-0 overflow-hidden whitespace-nowrap border-l-2 border-(--chord) bg-(--chord)/16 text-left data-[sounding=true]:bg-(--chord)/55 data-[sounding=true]:shadow-[inset_0_0_0_2px_#fff] data-[sounding=false]:opacity-55 outline-none hover:bg-(--chord)/35 focus-visible:ring-2 focus-visible:ring-ring" style={{ left, width, '--chord': color } as CSSProperties}
        aria-label={`Bar ${bar + 1} chord: ${chord ? `${chordName(chord)}, ${chordNotes(chord).join(' ')}` : 'none'}. Change it`}>
        <span className={`ml-1 inline-block rounded-sm px-1.5 text-sm font-bold ${chord ? 'bg-(--chord) text-[#101114]' : 'text-muted-foreground'}`}>{chord ? chordName(chord) : 'none'}</span>
        {chord && <span className="ml-1.5 text-xs whitespace-nowrap text-[#c3c7d0]" data-testid="chord-notes">{chordNotes(chord).join(' ')}</span>}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <p className="font-medium">Chord in bar {bar + 1}</p>
        <div className="grid grid-cols-4 gap-1.5">
          {diatonic(song.tonic, song.mode).map((d) => (song.sevenths ? { ...d, chord: seventh(d.chord, song.tonic, song.mode) } : d)).map((d) => (
            <Button key={d.roman} size="sm" variant={chord && chordName(chord) === chordName(d.chord) ? 'default' : 'secondary'} onClick={() => setChord(bar, d.chord)}>
              {chordName(d.chord)}<span className="text-xs opacity-75">{d.roman}</span>
            </Button>
          ))}
          <Button size="sm" variant={chord ? 'secondary' : 'default'} onClick={() => setChord(bar, null)}>None</Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Pick label="Any root" value={String(chord?.root ?? '')} onChange={(v) => setChord(bar, { root: +v, type: chord?.type ?? '' })} options={NAMES.map((n, i) => [String(i), n])} />
          <Pick label="Type" value={chord ? chord.type || 'major' : ''} onChange={(v) => setChord(bar, { root: chord?.root ?? song.tonic, type: (v === 'major' ? '' : v) as ChordType })} options={Object.entries(CHORD_TYPES).map(([t, c]) => [t || 'major', c.label])} />
        </div>
      </PopoverContent>
    </Popover>
  )
}
