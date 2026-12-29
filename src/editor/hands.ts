// Playing by hand on keys: the computer's, laid out as in FL Studio and LYNX SHARE, or a MIDI keyboard's.
import { useEffect } from 'react'
import { set, useStore } from '../store.ts'

/** Two rows of the computer's keys as piano keys, each from a C: Z S X D C and so on, and Q 2 W 3 E an octave higher. By
 *  where the keys are, not by what they say, so other keyboard layouts work too. */
const LOWER = ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM']
const UPPER = ['KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI']
/** How far above the lowest C a key of the computer plays. */
export const PIANO = new Map([...LOWER.map((c, i) => [c, i] as const), ...UPPER.map((c, i) => [c, 12 + i] as const)])
/** The letter to press for a note that far above the lowest C. */
export const LETTERS = new Map([...PIANO].map(([c, i]) => [i, c.replace(/^(Key|Digit)/, '')]))

/** What keys ask of the piano roll on the screen; it fills these in. `id` says which key, to let go of the same one. */
export const hands: { down: (id: string, key: number) => void; up: (id: string) => void; allUp: () => void; turn: (by: 1 | -1) => void } =
  { down: () => {}, up: () => {}, allUp: () => {}, turn: () => {} }

export const canMidi = 'requestMIDIAccess' in navigator
/** Listens to MIDI keyboards while that is switched on. */
export function useMidi() {
  const { midiKeys } = useStore()
  useEffect(() => {
    if (!midiKeys || !canMidi) return
    let access: MIDIAccess | null = null, over = false
    const heard = (e: MIDIMessageEvent) => {
      const [status, key, force] = e.data ?? [], kind = status & 0xf0
      if (kind === 0x90 && force > 0) hands.down(`midi${key}`, key)
      else if (kind === 0x80 || kind === 0x90) hands.up(`midi${key}`)
    }
    const listen = () => {
      const found = [...access!.inputs.values()].filter((i) => i.state === 'connected')
      for (const i of found) i.onmidimessage = heard
      set({ message: found.length ? `MIDI keyboard: ${found.map((i) => i.name).join(', ')}` : 'No MIDI keyboard found yet. Plug one in.' })
    }
    navigator.requestMIDIAccess().then((a) => {
      if (over) return
      access = a
      a.onstatechange = (e) => { if ((e as MIDIConnectionEvent).port?.type === 'input') { hands.allUp(); listen() } }
      listen()
    }, () => { if (!over) set({ midiKeys: false, message: 'The browser did not allow MIDI keyboards.' }) })
    return () => {
      over = true
      hands.allUp()
      if (!access) return
      access.onstatechange = null
      for (const i of access.inputs.values()) i.onmidimessage = null
    }
  }, [midiKeys])
}
