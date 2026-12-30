// Plays the melody and chords with Web Audio. It reads the song a moment ahead of the sound, so edits are heard at once.
import { limiter, playNote, type ChordSound } from './instruments.ts'
import { chordHits } from './rules/comping.ts'
import { due } from './rules/generate.ts'
import { BAR, melodyOf, PPQ, toBlocks, type Melody } from './rules/theory.ts'
import { endNotes, every, sendNote, sendsOut, type Sent } from './midiOut.ts'
import { get, loopOf, placed, set, type Track } from './store.ts'

const SLICE = PPQ / 8, AHEAD = 0.12, CHORD_LEVEL = 0.27, CHORD_BOOST = 2.4, PAD_TONE = 1600
let ac: AudioContext | null = null, speakers: AudioNode | null = null
/** What a knob does to the sound: gentler at the bottom than a straight line. */
const loud = (track: Track) => get().volume[track] ** 1.5 * (track === 'chords' ? CHORD_BOOST : 1)
const TRACKS: Track[] = [1, 2, 'chords']
let run: { out: GainNode; tracks: Record<Track, GainNode>; pad: BiquadFilterNode; timer: () => void; pos: number; time: number; chord: string; voice: GainNode | null; heard: [number, number, number][]; sent: Sent[]; chordSent: Sent[] } | null = null

