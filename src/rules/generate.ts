// A random melody for the rules to work on: two one-bar rhythms in turn and an ending, with any notes of the key. It
// does not aim for the chords (over V in minor the key has its raised seventh, as in the rules). `rand` is passed in, so a test can replay the same tune.
import { BAR, chordAt, pc, PPQ, scaleOver, type Note } from './theory.ts'
import type { Song } from './rules.ts'

export type Feel = 'calm' | 'medium' | 'busy'
// lengths in eighth notes; a negative length is a rest
const RHYTHMS: Record<Feel, number[][]> = {
  calm: [[4, 4], [6, 2], [4, 2, 2], [2, 2, 4], [3, 1, 4], [-2, 2, 4]],
  medium: [[2, 1, 1, 2, 2], [3, 1, 2, 2], [2, 2, 1, 1, 2], [3, 3, 2], [1, 1, 2, 4], [-1, 1, 2, 2, 2], [2, 1, 1, 4]],
  busy: [[1, 1, 1, 1, 2, 2], [2, 1, 1, 1, 1, 2], [1, 1, 2, 1, 1, 2], [3, 1, 1, 1, 2], [-1, 1, 1, 1, 1, 1, 2], [1, 2, 1, 1, 1, 2]],
}
const ENDINGS = [[2, 2, 4], [1, 1, 2, 4], [2, 6], [3, 1, 4]]
const LOW = 57, HIGH = 81, LEAP = 5

/** The notes' places when one bar's rhythm is laid down from `at`. */
function lay(rhythm: number[], at: number) {
  return rhythm.flatMap((e) => {
    const start = at, len = (Math.abs(e) * PPQ) / 2
    at += len
    return e > 0 ? [{ start, len }] : []
  })
}
/** Places for painted notes: two one-bar rhythms in turn, without rests, so there is a note wherever the mouse goes. */
export function paintRhythm(feel: Feel, bars: number, rand: () => number = Math.random): { start: number; len: number }[] {
  const full = RHYTHMS[feel].filter((r) => r.every((e) => e > 0)), a = Math.floor(rand() * full.length)
  const b = (a + 1 + Math.floor(rand() * (full.length - 1))) % full.length
  return Array.from({ length: bars }, (_, bar) => lay(full[bar % 2 ? b : a], bar * BAR)).flat()
}

/** New notes for the bars from `fromBar` up to `toBar`. */
export function randomMelody(song: Song, fromBar: number, toBar: number, feel: Feel, rand: () => number = Math.random): Omit<Note, 'id'>[] {
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]
  const a = pick(RHYTHMS[feel])
  let b = pick(RHYTHMS[feel])
  if (b === a) b = pick(RHYTHMS[feel])
  const slots: { start: number; len: number }[] = []
  for (let bar = fromBar; bar < toBar; bar++) {
    const last = bar === toBar - 1 && toBar - fromBar > 1
    slots.push(...lay(last ? pick(ENDINGS) : (bar - fromBar) % 2 ? b : a, bar * BAR))
  }

  // the pitches: any note of the key, up to a fourth from the one before
  let key = 64 + Math.floor(rand() * 12)
  return slots.map((s) => {
    const scale = scaleOver(song.tonic, song.mode, chordAt(song.blocks, s.start))
    const near = Array.from({ length: 2 * LEAP + 1 }, (_, k) => key - LEAP + k).filter((k) => k !== key && k >= LOW && k <= HIGH && scale.includes(pc(k)))
    key = pick(near)
    return { ...s, key }
  })
}

/** A rhythm for playing live: `speed` times as fast, and each note sounding for `part` of its place. It fills whole bars. */
export function liveRhythm(feel: Feel, bars: number, speed: number, part: number, rand: () => number = Math.random): { start: number; len: number }[] {
  return paintRhythm(feel, bars * speed, rand).map((p) => ({ start: p.start / speed, len: (p.len / speed) * part }))
}
/** The notes of a rhythm, repeated every `total` ticks, that start after `from` and no later than `to`. */
export function due<T extends { start: number }>(places: T[], total: number, from: number, to: number): { at: number; place: T }[] {
  const out: { at: number; place: T }[] = []
  for (let n = Math.floor(from / total); n * total <= to; n++)
    for (const place of places) {
      const at = place.start + n * total
      if (at > from && at <= to) out.push({ at, place })
    }
  return out
}
