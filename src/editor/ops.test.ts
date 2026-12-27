import { expect, it } from 'vitest'
import { DEFAULT_RULES } from '../rules/rules.ts'
import { BAR, PPQ, toBlocks } from '../rules/theory.ts'
import { midiFile } from '../midi.ts'
import { around, move, nudgePitch, paste, repeatAt, resize } from './ops.ts'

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