function context() {
  if (!ac) {
    // so an iPhone's silent switch doesn't mute it, as it does web pages that say nothing
    const session = (navigator as { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'playback'
    ac = new AudioContext()
    speakers = limiter(ac)
    speakers.connect(ac.destination)
  }
  void ac.resume()
  return ac
}
/** Gets the sound ready; phones allow that only while a tap is being handled. */
export const wake = () => { context() }
/** One note of the pad. */
function padNote(key: number, at: number, long: number, to: AudioNode) {
  const c = ac!, osc = c.createOscillator(), env = c.createGain()
  const gain = 0.06, rise = 0.04, stop = at + Math.max(long, 0.06)
  osc.type = 'sawtooth'
  osc.frequency.value = 440 * 2 ** ((key - 69) / 12)
  env.gain.setValueAtTime(0, at)
  env.gain.linearRampToValueAtTime(gain, at + rise)
  env.gain.setValueAtTime(gain, Math.max(at + rise, stop - 0.05))
  env.gain.linearRampToValueAtTime(0, stop)
  osc.connect(env).connect(to)
  osc.start(at)
  osc.stop(stop + 0.02)
}
/** How hard a note is struck in another program, from the part's knob. */
const force = (track: Track) => get().volume[track] * 127
/** Each of these sounds here, or goes to another program: then it gives what is needed to end it. */
function playChordNote(key: number, sound: ChordSound, at: number, long: number, to: AudioNode): Sent | null {
  if (sendsOut()) return sendNote(ac!, 'chords', key, force('chords'), at, long)
  if (sound === 'pad') padNote(key, at, long, to)
  else playNote(ac!, sound, key, at, long, to, CHORD_LEVEL)
  return null
}
function playMelodyNote(melody: Melody, key: number, at: number, long: number, to: AudioNode, level?: number): Sent | null {
  if (sendsOut()) return sendNote(ac!, melody, key, force(melody), at, long)
  playNote(ac!, get().sounds[melody], key, at, long, to, level)
  return null
}
/** What takes the pad's edge off. */
function softener(c: AudioContext, to: AudioNode) {
  const low = c.createBiquadFilter()
  low.type = 'lowpass'
  low.frequency.value = PAD_TONE
  low.connect(to)
  return low
}
/** A chord for a moment, to hear its sound while the song is stopped. */
export function previewChord() {
  const { song, chordSound } = get(), first = toBlocks(song.chords).slice(0, 1)
  if (run || !first.length) return
  const c = context(), out = c.createGain()
  out.gain.value = loud('chords')
  out.connect(speakers!)
  const to = chordSound === 'pad' ? softener(c, out) : out
  for (const h of chordHits(first, { ...song, rhythm: 'held' })) playChordNote(h.key, chordSound, c.currentTime + 0.005, 0.9, to)
}
let last: GainNode | null = null, lastSent: Sent | null = null
/** One short note, over the song if it is playing. It cuts off the one before, so a quick drag doesn't pile up. */
export function preview(key: number, melody: Melody = get().melody) {
  const c = context(), out = c.createGain()
  last?.gain.setTargetAtTime(0, c.currentTime, 0.015)
  last = out
  out.connect(speakers!)
  endNotes(c, [lastSent])
  lastSent = playMelodyNote(melody, key, c.currentTime + 0.005, 0.4, out, loud(melody))
}
/** The notes held by hand, by what holds them: the pointer, or a key. */
const held = new Map<string, { out: GainNode; key: number; sent: Sent | null }>()
/** The bar being played live: the song stays in it. While the song is stopped, `under` is its chord, sounding on its own. */
let liveBar: number | null = null, under: { bar: number; out: GainNode; end: number; sent: (Sent | null)[] } | null = null
function endUnder(fade: number) {
  const was = under
  under = null
  if (!was || !ac) return
  clearTimeout(was.end)
  endNotes(ac, was.sent)
  was.out.gain.setTargetAtTime(0, ac.currentTime, fade)
  setTimeout(() => was.out.disconnect(), fade * 8000)
}
/** Takes the song to a bar, or sounds the bar's chord if the song is stopped. */
export function goLive(bar: number) {
  liveBar = bar
  const { song, chordSound, on } = get(), block = toBlocks(song.chords).filter((b) => b.start === bar * BAR)
  if (run || !on.chords || !block.length) return endUnder(0.05)
  if (under?.bar === bar) return clearTimeout(under.end)
  endUnder(0.05)
  const c = context(), out = c.createGain()
  out.gain.value = loud('chords')
  out.connect(speakers!)
  const sent: (Sent | null)[] = []
  under = { bar, out, end: 0, sent }
  const to = chordSound === 'pad' ? softener(c, out) : out
  // the voicing it has in the song, held
  for (const h of chordHits(toBlocks(song.chords), { ...song, rhythm: 'held' })) if (Math.floor(h.start / BAR) === bar) sent.push(playChordNote(h.key, chordSound, c.currentTime + 0.003, 30, to))
}
/** Ends all that is played live, gently. */
export function endLive() {
  rhythm()
  liveBar = null
  // the chord waits a little, for the next note in the same bar
  if (under) under.end = window.setTimeout(() => endUnder(0.3), 900)
  for (const by of [...held.keys()]) letGo(by)
}
export function letGo(by: string, fade = 0.12, at?: number) {
  const was = held.get(by)
  held.delete(by)
  if (!was || !ac) return
  endNotes(ac, [was.sent], at)
  was.out.gain.setTargetAtTime(0, ac.currentTime, fade)
  setTimeout(() => was.out.disconnect(), fade * 8000)
}
/** A note played by hand, now or at a time on the sound's clock: it sounds until `by` plays another or lets go. */
export function playLive(key: number, by = 'hand', at = 0, long = 8) {
  const { melody } = get(), c = context(), out = c.createGain()
  // two keys that land on one note strike it again, not twice as loud
  for (const [who, n] of [...held]) if (who === by || n.key === key) letGo(who, 0.02, Math.max(c.currentTime, at))
  out.connect(speakers!)
  held.set(by, { out, key, sent: playMelodyNote(melody, key, Math.max(c.currentTime, at) + 0.003, long, out, loud(melody)) })
}
let rhythm = () => {}
const SOON = 0.04
/** Plays a rhythm by hand, in time with the song, or from the first note on if the song is stopped. `strike` is asked for
 *  each note just before it sounds (`wait` seconds), so it follows the hand. The first one comes at once. It goes on until `endLive`. */
export function playRhythm(places: { start: number; len: number }[], total: number, strike: (len: number, wait: number) => number) {
  const c = context(), began = c.currentTime, perTick = () => 60 / get().bpm / PPQ
  // only the place in the bar counts, as the song may go from bar to bar meanwhile
  const place = () => (position() ?? (c.currentTime - began) / perTick()) % BAR
  let last = place(), now = last
  // the note at once is not followed by another right on its heels
  let done = now + Math.min(PPQ / 4, Math.min(...places.slice(1).map((p, i) => p.start - places[i].start)) / 2)
  const play = (len: number, wait: number) => { const at = c.currentTime + wait; playLive(strike(len, wait), 'hand', at, len * perTick()) }
  rhythm()
  play((due(places, total, done, now + total + PPQ)[0]?.at ?? now + PPQ) - now, 0)
  rhythm = every(10, () => {
    const p = place(), by = (p - last + BAR) % BAR
    if (by > BAR / 2) return
    last = p
    now += by
    const to = now + SOON / perTick()
    for (const n of due(places, total, done, to)) play(n.place.len, Math.max(0, n.at - now) * perTick())
    done = Math.max(done, to)
  })
}
/** The same for a note being drawn or moved, unless that is switched off. */
export function hear(key: number, melody?: Melody) {
  if (get().hearEdits) preview(key, melody)
}
export function stop() {
  if (!run) return
  run.timer()
  endNotes(ac!, run.sent)
  run.out.disconnect()
  run = null
  set({ playing: false })
}
export function toggle() {
  if (run) return stop()
  const c = context(), out = c.createGain()
  const track = (t: Track) => {
    const g = c.createGain()
    g.gain.value = loud(t)
    g.connect(out)
    return g
  }
  const tracks = { 1: track(1), 2: track(2), chords: track('chords') }, pad = softener(c, tracks.chords)
  out.connect(speakers!)
  endUnder(0.05)
  run = { out, tracks, pad, timer: every(25, tick), pos: loopOf()[0], time: c.currentTime + 0.08, chord: '?', voice: null, heard: [], sent: [], chordSent: [] }
  set({ playing: true })
  tick()
}
function tick() {
  if (!run || !ac) return
  const s = get(), hits = s.on.chords ? chordHits(toBlocks(s.song.chords), s.song) : [], notes = placed(s).filter((n) => s.on[melodyOf(n)]), perTick = 60 / s.bpm / PPQ
  for (const t of TRACKS) run.tracks[t].gain.setTargetAtTime(loud(t), ac.currentTime, 0.015)
  const keep = (n: Sent | null, chord = false) => { if (n) { run!.sent.push(n); if (chord) run!.chordSent.push(n) } }
  run.sent = run.sent.filter((n) => n.state !== 'over')
  // the page was held up: go on from now rather than play all that was missed at once
  if (run.time < ac.currentTime) run.time = ac.currentTime
  while (run.time < ac.currentTime + AHEAD) {
    const loop = liveBar === null ? loopOf(s) : [liveBar * BAR, (liveBar + 1) * BAR], last = loop[1]
    let fresh = run.pos % BAR === 0
    if (run.pos >= last || run.pos < loop[0]) {
      // round again; when the loop has moved, keep the place in the bar so the pulse carries on
      const to = run.pos === last ? loop[0] : loop[0] + ((((run.pos - loop[0]) % BAR) + BAR) % BAR)
      run.pos = to < last ? to : loop[0]
      fresh = true
    }
    const next = Math.min(run.pos + SLICE, last), bar = Math.floor(run.pos / BAR), mine = hits.filter((h) => Math.floor(h.start / BAR) === bar)
    const name = mine.length ? `${mine.map((h) => `${h.start}:${h.key}`).join()} ${s.chordSound}` : ''
    if (fresh || name !== run.chord) {
      if (run.voice) {
        run.voice.gain.setValueAtTime(1, run.time)
        run.voice.gain.linearRampToValueAtTime(0, run.time + 0.04)
      }
      endNotes(ac, run.chordSent, run.time)
      run.chordSent = []
      run.voice = ac.createGain()
      run.voice.connect(s.chordSound === 'pad' ? run.pad : run.tracks.chords)
      run.chord = name
      // starting inside a note, or a change in the middle of one: play the rest of it
      for (const h of mine) if (h.start < run.pos && h.start + h.len > run.pos) keep(playChordNote(h.key, s.chordSound, run.time, (Math.min(h.start + h.len, last) - run.pos) * perTick, run.voice), true)
    }
    for (const h of mine)
      if (h.start >= run.pos && h.start < next) keep(playChordNote(h.key, s.chordSound, run.time + (h.start - run.pos) * perTick, Math.min(h.len, last - h.start) * perTick, run.voice!), true)
    for (const n of notes)
      if (n.start >= run.pos && n.start < next)
        keep(playMelodyNote(melodyOf(n), n.key, run.time + (n.start - run.pos) * perTick, Math.min(n.len, last - n.start) * perTick, run.tracks[melodyOf(n)]))
    run.heard.push([run.time, run.pos, perTick])
    if (run.heard.length > 40) run.heard.shift()
    run.time += (next - run.pos) * perTick
    run.pos = next
  }
}
/** Where the sound is now, or a moment from now (up to a tenth of a second), in ticks; null when stopped. */
export function position(soon = 0): number | null {
  if (!run || !ac) return null
  const now = ac.currentTime + soon, h = run.heard.findLast((x) => x[0] <= now)
  return h ? h[1] + Math.min(SLICE, (now - h[0]) / h[2]) : null
}
