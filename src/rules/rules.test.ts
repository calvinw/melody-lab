import { describe, expect, it } from 'vitest'
import cases from './cases.json'
import { chordHits, type ChordRhythm } from './comping.ts'
import { due, liveRhythm, paintRhythm, randomMelody, type Feel } from './generate.ts'
import { applyRules, DEFAULT_RULES } from './rules.ts'
import { BAR, buildChords, inChord, chordAt, NAMES, pc, PPQ, PROGRESSIONS, scaleOver, seventh, toBlocks, triad, voicings, type Chord, type ChordType, type Mode } from './theory.ts'

const parse = (s: string): Chord | null => {
  const m = /^([A-G]♯?)(.*)$/.exec(s)
  return m && { root: NAMES.indexOf(m[1]), type: m[2] as ChordType }
}

// The shared cases: times in beats, all in C major. Another version of the rules (C++ in LYNX) can run the same file.
describe('shared cases', () => {
  for (const c of cases)
    it(c.name, () => {
      const song = { tonic: 0, mode: 'major' as Mode, blocks: toBlocks(c.chords.map(parse)) }
      const notes = c.notes.map(([s, l, key], id) => ({ id, start: s * PPQ, len: l * PPQ, key, free: c.free?.includes(id), melody: c.melody2?.includes(id) ? 2 as const : undefined }))
      const out = applyRules(notes, song, { ...DEFAULT_RULES, ...c.rules }).sort((a, b) => a.id - b.id)
      expect(out.map((n) => n.key)).toEqual(c.keys)
      expect(out.map((n) => n.why)).toEqual(c.why)
      expect(out.map((n) => n.drawn)).toEqual(notes.map((n) => n.key))
    })
})

it('uses the raised seventh over V in minor', () => {
  expect(scaleOver(9, 'minor', { root: 4, type: '' }).sort((a, b) => a - b)).toEqual([0, 2, 4, 5, 8, 9, 11])
})

it('writes random melodies in the key, which the rules then fit to the chords', () => {
  let seed = 1
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  let moved = 0, stepping = 0
  for (const mode of ['major', 'minor'] as Mode[])
    for (const p of PROGRESSIONS[mode])
      for (let tonic = 0; tonic < 12; tonic++)
        for (const feel of ['calm', 'medium', 'busy'] as Feel[])
          for (const bars of [4, 8]) {
            const song = { tonic, mode, blocks: toBlocks(buildChords(p, tonic, bars)) }
            const tune = randomMelody(song, 0, bars, feel, rand).map((n, id) => ({ ...n, id }))
            expect(tune.length).toBeGreaterThan(bars)
            tune.forEach((n, i) => {
              expect(n.start + n.len).toBeLessThanOrEqual(tune[i + 1]?.start ?? bars * BAR)
              expect(n.key).toBeGreaterThanOrEqual(57)
              expect(n.key).toBeLessThanOrEqual(81)
              expect(scaleOver(tonic, mode, chordAt(song.blocks, n.start))).toContain(pc(n.key))
            })
            for (const n of applyRules(tune, song, DEFAULT_RULES)) {
              const chord = chordAt(song.blocks, n.start)!, steps = n.why === 'passing' || n.why === 'neighbor'
              expect(inChord(chord, n.key) || steps).toBe(true)
              expect(scaleOver(tonic, mode, chord)).toContain(pc(n.key))
              if (n.key !== n.drawn) moved++
              if (steps) stepping++
            }
          }
  expect(moved).toBeGreaterThan(0)
  expect(stepping).toBeGreaterThan(0)
})

it('adds the 7th that is in the key, and takes it off again', () => {
  const names = (s: string, tonic: number, mode: Mode) => s.split(' ').map((c) => seventh(parse(c)!, tonic, mode)).map((c) => NAMES[c.root] + c.type).join(' ')
  expect(names('C Dm Em F G Am Bdim', 0, 'major')).toBe('Cmaj7 Dm7 Em7 Fmaj7 G7 Am7 Bm7♭5')
  expect(names('Am F C G E Gsus4', 9, 'minor')).toBe('Am7 Fmaj7 Cmaj7 G7 E7 Gsus4')
  for (const c of 'C Dm Bdim'.split(' ').map((n) => parse(n)!)) expect(triad(seventh(c, 0, 'major'))).toEqual(c)
})

it('plays chords from the root, inverted, or close to the chord before', () => {
  const chords = ['Am', 'F', 'C', 'G'].map(parse)
  expect(voicings(chords)).toEqual([[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]])
  expect(voicings(chords, 'first')).toEqual([[48, 52, 57], [57, 60, 65], [52, 55, 60], [59, 62, 67]])
  expect(voicings(chords, 'second')).toEqual([[52, 57, 60], [48, 53, 57], [55, 60, 64], [50, 55, 59]])
  expect(voicings(chords, 'smooth')).toEqual([[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]])
  expect(voicings([chords[0], null, chords[1]], 'smooth')).toEqual([[57, 60, 64], [], [57, 60, 65]])
})

