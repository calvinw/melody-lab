// The sounds a melody can have, made with Web Audio so there is nothing to download.
export type Instrument = 'epiano' | 'flute' | 'clarinet' | 'guitar' | 'synth' | 'supersaw' | 'pluck' | 'acid' | 'chip' | 'glass' | 'organ' | 'strings'
/** The chords can also have the pad, which player.ts makes. */
export type ChordSound = Instrument | 'pad'
interface Sound {
  label: string
  /** General MIDI program, counted from 0 */
  program: number
  gain: number
  /** seconds: to full level, the fall towards `hold` (a share of full level), and the fade after the note */
  rise: number; fall: number; hold: number; fade: number
  /** strength of each harmonic, from the first */
  wave: number[]
  /** a second sine that shakes the first one's pitch: times its frequency, how far, and how quickly that dies away */
  bell?: [ratio: number, depth: number, fall: number]
  /** a lowpass that closes from the first to the second multiple of the pitch */
  dull?: [from: number, to: number, fall: number]
  /** how much the lowpass rings where it closes, in decibels */
  ring?: number
  /** several copies, each this many cents out of tune */
  spread?: number[]
  vibrato?: number
}
const harmonics = (level: (n: number) => number) => Array.from({ length: 40 }, (_, i) => level(i + 1))
const SAW = harmonics((n) => 1 / n)
/** A pulse that is up a quarter of the time, as in old game consoles. */
const PULSE = harmonics((n) => Math.sin((n * Math.PI) / 4) / n)

export const INSTRUMENTS: Record<Instrument, Sound> = {
  epiano: { label: 'Electric piano', program: 4, gain: 0.3, rise: 0.004, fall: 0.55, hold: 0.08, fade: 0.05, wave: [1, 0.12], bell: [1, 1.6, 0.18] },
  flute: { label: 'Flute', program: 73, gain: 0.17, rise: 0.05, fall: 0.2, hold: 0.85, fade: 0.04, wave: [1, 0.28, 0.1, 0.03], vibrato: 9 },
  clarinet: { label: 'Clarinet', program: 71, gain: 0.15, rise: 0.025, fall: 0.2, hold: 0.85, fade: 0.03, wave: [1, 0.03, 0.55, 0.03, 0.28, 0.02, 0.12] },
  guitar: { label: 'Guitar', program: 24, gain: 0.18, rise: 0.003, fall: 0.35, hold: 0, fade: 0.05, wave: [1, 0.6, 0.45, 0.3, 0.22, 0.16, 0.12, 0.08], dull: [8, 1.5, 0.12] },
  synth: { label: 'Soft synth', program: 80, gain: 0.2, rise: 0.008, fall: 0.2, hold: 1, fade: 0.015, wave: [1, 0, -1 / 9, 0, 1 / 25, 0, -1 / 49] },
  supersaw: { label: 'Super saw', program: 81, gain: 0.06, rise: 0.01, fall: 0.3, hold: 0.8, fade: 0.05, wave: SAW, dull: [12, 7, 0.3], spread: [-16, -6, 5, 15] },
  pluck: { label: 'Synth pluck', program: 81, gain: 0.08, rise: 0.003, fall: 0.3, hold: 0, fade: 0.05, wave: SAW, dull: [14, 1.3, 0.08], ring: 5, spread: [-5, 5] },
  acid: { label: 'Acid', program: 87, gain: 0.12, rise: 0.004, fall: 0.3, hold: 0.7, fade: 0.02, wave: SAW, dull: [10, 2, 0.13], ring: 14 },
  chip: { label: 'Chip', program: 80, gain: 0.17, rise: 0.002, fall: 0.15, hold: 0.7, fade: 0.008, wave: PULSE },
  glass: { label: 'Glass bell', program: 98, gain: 0.22, rise: 0.002, fall: 0.5, hold: 0, fade: 0.12, wave: [1], bell: [3.5, 0.5, 0.3] },
  organ: { label: 'Organ', program: 16, gain: 0.1, rise: 0.006, fall: 0.2, hold: 1, fade: 0.015, wave: [1, 0.8, 0.5, 0.4, 0, 0.2, 0, 0.25] },
  strings: { label: 'Strings', program: 48, gain: 0.08, rise: 0.09, fall: 0.3, hold: 0.9, fade: 0.09, wave: SAW, dull: [4, 5, 0.3], spread: [-9, 0, 8], vibrato: 6 },
}

export const PAD = { label: 'Warm pad', program: 89 }
export const chordProgram = (s: ChordSound) => (s === 'pad' ? PAD : INSTRUMENTS[s]).program

/** `level` turns one note of a chord down, so that together they stay under the melody. */
export function playNote(c: BaseAudioContext, name: Instrument, key: number, at: number, long: number, to: AudioNode, level = 1) {
  const s = INSTRUMENTS[name], full = s.gain * level, hz = 440 * 2 ** ((key - 69) / 12)
  const stop = at + Math.max(long, 0.06), done = stop + s.fade * 7
  const env = c.createGain(), wave = c.createPeriodicWave(new Float32Array(s.wave.length + 1), new Float32Array([0, ...s.wave]), { disableNormalization: true })
  const oscs = (s.spread ?? [0]).map((cents) => {
    const o = c.createOscillator()
    o.setPeriodicWave(wave)
    o.frequency.value = hz
    o.detune.value = cents
    return o
  })
  env.gain.setValueAtTime(0, at)
  env.gain.linearRampToValueAtTime(full, at + s.rise)
  env.gain.setTargetAtTime(full * s.hold, at + s.rise, s.fall)
  env.gain.setTargetAtTime(0, stop, s.fade)
  const run = (o: OscillatorNode) => { o.start(at); o.stop(done) }
  if (s.bell) {
    const [ratio, depth, fall] = s.bell, mod = c.createOscillator(), amount = c.createGain()
    mod.frequency.value = hz * ratio
    amount.gain.setValueAtTime(hz * ratio * depth, at)
    amount.gain.setTargetAtTime(hz * ratio * depth * 0.15, at, fall)
    mod.connect(amount)
    oscs.forEach((o) => amount.connect(o.frequency))
    run(mod)
  }
  if (s.vibrato) {
    // only longer notes get it: it comes in after a moment
    const shake = c.createOscillator(), amount = c.createGain()
    shake.frequency.value = 5.2
    amount.gain.setValueAtTime(0, at + 0.2)
    amount.gain.linearRampToValueAtTime(s.vibrato, at + 0.55)
    shake.connect(amount)
    oscs.forEach((o) => amount.connect(o.detune))
    run(shake)
  }
  let into: AudioNode = env
  if (s.dull) {
    const [from, end, fall] = s.dull, low = c.createBiquadFilter(), top = c.sampleRate / 2
    low.type = 'lowpass'
    low.Q.value = s.ring ?? 1
    low.frequency.setValueAtTime(Math.min(hz * from, top), at)
    low.frequency.setTargetAtTime(Math.min(hz * end, top), at, fall)
    low.connect(env)
    into = low
  }
  oscs.forEach((o) => { o.connect(into); run(o) })
  env.connect(to)
}

/** The last stop before the speakers: it holds down peaks, so loud mixes don't distort. */
export function limiter(c: BaseAudioContext) {
  const l = c.createDynamicsCompressor()
  l.threshold.value = -6
  l.knee.value = 0
  l.ratio.value = 20
  l.attack.value = 0.002
  l.release.value = 0.12
  return l
}
