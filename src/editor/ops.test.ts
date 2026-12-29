import { expect, it } from 'vitest'
import { applyRules, DEFAULT_RULES } from '../rules/rules.ts'
import { BAR, PPQ, toBlocks } from '../rules/theory.ts'
import { midiFile } from '../midi.ts'
import { around, copy, lineFor, mark, move, nudgePitch, paste, repeatAt, resize, settle, translate } from './ops.ts'

const song = { tonic: 0, mode: 'major' as const, blocks: toBlocks([{ root: 0, type: '' }]) }
const n = (id: number, start: number, len: number, key: number) => ({ id, start: start * PPQ, len: len * PPQ, key })

it('steps to the next chord note, or by semitone with the rules off', () => {
  const ids = new Set([0])
  expect(nudgePitch([n(0, 0, 1, 60)], ids, 1, song, DEFAULT_RULES)[0].key).toBeGreaterThan(61)
  expect(nudgePitch([n(0, 0, 1, 60)], ids, 1, song, { ...DEFAULT_RULES, snap: false })[0].key).toBe(61)
})
it('keeps a moved group inside the bars and its shape', () => {
  const out = move([n(0, 0, 1, 60), n(1, 2, 1, 64)], new Map([[0, 60], [1, 64]]), new Set([0, 1]), 5 * PPQ, 0, BAR)
  expect(out.map((x) => x.start / PPQ)).toEqual([1, 3])
})
it('pastes at the spot and leaves out what falls past the end', () => {
  const clip = [{ start: PPQ, len: PPQ, key: 60 }, { start: 3 * PPQ, len: PPQ, key: 64 }]
  const out = paste([], clip, 3 * PPQ, BAR)
  expect(out.notes.map((x) => x.start / PPQ)).toEqual([3])
  expect(repeatAt(clip)).toBe(5 * PPQ)
  expect(around([{ start: PPQ * 1.5, len: PPQ, key: 60 }])).toEqual([PPQ, 3 * PPQ])
})
it('never makes a note shorter than the grid or longer than the song', () => {
  expect(resize([n(0, 0, 1, 60)], new Set([0]), -9 * PPQ, PPQ / 4, BAR)[0].len).toBe(PPQ / 4)
  expect(resize([n(0, 2, 1, 60)], new Set([0]), 9 * PPQ, PPQ / 4, BAR)[0].len).toBe(2 * PPQ)
})
it('writes a MIDI file with a tempo, melody and chord track', () => {
  const f = midiFile([n(0, 0, 1, 60)], song.blocks, 120, BAR)
  expect(String.fromCharCode(...f.slice(0, 4))).toBe('MThd')
  expect(f[11]).toBe(3)
})
it('keeps the laid-down pitches through copying, group moves and octaves', () => {
  const notes = [n(0, 0, 1, 61), n(1, 1, 1, 66)], ids = new Set([0, 1])
  const placed = applyRules(notes, song, DEFAULT_RULES), shown = new Map(placed.map((x) => [x.id, x.key]))
  expect(placed.map((x) => x.key)).toEqual([60, 67])
  expect(copy(placed, ids).map((x) => x.key)).toEqual([61, 66])
  expect(move(notes, shown, ids, PPQ, 2, BAR).map((x) => x.key)).toEqual([63, 68])
  expect(move(notes, shown, new Set([0]), 0, 12, BAR)[0].key).toBe(73)
  // a single note goes where it is dropped, counted from where it was seen
  expect(move(notes, shown, new Set([0]), 0, 2, BAR)[0].key).toBe(62)
})
it('settles notes where they sound, and snapping them again moves nothing', () => {
  const notes = [n(0, 0, 0.5, 60), n(1, 0.5, 0.5, 62), n(2, 1, 1, 64), n(3, 2, 1, 66)]
  const placed = applyRules(notes, song, DEFAULT_RULES)
  const settled = settle(notes, new Map(placed.map((x) => [x.id, x.key])))
  expect(settled.map((x) => x.key)).toEqual([60, 62, 64, 67])
  expect(applyRules(settled, song, DEFAULT_RULES).map((x) => x.key)).toEqual([60, 62, 64, 67])
})
it('marks notes for a melody, and copies stay in it', () => {
  // a long note under a run stops the passing note, until it is a melody of its own
  const notes = [n(0, 0, 0.5, 60), n(1, 0.5, 0.5, 62), n(2, 1, 1, 64), n(3, 0.5, 2, 55)]
  const keys = (list: typeof notes) => applyRules(list, song, DEFAULT_RULES).sort((a, b) => a.id - b.id).map((x) => x.key)
  expect(keys(notes)).toEqual([60, 60, 64, 55])
  const marked = mark(notes, new Set([3]), 2)
  expect(keys(marked)).toEqual([60, 62, 64, 55])
  const clip = copy(applyRules(marked, song, DEFAULT_RULES), new Set([3]))
  expect(paste(marked, clip, 0, BAR).notes.at(-1)!.melody).toBe(2)
  expect(mark(marked, new Set([3]), 1)).toEqual(notes)
})
it('gives melody 2 its own MIDI track', () => {
  const f = midiFile([n(0, 0, 1, 60), { ...n(1, 0, 1, 55), melody: 2 }], song.blocks, 120, BAR, { 1: 4, 2: 73, chords: 89 })
  const s = String.fromCharCode(...f)
  expect(f[11]).toBe(4)
  expect(s.split('MTrk').length - 1).toBe(4)
  expect(s).toContain('Melody 2\x00\xc2\x49')
  expect(s).toContain('Chords\x00\xc1\x59')
})
it('moves a whole melody, and back again, without touching the other one', () => {
  const notes = [n(0, 0, 0.5, 60), n(1, 0.5, 0.5, 62), n(2, 1, 1, 64), n(3, 2, 1, 66), { ...n(4, 3, 1, 55), melody: 2 as const }]
  const go = (list: typeof notes, dir: 1 | -1, octave: boolean, rules = DEFAULT_RULES) => translate(list, 1, dir, octave, song, rules, BAR, 40, 91) as typeof notes
  const heard = (list: typeof notes) => applyRules(list, song, DEFAULT_RULES).map((x) => x.key)
  expect(go(notes, 1, true).map((x) => x.key)).toEqual([72, 74, 76, 78, 55])
  expect(go(notes, 1, false, { ...DEFAULT_RULES, snap: false }).map((x) => x.key)).toEqual([61, 63, 65, 67, 55])
  // with the snap on, three steps are an octave, and steps back give the same pitches
  const up = go(notes, 1, false), octave = go(go(up, 1, false), 1, false)
  expect(heard(up)).toEqual([64, 65, 67, 72, 55])
  expect(octave).toEqual(go(notes, 1, true))
  expect(go(go(go(octave, -1, false), -1, false), -1, false)).toEqual(notes)
  expect(translate(notes, 1, -1, true, song, DEFAULT_RULES, BAR, 50, 91)).toBeNull()
})

it('gives a drawn note the line it carries on, or a new one on top', () => {
  const notes = [n(0, 0, 0.5, 60), n(1, 1, 1, 64), { ...n(2, 0, 0.5, 72), line: 1 }, { ...n(3, 1, 1, 76), line: 1 }]
  const at = (start: number, len: number, key: number) => lineFor(notes, { start: start * PPQ, len: len * PPQ, key })
  expect([at(0.5, 0.5, 62), at(0.5, 0.5, 74), at(0, 0.5, 67), at(3.5, 0.5, 60)]).toEqual([undefined, 1, 2, undefined])
})
