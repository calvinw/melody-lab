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
//    Before and after mean in the same line, and so does alone. Each melody is a line of its own, and a melody can have
//    more than one: a stroke painted over another. Lines are placed one after another, so a new one moves none of the old. Lines of
//    one melody may land on the same note: a second note put there stacks on the first, as in any piano roll.
//    A run settles together: when a note loses its place, the notes that leaned on it are looked at again.
import { chordAt, chordTones, lineOf, melodyOf, nearest, PPQ, scaleOver, inChord, type ChordBlock, type Mode, type Note } from './theory.ts'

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

  // line by line, melody 1 first and older lines first, so a new line never moves the ones that were there
  const first = new Set<string>(), none = new Set<string>() // where melody 1 sounds, for melody 2 to keep off
  const lines = new Map<string, Placed[]>()
  for (const n of [...out].sort((a, b) => melodyOf(a) - melodyOf(b) || lineOf(a) - lineOf(b))) {
    const id = `${melodyOf(n)}:${lineOf(n)}`
    lines.set(id, [...(lines.get(id) ?? []), n])
  }
  for (const line of lines.values()) {
    snapping(line, song, melodyOf(line[0]) === 2 ? first : none)
    // rule 2: give every quick note its place in the key, then take back the ones that don't move by step
    if (rules.passing || rules.neighbor) stepping(line, song, rules)
    if (melodyOf(line[0]) === 1) for (const n of line) if (n.why !== 'free' && n.why !== 'noChord') first.add(`${n.start}:${n.key}`)
  }
  return out
}

/** Rule 1 for the notes of one line, in order. `others` holds where the other melody starts and sounds. */
function snapping(line: Placed[], song: Song, others: ReadonlySet<string>) {
  const mine = new Set<string>()
  for (const n of line) {
    if (n.free) { n.why = 'free'; continue }
    const chord = chordAt(song.blocks, n.start)
    if (!chord) { n.why = 'noChord'; continue }
    const tones = chordTones(chord), at = (k: number) => `${n.start}:${k}`, full = (k: number) => mine.has(at(k)) || others.has(at(k))
    const near = nearest(n.drawn, tones)
    let key = near
    if (others.has(at(near))) key = nearestOpen(n.drawn, tones, (k) => !full(k)) ?? near
    while (full(key)) {
      do key++
      while (key <= 127 && !tones.includes(key % 12))
      if (key > 127) { key = near; break }
    }
    mine.add(at(key))
    n.key = key
    n.why = key !== near ? 'apart' : key === n.drawn ? 'chord' : 'snapped'
  }
}

/** Rule 2 for the notes of one line, in order. */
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
