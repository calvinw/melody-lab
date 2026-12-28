// A standard MIDI file: tempo, each melody and the chords on their own tracks.
import { CHORD_TYPES, melodyOf, PPQ, type Chord, type ChordBlock, type Melody, type Note } from './rules/theory.ts'

export const padKeys = (c: Chord) => CHORD_TYPES[c.type].tones.map((t) => 48 + c.root + t)

const text = (s: string) => [...new TextEncoder().encode(s)]
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
function vlq(n: number) {
  const out = [n & 127]
  while ((n >>= 7)) out.unshift((n & 127) | 128)
  return out
}
const chunk = (d: number[]) => [...text('MTrk'), ...u32(d.length), ...d]
function track(name: string, notes: { start: number; len: number; key: number }[], channel: number, velocity: number, end: number, program?: number) {
  const events = notes.flatMap((n) => [[n.start, 1, n.key], [n.start + n.len, 0, n.key]]).sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const d = [0, 255, 3, ...vlq(text(name).length), ...text(name)]
  if (program !== undefined) d.push(0, 0xc0 + channel, program)
  let at = 0
  for (const [t, on, key] of events) {
    d.push(...vlq(t - at), (on ? 0x90 : 0x80) + channel, key, on ? velocity : 0)
    at = t
  }
  return chunk([...d, ...vlq(Math.max(0, end - at)), 255, 47, 0])
}
export function midiFile(notes: Note[], blocks: ChordBlock[], bpm: number, end: number, programs?: Record<Melody | 'chords', number>): Uint8Array<ArrayBuffer> {
  const us = Math.round(6e7 / bpm)
  const head = [0, 255, 81, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255, 0, 255, 88, 4, 4, 2, 24, 8, ...vlq(end), 255, 47, 0]
  const pads = blocks.flatMap((b) => padKeys(b.chord).map((key) => ({ start: b.start, len: b.len, key })))
  const one = notes.filter((n) => melodyOf(n) === 1), two = notes.filter((n) => melodyOf(n) === 2)
  const tracks = [
    track(two.length ? 'Melody 1' : 'Melody', one, 0, 100, end, programs?.[1]),
    ...(two.length ? [track('Melody 2', two, 2, 100, end, programs?.[2])] : []),
    track('Chords', pads, 1, 70, end, programs?.chords),
  ]
  return new Uint8Array([...text('MThd'), 0, 0, 0, 6, 0, 1, 0, tracks.length + 1, PPQ >> 8, PPQ & 255, ...chunk(head), ...tracks.flat()])
}
