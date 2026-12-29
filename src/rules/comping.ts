// How the chords are played: which keys, and when. No screen, no sound.
import { BAR, PPQ, voicings, type ChordBlock, type Voicing } from './theory.ts'

export type ChordRhythm = 'held' | 'pulse' | 'offbeat' | 'syncopated' | 'up' | 'updown'
/** Anything left out: held, from the root, no bass. */
export interface ChordStyle { voicing?: Voicing; rhythm?: ChordRhythm; /** the root as well, an octave lower, held for the bar */ bass?: boolean }
export interface Hit { start: number; len: number; key: number }

/** Where the whole chord is struck in a bar, in beats: start and length. */
const STRUCK: Record<'held' | 'pulse' | 'offbeat' | 'syncopated', [number, number][]> = {
  held: [[0, 4]],
  pulse: [[0, 0.875], [1, 0.875], [2, 0.875], [3, 0.875]],
  offbeat: [[0.5, 0.375], [1.5, 0.375], [2.5, 0.375], [3.5, 0.375]],
  syncopated: [[0, 1.25], [1.5, 1.25], [3, 0.875]],
}
/** Which note of four is played on each half beat. A chord of three gets its lowest note again on top. */
const RUNS = { up: [0, 1, 2, 3, 0, 1, 2, 3], updown: [0, 1, 2, 3, 2, 1, 0, 1] }

export function chordHits(blocks: ChordBlock[], { voicing, rhythm = 'held', bass }: ChordStyle = {}): Hit[] {
  const played = voicings(blocks.map((b) => b.chord), voicing)
  return blocks.flatMap(({ start, chord }, i) => {
    const keys = played[i], low = bass ? [{ start, len: BAR, key: 36 + chord.root }] : []
    if (rhythm === 'up' || rhythm === 'updown') {
      const four = keys.length > 3 ? keys : [...keys, keys[0] + 12]
      return [...low, ...RUNS[rhythm].map((k, n) => ({ start: start + (n * PPQ) / 2, len: PPQ * 0.4375, key: four[k] }))]
    }
    return [...low, ...STRUCK[rhythm].flatMap(([at, len]) => keys.map((key) => ({ start: start + at * PPQ, len: len * PPQ, key })))]
  })
}
