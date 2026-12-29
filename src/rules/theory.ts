// Keys, scales, chords and progressions. Plain data and functions: no screen, no sound.
// Times are ticks, 960 to a beat (as in LYNX SHARE). Pitches are MIDI keys; middle C is 60.
export const PPQ = 960
export const BAR = PPQ * 4

export type Mode = 'major' | 'minor'
export type ChordType = '' | 'm' | '7' | 'm7' | 'maj7' | 'dim' | 'm7♭5' | 'sus4' | 'sus2'
export interface Chord { root: number; type: ChordType }
export interface ChordBlock { start: number; len: number; chord: Chord }
/** A `free` note is outside the rules: it stays exactly where it was put. */
export type Melody = 1 | 2
/** `melody` is left out for melody 1. A melody can have several lines, one above the other; `line` is left out for its first. */
export interface Note { id: number; start: number; len: number; key: number; free?: boolean; melody?: Melody; line?: number }
export const melodyOf = (n: { melody?: Melody }): Melody => n.melody ?? 1
export const lineOf = (n: { line?: number }) => n.line ?? 0

export const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
/** The names of a chord's notes, from its root up. */
export const chordNotes = (c: Chord) => CHORD_TYPES[c.type].tones.map((t) => NAMES[(c.root + t) % 12])
export const CHORD_TYPES: Record<ChordType, { tones: number[]; label: string }> = {
  '': { tones: [0, 4, 7], label: 'major' },
  m: { tones: [0, 3, 7], label: 'minor' },
  '7': { tones: [0, 4, 7, 10], label: '7' },
  m7: { tones: [0, 3, 7, 10], label: 'minor 7' },
  maj7: { tones: [0, 4, 7, 11], label: 'major 7' },
  dim: { tones: [0, 3, 6], label: 'diminished' },
  'm7♭5': { tones: [0, 3, 6, 10], label: 'half diminished 7' },
  sus4: { tones: [0, 5, 7], label: 'sus4' },
  sus2: { tones: [0, 2, 7], label: 'sus2' },
}
export const SCALES: Record<Mode, number[]> = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] }

export const pc = (n: number) => ((n % 12) + 12) % 12
export const noteName = (key: number) => NAMES[pc(key)]
/** The piano roll's lowest and highest rows. */
export const LOW = 40, TOP = 91
/** FL Studio and LYNX SHARE count octaves so that middle C (60) is C5. */
export const keyLabel = (key: number) => NAMES[pc(key)] + Math.floor(key / 12)
export const chordName = (c: Chord) => NAMES[c.root] + c.type
export const chordTones = (c: Chord) => CHORD_TYPES[c.type].tones.map((t) => pc(c.root + t))
/** Which note of a chord is lowest: its root, its 3rd, its 5th, or whichever keeps it closest to the chord before. */
export type Voicing = 'root' | 'first' | 'second' | 'smooth'
/** A chord's keys with its lowest `up` notes moved to the top; the lowest key left is from 48 to 59. */
function inverted(c: Chord, up: number): number[] {
  const tones = CHORD_TYPES[c.type].tones, keys = [...tones.slice(up), ...tones.slice(0, up).map((t) => t + 12)].map((t) => 48 + c.root + t)
  const down = keys[0] > 59 ? 12 : 0
  return keys.map((k) => k - down)
}
/** How far apart two chords are: each note's way to the nearest note of the other chord, added up. */
const apart = (a: number[], b: number[]) => {
  const way = (from: number[], to: number[]) => from.reduce((sum, k) => sum + Math.min(...to.map((t) => Math.abs(t - k))), 0)
  return way(a, b) + way(b, a)
}
/** The keys each chord is played with. Smooth starts from the root; a tie goes to the inversion with fewer notes moved up. */
export function voicings(chords: (Chord | null)[], voicing: Voicing = 'root'): number[][] {
  let before: number[] | null = null
  return chords.map((c) => {
    if (!c) return []
    if (voicing !== 'smooth') return inverted(c, { root: 0, first: 1, second: 2 }[voicing])
    const last: number[] | null = before
    const all = CHORD_TYPES[c.type].tones.map((_, up) => inverted(c, up))
    before = last ? all.reduce((best, k) => (apart(last, k) < apart(last, best) ? k : best)) : all[0]
    return before
  })
}
/** A plain chord with the key's 7th added; any other chord stays as it is. */
export function seventh(c: Chord, tonic: number, mode: Mode): Chord {
  const type: ChordType = c.type === 'm' ? 'm7' : c.type === 'dim' ? 'm7♭5' : c.type !== '' ? c.type
    : SCALES[mode].includes(pc(c.root + 11 - tonic)) ? 'maj7' : '7'
  return { ...c, type }
}
/** The chord without its 7th. */
export const triad = (c: Chord): Chord =>
  ({ ...c, type: ({ '7': '', maj7: '', m7: 'm', 'm7♭5': 'dim' } as Partial<Record<ChordType, ChordType>>)[c.type] ?? c.type })
