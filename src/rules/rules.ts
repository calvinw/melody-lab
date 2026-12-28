// The melody rules. Drawn notes go in; the notes to show and play come out, each with the reason for its pitch.
// The notes passed in are never changed; the editor makes the new pitches permanent when the snap is switched off.
//
// 1. Snap to chords: a note goes to the nearest note of the chord at its start, a tie goes down. Notes that start
//    together keep apart: the upper one takes the next chord note up. No chord there: the note stays as drawn.
//    Melody 1 is placed first. Where melody 2 starts with it on the same chord note, melody 2 takes the nearest other
//    chord note, a tie going down.
//    (For one melody, the same rule as LYNX SHARE's core/ChordSnap.h.)
// 2. A note may stay off the chord, on the nearest note of the key, when it is quick (no longer than `quickest`),
//    starts off the beat, sounds alone, and moves by step (one or two semitones) from the note before and to the
//    note after, with less than a beat's gap on either side:
//      passing:  carries on in the same direction (C D E)
//      neighbor: goes back to where it came from (C D C)
//    A free note is never moved, but the notes around it may step to and from it.
//    Before and after mean in the same melody, and so does alone: each melody is a line of its own.
//    A run settles together: when a note loses its place, the notes that leaned on it are looked at again.
import { chordAt, chordTones, melodyOf, nearest, PPQ, scaleOver, inChord, type ChordBlock, type Melody, type Mode, type Note } from './theory.ts'

export interface Rules {
  snap: boolean
  passing: boolean
  neighbor: boolean
  /** the longest note, in ticks, that may be a passing or neighbor note */
  quickest: number
}
export const DEFAULT_RULES: Rules = { snap: true, passing: true, neighbor: true, quickest: PPQ / 2 }

export type Why = 'drawn' | 'free' | 'noChord' | 'chord' | 'snapped' | 'apart' | 'passing' | 'neighbor'
export interface Placed extends Note { drawn: number; why: Why }
export interface Song { tonic: number; mode: Mode; blocks: ChordBlock[] }

export function applyRules(notes: Note[], song: Song, rules: Rules): Placed[] {
  const out: Placed[] = [...notes]
    .sort((a, b) => a.start - b.start || a.key - b.key || a.id - b.id)
    .map((n) => ({ ...n, drawn: n.key, why: 'drawn' }))
  if (!rules.snap) return out

  // rule 1
  const taken = new Map<string, Melody>()
  const lines = ([1, 2] as const).map((m) => out.filter((n) => melodyOf(n) === m))
  for (const n of lines.flat()) {
    if (n.free) { n.why = 'free'; continue }
    const chord = chordAt(song.blocks, n.start)
    if (!chord) { n.why = 'noChord'; continue }
    const tones = chordTones(chord)
    const near = nearest(n.drawn, tones)
    let key = near
    if (melodyOf(n) === 2 && taken.get(`${n.start}:${near}`) === 1) key = nearestOpen(n.drawn, tones, (k) => !taken.has(`${n.start}:${k}`)) ?? near
    while (taken.has(`${n.start}:${key}`)) {
      do key++
      while (key <= 127 && !tones.includes(key % 12))
      if (key > 127) { key = near; break }
    }
    taken.set(`${n.start}:${key}`, melodyOf(n))
    n.key = key
    n.why = key !== near ? 'apart' : key === n.drawn ? 'chord' : 'snapped'
  }

  // rule 2: give every quick note its place in the key, then take back the ones that don't move by step
  if (rules.passing || rules.neighbor) lines.forEach((line) => stepping(line, song, rules))
  return out
}

/** Rule 2 for the notes of one melody, in order. */
function stepping(out: Placed[], song: Song, rules: Rules) {
  const chordKey = out.map((n) => ({ key: n.key, why: n.why }))
  const open = new Set<number>()
  out.forEach((n, i) => {
    const chord = chordAt(song.blocks, n.start)
    const alone = out[i - 1]?.start !== n.start && out[i + 1]?.start !== n.start
    if (n.free || !chord || !alone || n.len > rules.quickest || n.start % PPQ === 0) return
    const key = nearest(n.drawn, scaleOver(song.tonic, song.mode, chord))
    if (inChord(chord, key)) return
    n.key = key
    open.add(i)
  })
  for (let again = true; again; ) {
    again = false
    const verdicts = [...open].map((i) => [i, stepwise(out, i, rules)] as const)
    for (const [i, why] of verdicts) {
      if (why) { out[i].why = why; continue }
      Object.assign(out[i], chordKey[i])
      open.delete(i)
      again = true
    }
  }
}

/** The nearest chord note that is still open; a tie goes down. */
function nearestOpen(key: number, tones: number[], open: (k: number) => boolean): number | null {
  for (let d = 0; d <= 127; d++)
    for (const k of [key - d, key + d])
      if (k >= 0 && k <= 127 && tones.includes(k % 12) && open(k)) return k
  return null
}

function stepwise(notes: Placed[], i: number, rules: Rules): 'passing' | 'neighbor' | null {
  const n = notes[i], before = notes[i - 1], after = notes[i + 1]
  if (!before || !after) return null
  if (n.start - (before.start + before.len) >= PPQ || after.start - (n.start + n.len) >= PPQ) return null
  const a = n.key - before.key, b = after.key - n.key
  if (!a || !b || Math.abs(a) > 2 || Math.abs(b) > 2) return null
  if (a > 0 === b > 0) return rules.passing ? 'passing' : null
  return rules.neighbor ? 'neighbor' : null
}
