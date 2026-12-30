// Sends what would sound here to another program instead, as MIDI: melody 1 on channel 1, melody 2 on 2, the chords on 3.
// Notes wait here until just before their time, so that stopping takes back the ones that have not gone out.
import type { Track } from './store.ts'

export interface Port { send(data: number[], at?: number): void }
/** A note on its way. Its times are the page's, in milliseconds. */
export interface Sent { track: Track; channel: number; key: number; force: number; on: number; off: number; state: 'waiting' | 'sounding' | 'over' }
const CHANNEL: Record<Track, number> = { 1: 0, 2: 1, chords: 2 }
/** How long before its time a note is handed over (ms); it carries its exact time. */
export const EARLY = 30

export class Outbox {
  private port: Port
  private notes: Sent[] = []
  constructor(port: Port) { this.port = port }
  get busy() { return this.notes.length > 0 }

  add(track: Track, key: number, force: number, on: number, off: number, now: number): Sent {
    const note: Sent = { track, channel: CHANNEL[track], key, force: Math.max(1, Math.min(127, Math.round(force))), on: Math.max(on, now), off: Math.max(off, Math.max(on, now) + 10), state: 'waiting' }
    this.notes.push(note)
    this.flush(now)
    return note
  }
  /** Ends a note at a time, or takes it back if it has not begun by then. */
  end(note: Sent, at: number, now: number) {
    if (note.state === 'over') return
    if (note.state === 'waiting' && note.on >= at) note.state = 'over'
    // after its start, which may have been handed over already
    else note.off = Math.min(note.off, Math.max(at, note.on + 1))
    this.flush(now)
  }
  endAll(now: number) { for (const n of [...this.notes]) this.end(n, now, now) }
  /** Hands over what is due soon, in order; a note ends before the next one of the same pitch begins. */
  flush(now: number) {
    const until = now + EARLY
    for (;;) {
      let next: Sent | null = null, at = Infinity
      for (const n of this.notes) {
        const t = n.state === 'waiting' ? n.on : n.state === 'sounding' ? n.off : Infinity
        if (t <= until && (t < at || (t === at && n.state === 'sounding' && next?.state === 'waiting'))) { next = n; at = t }
      }
      if (!next) break
      if (next.state === 'waiting') {
        // struck again while it sounds: the first one ends here
        for (const n of this.notes) if (n.state === 'sounding' && n.channel === next.channel && n.key === next.key) this.finish(n, at)
        this.port.send([0x90 | next.channel, next.key, next.force], at)
        next.state = 'sounding'
      } else this.finish(next, at)
    }
    this.notes = this.notes.filter((n) => n.state !== 'over')
  }
  private finish(n: Sent, at: number) {
    this.port.send([0x80 | n.channel, n.key, 0], at)
    n.state = 'over'
  }
}

let box: Outbox | null = null, stopTicking = () => {}
/** From now on notes go to this port; null lets them sound here again. */
export function sendTo(port: Port | null) {
  box?.endAll(performance.now())
  stopTicking()
  box = port && new Outbox(port)
  stopTicking = box ? every(10, () => { if (box?.busy) box.flush(performance.now()) }) : () => {}
}
export const sendsOut = () => box !== null

// The sound's clock moves in small jumps, always a little behind; the least lag seen lately is the true one.
let lag = Infinity
const pageTime = (c: BaseAudioContext, at: number) => {
  const seen = performance.now() - c.currentTime * 1000
  lag = seen > lag + 100 ? seen : Math.min(seen, lag + 0.02)
  return at * 1000 + lag
}
/** A note at a time on the sound's clock, for `long` seconds. */
export const sendNote = (c: BaseAudioContext, track: Track, key: number, force: number, at: number, long: number): Sent | null => {
  const on = pageTime(c, at)
  return box?.add(track, key, force, on, on + long * 1000, performance.now()) ?? null
}
export const endNotes = (c: BaseAudioContext, notes: (Sent | null)[], at = c.currentTime) => {
  const t = pageTime(c, at)
  for (const n of notes) if (n) box?.end(n, t, performance.now())
}

/** Does something again and again, also while the window is behind another program's: a page's own timers nearly stop there,
 *  a worker's don't. Both run, since a worker takes a moment to start; `act` must not mind being called more often. */
export function every(ms: number, act: () => void): () => void {
  const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' }))
  const clock = new Worker(url), timer = setInterval(act, ms)
  clock.onmessage = act
  return () => { clearInterval(timer); clock.onmessage = null; clock.terminate(); URL.revokeObjectURL(url) }
}
