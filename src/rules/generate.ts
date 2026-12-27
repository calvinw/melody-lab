// A random melody made only from rules: a two-bar idea, its repeat with a new ending, chord notes where it counts,
// steps in between. `rand` is passed in, so a test can replay the same tune.
import { BAR, chordAt, chordTones, nearest, pc, PPQ, scaleOver, type Note } from './theory.ts'
import { applyRules, DEFAULT_RULES, type Song } from './rules.ts'

export type Feel = 'calm' | 'medium' | 'busy'
// lengths in eighth notes; a negative length is a rest
const RHYTHMS: Record<Feel, number[][]> = {
  calm: [[4, 4], [6, 2], [4, 2, 2], [2, 2, 4], [3, 1, 4], [-2, 2, 4]],
  medium: [[2, 1, 1, 2, 2], [3, 1, 2, 2], [2, 2, 1, 1, 2], [3, 3, 2], [1, 1, 2, 4], [-1, 1, 2, 2, 2], [2, 1, 1, 4]],
  busy: [[1, 1, 1, 1, 2, 2], [2, 1, 1, 1, 1, 2], [1, 1, 2, 1, 1, 2], [3, 1, 1, 1, 2], [-1, 1, 1, 1, 1, 1, 2], [1, 2, 1, 1, 1, 2]],
}
const ENDINGS = [[2, 2, 4], [1, 1, 2, 4], [2, 6], [3, 1, 4]]
const LOW = 57, HIGH = 81

/** New notes for the bars from `fromBar` up to `toBar`. */
export function randomMelody(song: Song, fromBar: number, toBar: number, feel: Feel, rand: () => number = Math.random): Omit<Note, 'id'>[] {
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

  // the frame: a chord note for every slot on a beat or a beat long, near the one before
  const strong = (s: { start: number; len: number }) => s.start % PPQ === 0 || s.len >= PPQ
  const keys: number[] = []
  let at = 64 + Math.floor(rand() * 9), drift = rand() < 0.6 ? 1 : -1, stays = 0
  slots.forEach((s, i) => {
    if (!strong(s)) return
    const chord = chordAt(song.blocks, s.start)
    const pcs = chord ? chordTones(chord) : scaleOver(song.tonic, song.mode, null)
    if (at > 76) drift = -1
    if (at < 62) drift = 1
    if (rand() < 0.25) drift = -drift
    const near = Array.from({ length: HIGH - LOW + 1 }, (_, k) => LOW + k).filter((k) => pcs.includes(pc(k)) && Math.abs(k - at) <= 7)
    // mostly the closest two, now and then a wider leap
    const moving = near.filter((k) => (k - at) * drift > 0).sort((p, q) => Math.abs(p - at) - Math.abs(q - at)).slice(0, rand() < 0.15 ? 9 : 2)
    const choices = stays < 1 && rand() < 0.2 ? near.filter((k) => k === at) : moving
    let key = pick(choices.length ? choices : near.length ? near : [nearest(at, pcs)])
    if (i === slots.length - 1 && chord) key = nearest(at, rand() < 0.7 ? [chord.root] : chordTones(chord).slice(0, 2))
    if (key > HIGH - 2) key -= 12
    stays = key === at ? stays + 1 : 0
    keys[i] = at = key
  })

  // in between: a note of the key that leads by step into the next strong note
  for (let i = slots.length - 1; i >= 0; i--) {
    if (keys[i] !== undefined) continue
    const scale = scaleOver(song.tonic, song.mode, chordAt(song.blocks, slots[i].start))
    const next = keys[i + 1] ?? at
    let j = i - 1
    while (j >= 0 && keys[j] === undefined) j--
    const from = j < 0 ? next : keys[j]
    const side = j < 0 ? (next > 69 ? -1 : 1) : from === next ? (rand() < 0.5 ? 1 : -1) : Math.sign(from - next)
    let key = next + side
    while (!scale.includes(pc(key))) key += side
    keys[i] = key
  }
  // a step the rules would not keep is settled here, so the tune arrives finished
  const settled = new Map(applyRules(slots.map((s, id) => ({ ...s, id, key: keys[id] })), song, DEFAULT_RULES).map((n) => [n.id, n.key]))
  return slots.map((s, i) => ({ ...s, key: settled.get(i)! }))
}