it('fills every bar with a painted rhythm, two bars in turn', () => {
  for (const feel of ['calm', 'medium', 'busy'] as Feel[])
    for (let i = 0; i < 50; i++) {
      const places = paintRhythm(feel, 4)
      places.forEach((p, k) => expect(p.start + p.len).toBe(places[k + 1]?.start ?? 4 * BAR))
      const bar = (b: number) => places.filter((p) => Math.floor(p.start / BAR) === b).map((p) => p.start - b * BAR).join()
      expect(bar(0)).toBe(bar(2))
      expect(bar(0)).not.toBe(bar(1))
    }
})

it('never moves a line that is there when another is laid over it', () => {
  let seed = 3
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (const mode of ['major', 'minor'] as Mode[])
    for (const p of PROGRESSIONS[mode])
      for (let i = 0; i < 20; i++) {
        const song = { tonic: i % 12, mode, blocks: toBlocks(buildChords(p, i % 12, 4)) }
        let notes: Parameters<typeof applyRules>[0] = [], before = new Map<number, number>()
        for (let line = 0; line < 4; line++) {
          notes = [...notes, ...randomMelody(song, 0, 4, (['calm', 'medium', 'busy'] as Feel[])[line % 3], rand).map((n, k) => ({ ...n, id: line * 100 + k, line }))]
          const now = new Map(applyRules(notes, song, DEFAULT_RULES).map((n) => [n.id, n.key]))
          for (const [id, key] of before) expect(now.get(id)).toBe(key)
          before = now
        }
      }
})

it('stacks a second line of the same melody on the same chord note', () => {
  const song = { tonic: 0, mode: 'major' as Mode, blocks: toBlocks([parse('C')]) }
  const note = (id: number, more = {}) => ({ id, start: 0, len: PPQ, key: 62, ...more })
  const keys = (...notes: ReturnType<typeof note>[]) => applyRules(notes, song, DEFAULT_RULES).sort((a, b) => a.id - b.id).map((n) => n.key)
  expect(keys(note(0), note(1, { line: 1 }), note(2, { line: 2 }))).toEqual([60, 60, 60])
  expect(keys(note(0), note(1, { line: 1, melody: 2 }))).toEqual([60, 64])
})

it('plays the chords in each rhythm, inside the bar and without one key twice at once', () => {
  const blocks = toBlocks(['Am', 'F', null, 'G7'].map((c) => (c ? parse(c) : null)))
  const at = (rhythm: ChordRhythm, bass = false) => chordHits(blocks, { rhythm, bass }).filter((h) => h.start < BAR).map((h) => `${h.start / PPQ}:${h.key}`).join(' ')
  expect(at('held', true)).toBe('0:45 0:57 0:60 0:64')
  expect(at('syncopated')).toBe('0:57 0:60 0:64 1.5:57 1.5:60 1.5:64 3:57 3:60 3:64')
  expect(at('up')).toBe('0:57 0.5:60 1:64 1.5:69 2:57 2.5:60 3:64 3.5:69')
  expect(at('updown')).toBe('0:57 0.5:60 1:64 1.5:69 2:64 2.5:60 3:57 3.5:60')
  for (const rhythm of ['held', 'pulse', 'offbeat', 'syncopated', 'up', 'updown'] as ChordRhythm[])
    for (const voicing of ['root', 'first', 'second', 'smooth'] as const) {
      const hits = chordHits(blocks, { rhythm, voicing, bass: true })
      expect(hits.some((h) => Math.floor(h.start / BAR) === 2)).toBe(false)
      for (const h of hits) {
        expect(Math.floor((h.start + h.len - 1) / BAR)).toBe(Math.floor(h.start / BAR))
        expect(inChord(chordAt(blocks, h.start)!, h.key)).toBe(true)
        expect(hits.filter((o) => o.key === h.key && o.start < h.start + h.len && o.start + o.len > h.start)).toHaveLength(1)
      }
    }
})

it('repeats a rhythm for playing live', () => {
  const places = [{ start: 0 }, { start: 3 }], at = (from: number, to: number) => due(places, 4, from, to).map((n) => n.at)
  expect(at(0, 8)).toEqual([3, 4, 7, 8])
  expect(at(3, 3)).toEqual([])
  expect(at(4.5, 6.9)).toEqual([])
  expect(at(10, 12)).toEqual([11, 12])
})

it('plays a live rhythm faster and shorter, and still fills the bars', () => {
  for (const feel of ['calm', 'medium', 'busy'] as Feel[])
    for (const speed of [1, 2, 3, 4]) {
      const full = liveRhythm(feel, 4, speed, 1, () => 0.3), short = liveRhythm(feel, 4, speed, 0.25, () => 0.3)
      expect(full.reduce((t, p) => t + p.len, 0)).toBeCloseTo(4 * BAR)
      expect(full.length / speed).toBeCloseTo(paintRhythm(feel, 4, () => 0.3).length, -1)
      expect(short.map((p) => p.start)).toEqual(full.map((p) => p.start))
      expect(short[0].len).toBeCloseTo(full[0].len / 4)
    }
})
