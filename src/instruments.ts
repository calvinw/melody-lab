// The sounds a melody can have, made with Web Audio so there is nothing to download.
export type Instrument = 'epiano' | 'flute' | 'clarinet' | 'guitar' | 'synth'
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
  vibrato?: number
}
export const INSTRUMENTS: Record<Instrument, Sound> = {
  epiano: { label: 'Electric piano', program: 4, gain: 0.3, rise: 0.004, fall: 0.55, hold: 0.08, fade: 0.05, wave: [1, 0.12], bell: [1, 1.6, 0.18] },
  flute: { label: 'Flute', program: 73, gain: 0.17, rise: 0.05, fall: 0.2, hold: 0.85, fade: 0.04, wave: [1, 0.28, 0.1, 0.03], vibrato: 9 },
  clarinet: { label: 'Clarinet', program: 71, gain: 0.15, rise: 0.025, fall: 0.2, hold: 0.85, fade: 0.03, wave: [1, 0.03, 0.55, 0.03, 0.28, 0.02, 0.12] },
  guitar: { label: 'Guitar', program: 24, gain: 0.18, rise: 0.003, fall: 0.35, hold: 0, fade: 0.05, wave: [1, 0.6, 0.45, 0.3, 0.22, 0.16, 0.12, 0.08], dull: [8, 1.5, 0.12] },
  synth: { label: 'Soft synth', program: 80, gain: 0.2, rise: 0.008, fall: 0.2, hold: 1, fade: 0.015, wave: [1, 0, -1 / 9, 0, 1 / 25, 0, -1 / 49] },
}

export function playNote(c: BaseAudioContext, name: Instrument, key: number, at: number, long: number, to: AudioNode) {
  const s = INSTRUMENTS[name], hz = 440 * 2 ** ((key - 69) / 12)
  const stop = at + Math.max(long, 0.06), done = stop + s.fade * 7
  const osc = c.createOscillator(), env = c.createGain()
  osc.setPeriodicWave(c.createPeriodicWave(new Float32Array(s.wave.length + 1), new Float32Array([0, ...s.wave]), { disableNormalization: true }))
  osc.frequency.value = hz
  env.gain.setValueAtTime(0, at)
  env.gain.linearRampToValueAtTime(s.gain, at + s.rise)
  env.gain.setTargetAtTime(s.gain * s.hold, at + s.rise, s.fall)
  env.gain.setTargetAtTime(0, stop, s.fade)
  const run = (o: OscillatorNode) => { o.start(at); o.stop(done) }
  if (s.bell) {
    const [ratio, depth, fall] = s.bell, mod = c.createOscillator(), amount = c.createGain()
    mod.frequency.value = hz * ratio
    amount.gain.setValueAtTime(hz * ratio * depth, at)
    amount.gain.setTargetAtTime(hz * ratio * depth * 0.15, at, fall)
    mod.connect(amount).connect(osc.frequency)
    run(mod)
  }
  if (s.vibrato) {
    // only longer notes get it: it comes in after a moment
    const shake = c.createOscillator(), amount = c.createGain()
    shake.frequency.value = 5.2
    amount.gain.setValueAtTime(0, at + 0.2)
    amount.gain.linearRampToValueAtTime(s.vibrato, at + 0.55)
    shake.connect(amount).connect(osc.detune)
    run(shake)
  }
  if (s.dull) {
    const [from, end, fall] = s.dull, low = c.createBiquadFilter(), top = c.sampleRate / 2
    low.type = 'lowpass'
    low.frequency.setValueAtTime(Math.min(hz * from, top), at)
    low.frequency.setTargetAtTime(Math.min(hz * end, top), at, fall)
    osc.connect(low).connect(env)
  } else osc.connect(env)
  env.connect(to)
  run(osc)
}
