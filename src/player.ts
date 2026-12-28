// Plays the melody and chords with Web Audio. It reads the song a moment ahead of the sound, so edits are heard at once.
import { padKeys } from './midi.ts'
import { BAR, chordAt, chordName, melodyOf, PPQ, toBlocks, type Melody } from './rules/theory.ts'
import { endOf, get, loopOf, placed, set } from './store.ts'

const SLICE = PPQ / 8, AHEAD = 0.12
let ac: AudioContext | null = null
let run: { out: GainNode; pad: BiquadFilterNode; timer: number; pos: number; time: number; chord: string; voice: GainNode | null; heard: [number, number, number][]; end: number } | null = null

function context() {
  ac ??= new AudioContext()
  void ac.resume()
  return ac
}
function tone(key: number, at: number, long: number, gain: number, type: OscillatorType, soft: boolean, to: AudioNode) {
  const c = ac!, osc = c.createOscillator(), env = c.createGain()
  const rise = soft ? 0.04 : 0.008, stop = at + Math.max(long, 0.06)
  osc.type = type
  osc.frequency.value = 440 * 2 ** ((key - 69) / 12)
  env.gain.setValueAtTime(0, at)
  env.gain.linearRampToValueAtTime(gain, at + rise)
  env.gain.setValueAtTime(gain, Math.max(at + rise, stop - 0.05))
  env.gain.linearRampToValueAtTime(0, stop)
  osc.connect(env).connect(to)
  osc.start(at)
  osc.stop(stop + 0.02)
}
const SOUND: Record<Melody, [gain: number, type: OscillatorType]> = { 1: [0.2, 'triangle'], 2: [0.06, 'square'] }
/** One short note, to hear a pitch while drawing. */
export function preview(key: number, melody: Melody = get().melody) {
  if (run) return
  const c = context()
  tone(key, c.currentTime + 0.005, 0.22, ...SOUND[melody], false, c.destination)
}
export function stop() {
  if (!run) return
  clearInterval(run.timer)
  run.out.disconnect()
  run = null
  set({ playing: false })
}
export function toggle() {
  if (run) return stop()
  const c = context(), out = c.createGain(), pad = c.createBiquadFilter()
  pad.type = 'lowpass'
  pad.frequency.value = 1000
  pad.connect(out)
  out.connect(c.destination)
  run = { out, pad, timer: window.setInterval(tick, 25), pos: loopOf()?.[0] ?? 0, time: c.currentTime + 0.08, chord: '?', voice: null, heard: [], end: 0 }
  set({ playing: true })
  tick()
}
function tick() {
  if (!run || !ac) return
  const s = get(), blocks = toBlocks(s.song.chords), notes = placed(s).filter((n) => !s.hear || melodyOf(n) === s.hear), perTick = 60 / s.bpm / PPQ
  while (!run.end && run.time < ac.currentTime + AHEAD) {
    const loop = loopOf(s), last = loop ? loop[1] : endOf(s.song)
    let fresh = run.pos % BAR === 0
    if (loop && (run.pos >= last || run.pos < loop[0])) {
      // round again; when the loop has moved, keep the place in the bar so the pulse carries on
      const to = run.pos === last ? loop[0] : loop[0] + ((((run.pos - loop[0]) % BAR) + BAR) % BAR)
      run.pos = to < last ? to : loop[0]
      fresh = true
    } else if (run.pos >= last) {
      run.end = run.time
      break
    }
    const next = Math.min(run.pos + SLICE, last), chord = s.chordsOn ? chordAt(blocks, run.pos) : null
    const name = chord ? chordName(chord) : ''
    if (fresh || name !== run.chord) {
      if (run.voice) {
        run.voice.gain.setValueAtTime(1, run.time)
        run.voice.gain.linearRampToValueAtTime(0, run.time + 0.04)
      }
      run.voice = ac.createGain()
      run.voice.connect(run.pad)
      run.chord = name
      const until = Math.min((Math.floor(run.pos / BAR) + 1) * BAR, last)
      if (chord) for (const key of padKeys(chord)) tone(key, run.time, (until - run.pos) * perTick, 0.06, 'sawtooth', true, run.voice)
    }
    for (const n of notes)
      if (n.start >= run.pos && n.start < next)
        tone(n.key, run.time + (n.start - run.pos) * perTick, Math.min(n.len, last - n.start) * perTick, ...SOUND[melodyOf(n)], false, run.out)
    run.heard.push([run.time, run.pos, perTick])
    if (run.heard.length > 40) run.heard.shift()
    run.time += (next - run.pos) * perTick
    run.pos = next
  }
  if (run.end && ac.currentTime >= run.end) stop()
}
/** Where the sound is now, in ticks, or null when stopped. */
export function position(): number | null {
  if (!run || !ac) return null
  const now = ac.currentTime, h = run.heard.findLast((x) => x[0] <= now)
  return h ? h[1] + Math.min(SLICE, (now - h[0]) / h[2]) : null
}
