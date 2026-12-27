// A random melody for the rules to work on: two one-bar rhythms in turn and an ending, with any pitches at all. It knows
// nothing of the key or the chords. `rand` is passed in, so a test can replay the same tune.
import { BAR, PPQ, type Note } from './theory.ts'

export type Feel = 'calm' | 'medium' | 'busy'
// lengths in eighth notes; a negative length is a rest
const RHYTHMS: Record<Feel, number[][]> = {
  calm: [[4, 4], [6, 2], [4, 2, 2], [2, 2, 4], [3, 1, 4], [-2, 2, 4]],
  medium: [[2, 1, 1, 2, 2], [3, 1, 2, 2], [2, 2, 1, 1, 2], [3, 3, 2], [1, 1, 2, 4], [-1, 1, 2, 2, 2], [2, 1, 1, 4]],
  busy: [[1, 1, 1, 1, 2, 2], [2, 1, 1, 1, 1, 2], [1, 1, 2, 1, 1, 2], [3, 1, 1, 1, 2], [-1, 1, 1, 1, 1, 1, 2], [1, 2, 1, 1, 1, 2]],
}
const ENDINGS = [[2, 2, 4], [1, 1, 2, 4], [2, 6], [3, 1, 4]]
const LOW = 57, HIGH = 81, LEAP = 5

/** New notes for the bars from `fromBar` up to `toBar`. */
export function randomMelody(fromBar: number, toBar: number, feel: Feel, rand: () => number = Math.random): Omit<Note, 'id'>[] {
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]
  const a = pick(RHYTHMS[feel])
  let b = pick(RHYTHMS[feel])
  if (b === a) b = pick(RHYTHMS[feel])
  const slots: { start: number; len: number }[] = []
  for (let bar = fromBar; bar < toBar; bar++) {
    const last = bar === toBar - 1 && toBar - fromBar > 1
    let at = bar * BAR
    for (const e of last ? pick(ENDINGS) : (bar - fromBar) % 2 ? b : a) {
      if (e > 0) slots.push({ start: at, len: (e * PPQ) / 2 })
      at += (Math.abs(e) * PPQ) / 2
    }
  }

  // the pitches: any semitone, up to a fourth from the one before
  let key = 64 + Math.floor(rand() * 12)
  return slots.map((s) => {
    const near = Array.from({ length: 2 * LEAP + 1 }, (_, k) => key - LEAP + k).filter((k) => k !== key && k >= LOW && k <= HIGH)
    key = pick(near)
    return { ...s, key }
  })
}
