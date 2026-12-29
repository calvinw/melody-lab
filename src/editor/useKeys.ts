// The keyboard, as in LYNX SHARE and FL Studio: Cmd on a Mac (Ctrl also works), Ctrl elsewhere.
import { useEffect } from 'react'
import { toggle } from '../player.ts'
import { get, holding, redo, set, undo } from '../store.ts'
import * as act from './actions.ts'
import { hands, PIANO } from './hands.ts'
import { view } from './view.ts'

export function useKeys() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement
      if (holding() || at.closest('input, textarea') || document.querySelector('[role=dialog], [role=listbox]')) return
      const cmd = e.metaKey || e.ctrlKey, k = e.key.length === 1 ? e.key.toLowerCase() : e.key
      const onSlider = at.closest('[role=slider]') !== null
      const run = (f: () => void) => { e.preventDefault(); e.stopPropagation(); f() }
      if (e.code === 'Space' && !cmd && !e.altKey) return run(() => { if (!e.repeat) toggle() })
      if (e.altKey) {
        if (!cmd && !onSlider && (k === 'ArrowUp' || k === 'ArrowDown')) run(() => act.moveMelody(k === 'ArrowUp' ? 1 : -1, e.shiftKey))
        return
      }
      if (cmd && e.shiftKey) return k === 'z' ? run(redo) : undefined
      if (cmd) {
        const on: Record<string, () => void> = {
          a: act.selectAll, c: act.copyNotes, x: act.cutNotes, v: act.pasteNotes, b: act.repeat, d: act.deselect,
          z: undo, y: redo, Enter: act.loopSelection, ArrowUp: () => act.pitch(1, true), ArrowDown: () => act.pitch(-1, true),
        }
        return on[k] ? run(on[k]) : undefined
      }
      if (e.shiftKey) {
        const bars = ({ Digit1: 1, Digit2: 4, Digit4: 'all' } as const)[e.code]
        if (bars) return run(() => view.bars(bars))
        if (onSlider) return
        const on: Record<string, () => void> = {
          ArrowUp: () => act.pitch(1, false), ArrowDown: () => act.pitch(-1, false), ArrowLeft: () => act.shift(-1), ArrowRight: () => act.shift(1),
          q: act.quantizeStarts,
        }
        return on[k] ? run(on[k]) : undefined
      }
      if (get().tool === 'live') {
        const above = PIANO.get(e.code)
        if (above !== undefined) return run(() => { if (!e.repeat) hands.down(e.code, get().keysFrom + above) })
        const octave = (by: number) => { hands.allUp(); set({ keysFrom: Math.max(36, Math.min(60, get().keysFrom + by)) }) }
        const live: Record<string, () => void> = {
          ArrowUp: () => octave(12), ArrowDown: () => octave(-12), ArrowLeft: () => hands.turn(-1), ArrowRight: () => hands.turn(1),
          Escape: () => (get().loop ? act.clearLoop() : act.chooseTool('draw')),
        }
        if (live[k] && !(onSlider && k.startsWith('Arrow'))) return run(live[k])
      }
      const on: Record<string, () => void> = {
        p: () => act.chooseTool('draw'), b: () => act.chooseTool('paint'), d: () => act.chooseTool('erase'), e: () => act.chooseTool('select'), l: () => act.chooseTool('live'),
        f: () => act.toggleFree(), 1: () => act.chooseMelody(1), 2: () => act.chooseMelody(2),
        s: () => set({ sideHidden: !get().sideHidden }),
        Escape: act.clearLoop,
        PageUp: () => view.zoom(1.25), PageDown: () => view.zoom(1 / 1.25),
        Delete: act.removeNotes, Backspace: act.removeNotes,
      }
      if (on[k]) run(() => on[k]())
    }
    // Space released on a focused button would press it too
    const up = (e: KeyboardEvent) => {
      hands.up(e.code)
      if (e.code === 'Space' && !(e.target as HTMLElement).closest('input, textarea, [role=dialog], [role=listbox]')) e.preventDefault()
    }
    // a key let go in another window would sound on
    const away = () => hands.allUp()
    window.addEventListener('blur', away)
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    return () => { window.removeEventListener('blur', away); window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true) }
  }, [])
}