export const inChord = (c: Chord, key: number) => chordTones(c).includes(pc(key))
export const chordAt = (blocks: ChordBlock[], tick: number) =>
  blocks.find((b) => tick >= b.start && tick < b.start + b.len)?.chord ?? null

/** The pitch classes a passing note may use over a chord: the key, bent to fit chord notes outside it. */
export function scaleOver(tonic: number, mode: Mode, chord: Chord | null): number[] {
  const scale = new Set(SCALES[mode].map((s) => pc(tonic + s)))
  if (chord)
    for (const t of chordTones(chord)) {
      // the raised 7th in minor (E major in A minor) stands in for the plain one
      if (!scale.has(t) && mode === 'minor' && t === pc(tonic + 11)) scale.delete(pc(tonic + 10))
      scale.add(t)
    }
  return [...scale]
}

/** The nearest key whose pitch class is in the set; a tie goes down, as in LYNX. */
export function nearest(key: number, pcs: number[]): number {
  for (let d = 0; d < 12; d++) {
    if (key - d >= 0 && pcs.includes(pc(key - d))) return key - d
    if (key + d <= 127 && pcs.includes(pc(key + d))) return key + d
  }
  return key
}

/** The seven triads of a key, for the chord picker. */
export function diatonic(tonic: number, mode: Mode): { chord: Chord; roman: string }[] {
  const romans = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii']
  return SCALES[mode].map((s, i) => {
    const at = (n: number) => pc(SCALES[mode][(i + n) % 7] - s)
    const type: ChordType = at(4) === 6 ? 'dim' : at(2) === 4 ? '' : 'm'
    return { chord: { root: pc(tonic + s), type }, roman: type === '' ? romans[i].toUpperCase() : romans[i] + (type === 'dim' ? '°' : '') }
  })
}

type Step = [semitones: number, type: ChordType]
export interface Progression { id: string; label: string; steps: Step[] }
export const PROGRESSIONS: Record<Mode, Progression[]> = {
  minor: [
    { id: 'm1', label: 'i – VI – III – VII', steps: [[0, 'm'], [8, ''], [3, ''], [10, '']] },
    { id: 'm2', label: 'i – VII – VI – VII', steps: [[0, 'm'], [10, ''], [8, ''], [10, '']] },
    { id: 'm3', label: 'i – iv – VII – III', steps: [[0, 'm'], [5, 'm'], [10, ''], [3, '']] },
    { id: 'm4', label: 'i – VI – iv – V', steps: [[0, 'm'], [8, ''], [5, 'm'], [7, '']] },
    { id: 'm5', label: 'i – VII – VI – V', steps: [[0, 'm'], [10, ''], [8, ''], [7, '']] },
    { id: 'm6', label: 'VI – VII – i – i', steps: [[8, ''], [10, ''], [0, 'm'], [0, 'm']] },
    { id: 'm7', label: 'i – iv – VII – III – VI – iv – V – i', steps: [[0, 'm'], [5, 'm'], [10, ''], [3, ''], [8, ''], [5, 'm'], [7, ''], [0, 'm']] },
    { id: 'm8', label: 'i – VI – III – VII – i – VI – iv – V', steps: [[0, 'm'], [8, ''], [3, ''], [10, ''], [0, 'm'], [8, ''], [5, 'm'], [7, '']] },
  ],
  major: [
    { id: 'M1', label: 'I – V – vi – IV', steps: [[0, ''], [7, ''], [9, 'm'], [5, '']] },
    { id: 'M2', label: 'vi – IV – I – V', steps: [[9, 'm'], [5, ''], [0, ''], [7, '']] },
    { id: 'M3', label: 'I – vi – IV – V', steps: [[0, ''], [9, 'm'], [5, ''], [7, '']] },
    { id: 'M4', label: 'I – IV – V – IV', steps: [[0, ''], [5, ''], [7, ''], [5, '']] },
    { id: 'M5', label: 'ii7 – V7 – Imaj7 – vi7', steps: [[2, 'm7'], [7, '7'], [0, 'maj7'], [9, 'm7']] },
    { id: 'M6', label: 'IV – V – iii – vi', steps: [[5, ''], [7, ''], [4, 'm'], [9, 'm']] },
    { id: 'M7', label: 'I – V – vi – iii – IV – I – IV – V', steps: [[0, ''], [7, ''], [9, 'm'], [4, 'm'], [5, ''], [0, ''], [5, ''], [7, '']] },
    { id: 'M8', label: 'I – V – vi – IV – I – V – IV – I', steps: [[0, ''], [7, ''], [9, 'm'], [5, ''], [0, ''], [7, ''], [5, ''], [0, '']] },
  ],
}
/** One chord a bar; a four-bar progression repeats to fill eight bars. */
export const buildChords = (p: Progression, tonic: number, bars: number): (Chord | null)[] =>
  Array.from({ length: bars }, (_, i) => {
    const [s, type] = p.steps[i % p.steps.length]
    return { root: pc(tonic + s), type }
  })
export const toBlocks = (chords: (Chord | null)[]): ChordBlock[] =>
  chords.flatMap((chord, i) => (chord ? [{ start: i * BAR, len: BAR, chord }] : []))
