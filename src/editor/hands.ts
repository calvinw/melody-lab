// Playing by hand on keys: the computer's, laid out as in FL Studio and LYNX SHARE, or a MIDI keyboard's.
import { useEffect } from 'react'
import { sendTo } from '../midiOut.ts'
import { get, set, useStore } from '../store.ts'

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
/** Listens to MIDI keyboards, and finds the port to send notes to, while those are switched on. */
export function useMidi() {
  const { midiKeys, midiOut, midiPort } = useStore()
  useEffect(() => {
    if ((!midiKeys && !midiOut) || !canMidi) return
    let access: MIDIAccess | null = null, over = false, using: MIDIOutput | null = null
    const heard = (e: MIDIMessageEvent) => {
      const [status, key, force] = e.data ?? [], kind = status & 0xf0
      if (kind === 0x90 && force > 0) hands.down(`midi${key}`, key)
      else if (kind === 0x80 || kind === 0x90) hands.up(`midi${key}`)
    }
    const look = () => {
      const said: string[] = []
      if (midiOut) {
        const ports = [...access!.outputs.values()].filter((o) => o.state === 'connected')
        // the one chosen, or else a cable to other programs rather than a device
        const port = ports.find((o) => o.id === midiPort) ?? (midiPort ? undefined : ports.find((o) => /IAC|virtual|loop/i.test(o.name ?? '')) ?? ports[0]) ?? null
        if (port !== using) sendTo(port)
        using = port
        set({ ports: ports.map((o) => ({ id: o.id, name: o.name ?? 'MIDI port' })), ...(port && !midiPort ? { midiPort: port.id } : {}) })
        said.push(port ? `Notes go to ${port.name}.` : 'No MIDI port found, so notes sound here.')
      }
      if (midiKeys) {
        // not what we send out ourselves, which a cable brings back
        const found = [...access!.inputs.values()].filter((i) => i.state === 'connected' && !(using && i.name === using.name))
        for (const i of access!.inputs.values()) i.onmidimessage = found.includes(i) ? heard : null
        said.push(found.length ? `MIDI keyboard: ${found.map((i) => i.name).join(', ')}` : 'No MIDI keyboard found yet. Plug one in.')
      }
      set({ message: said.join(' ') })
    }
    const leave = () => sendTo(null)
    window.addEventListener('pagehide', leave)
    navigator.requestMIDIAccess().then((a) => {
      if (over) return
      access = a
      a.onstatechange = (e) => {
        const port = (e as MIDIConnectionEvent).port
        // opening a port to use it is told here too, and is nothing new
        const known = port?.type === 'output' ? get().ports.some((p) => p.id === port.id) : port && (port as MIDIInput).onmidimessage !== null
        if (!port || known === (port.state === 'connected')) return
        hands.allUp()
        look()
      }
      look()
    }, () => { if (!over) set({ midiKeys: false, midiOut: false, message: 'The browser did not allow MIDI.' }) })
    return () => {
      over = true
      window.removeEventListener('pagehide', leave)
      hands.allUp()
      sendTo(null)
      if (!access) return
      access.onstatechange = null
      for (const i of access.inputs.values()) i.onmidimessage = null
    }
  }, [midiKeys, midiOut, midiPort])
}
