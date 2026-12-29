// What the keys and the mouse do to notes. While the snap is on, a note's `key` is where it was laid down and the rules
// decide where it sounds, so a passing note can find its place once the note after it is drawn. Switching the snap off
// settles the notes where they sound.
import { applyRules, type Placed, type Rules, type Song } from '../rules/rules.ts'
import { BAR, melodyOf, PPQ, type Melody, type Note } from '../rules/theory.ts'

type Ids = ReadonlySet<number>
const clampKey = (k: number) => Math.min(127, Math.max(0, k))
export const nextId = (notes: Note[]) => notes.reduce((m, n) => Math.max(m, n.id), -1) + 1

/** Moves notes in time and pitch. One note dragged up or down goes to the row it is dropped on; a group, or a move of
 *  whole octaves, shifts the laid-down pitches, which keeps their shape. */
export function move(notes: Note[], shown: Map<number, number>, ids: Ids, ticks: number, keys: number, end: number): Note[] {
  const mine = notes.filter((n) => ids.has(n.id))
  if (!mine.length) return notes
  const left = Math.min(...mine.map((n) => n.start)), right = Math.max(...mine.map((n) => n.start + n.len))
  const asSounds = mine.length === 1 && keys % 12 !== 0
  const dt = Math.max(-left, Math.min(ticks, Math.max(0, end - right)))
  return notes.map((n) => ids.has(n.id) ? { ...n, start: n.start + dt, key: clampKey((asSounds ? shown.get(n.id) ?? n.key : n.key) + keys) } : n)
}

/** One step up or down: to the next pitch the rules allow, or a semitone when nothing holds the note. */
export function nudgePitch(notes: Note[], ids: Ids, dir: 1 | -1, song: Song, rules: Rules): Note[] {
  const now = new Map(applyRules(notes, song, rules).map((n) => [n.id, n.key]))
  const found = new Map<number, number>()
  for (let d = 1; d <= 24 && found.size < ids.size; d++) {
    const tried = notes.map((n) => ids.has(n.id) ? { ...n, key: clampKey(n.key + d * dir) } : n)
    const drawn = new Map(tried.map((n) => [n.id, n.key]))
    for (const n of applyRules(tried, song, rules))
      if (ids.has(n.id) && !found.has(n.id) && (n.key - now.get(n.id)!) * dir > 0) found.set(n.id, drawn.get(n.id)!)
  }
  return notes.map((n) => found.has(n.id) ? { ...n, key: found.get(n.id)! } : n)
}

/** Moves a whole melody up or down with its laid-down shape kept, and lets the rules fit it to the chords again. A step is
 *  a semitone with the snap off. With it on, a semitone would leave most notes snapped where they were, so a step is four:
 *  about one chord note, and three steps make an octave. Steps back give the same pitches again. Null when a note would
 *  leave the rows `low` to `top`. Notes past `end` go along unseen. */
export function translate(notes: Note[], melody: Melody, dir: 1 | -1, octave: boolean, song: Song, rules: Rules, end: number, low: number, top: number): Note[] | null {
  const by = (octave ? 12 : rules.snap ? 4 : 1) * dir
  const next = notes.map((n) => melodyOf(n) === melody ? { ...n, key: clampKey(n.key + by) } : n)
  const heard = applyRules(next.filter((n) => n.start < end), song, rules).filter((n) => melodyOf(n) === melody)
  return heard.some((n) => (dir > 0 ? n.key > top : n.key < low)) ? null : next
}

/** Clears a stretch of one melody for a new note: notes that start in it go, one that reaches into it is cut short. */
export const makeRoom = (notes: Note[], melody: Melody, start: number, len: number): Note[] =>
  notes.flatMap((n) => {
    if (melodyOf(n) !== melody || n.start >= start + len || n.start + n.len <= start) return [n]
    return n.start < start ? [{ ...n, len: start - n.start }] : []
  })

export const resize = (notes: Note[], ids: Ids, by: number, min: number, end: number): Note[] =>
  notes.map((n) => ids.has(n.id) ? { ...n, len: Math.max(Math.min(min, n.len), Math.min(n.len + by, end - n.start)) } : n)

export const quantize = (notes: Note[], ids: Ids, step: number, end: number): Note[] =>
  notes.map((n) => {
    if (!ids.has(n.id)) return n
    const start = Math.min(Math.round(n.start / step) * step, end - step)
    return { ...n, start, len: Math.min(n.len, end - start) }
  })

export type Clip = Omit<Note, 'id'>[]
/** Makes the pitches that sound the notes' own. */
export const settle = (notes: Note[], shown: Map<number, number>): Note[] =>
  notes.map((n) => ({ ...n, key: shown.get(n.id) ?? n.key }))

/** Frees notes from the rules where they sound now, or hands them back. */
export const setFree = (notes: Note[], shown: Map<number, number>, ids: Ids, free: boolean): Note[] =>
  notes.map((n) => ids.has(n.id) ? { ...n, key: shown.get(n.id) ?? n.key, free } : n)

/** Gives notes to a melody. */
export const mark = (notes: Note[], ids: Ids, melody: Melody): Note[] =>
  notes.map((n) => ids.has(n.id) ? { ...n, melody: melody === 1 ? undefined : melody } : n)

export const copy = (shown: Placed[], ids: Ids): Clip =>
  shown.filter((n) => !ids.size || ids.has(n.id)).map(({ start, len, drawn, free, melody }) => ({ start, len, key: drawn, free, melody }))

/** Adds copies so that the first starts at `at`; what falls past the end is left out. */
export function paste(notes: Note[], clip: Clip, at: number, end: number): { notes: Note[]; ids: Set<number> } {
  const first = Math.min(...clip.map((n) => n.start))
  let id = nextId(notes)
  const added = clip.map((n) => ({ ...n, start: n.start - first + at })).filter((n) => n.start < end)
    .map((n) => ({ ...n, id: id++, len: Math.min(n.len, end - n.start) }))
  return { notes: [...notes, ...added], ids: new Set(added.map((n) => n.id)) }
}
/** Whole bars later: the same place in the bar, just after the bars the notes fill (Cmd+B). */
export function repeatAt(clip: Clip): number {
  const first = Math.min(...clip.map((n) => n.start)), last = Math.max(...clip.map((n) => n.start + n.len))
  return first + Math.max(1, Math.ceil(last / BAR) - Math.floor(first / BAR)) * BAR
}
/** The beats around some notes, for looping them. */
export function around(clip: Clip): [number, number] {
  return [Math.floor(Math.min(...clip.map((n) => n.start)) / PPQ) * PPQ, Math.ceil(Math.max(...clip.map((n) => n.start + n.len)) / PPQ) * PPQ]
}
