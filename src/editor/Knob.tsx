import { useRef } from 'react'
import { get, set, useStore, VOLUME, type Track } from '../store.ts'

const TRAVEL = 130 // pixels of mouse movement from silent to full
const at = (deg: number, r: number) => [16 + r * Math.sin((deg * Math.PI) / 180), 16 - r * Math.cos((deg * Math.PI) / 180)].map((n) => n.toFixed(2)).join(' ')
const arc = (to: number) => `M ${at(-135, 13)} A 13 13 0 ${to > 45 ? 1 : 0} 1 ${at(to, 13)}`

/** A volume knob: drag up or down (Shift for fine steps), arrow keys, double-click for the usual level. */
export function Knob({ track, name, color }: { track: Track; name: string; color: string }) {
  const value = useStore().volume[track], from = useRef<{ y: number; value: number } | null>(null)
  const turn = (to: number) => {
    const v = Math.min(1, Math.max(0, to))
    set({ volume: { ...get().volume, [track]: v }, message: `${name} volume ${Math.round(v * 100)}%` })
  }
  const angle = -135 + value * 270, percent = Math.round(value * 100)
  return (
    <div role="slider" tabIndex={0} aria-label={`${name} volume`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${percent}%`}
      title={`${name} volume ${percent}%. Drag up or down; double-click to reset.`}
      className="size-8 cursor-ns-resize touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        from.current = { y: e.clientY, value }
      }}
      onPointerMove={(e) => {
        const f = from.current
        if (!f || e.clientY === f.y) return
        const to = Math.min(1, Math.max(0, f.value + (f.y - e.clientY) / (TRAVEL * (e.shiftKey ? 5 : 1))))
        from.current = { y: e.clientY, value: to }
        turn(to)
      }}
      // the focus leaves it, so the editor's keys work straight away
      onPointerUp={(e) => { from.current = null; e.currentTarget.blur() }}
      onPointerCancel={() => { from.current = null }}
      onDoubleClick={() => turn(VOLUME[track])}
      onKeyDown={(e) => {
        const by = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05 }[e.key]
        if (!by || e.metaKey || e.ctrlKey || e.altKey) return
        e.preventDefault()
        turn(value + (e.shiftKey ? by / 5 : by))
      }}>
      <svg viewBox="0 0 32 32" className="pointer-events-none size-full" fill="none" strokeWidth={3} strokeLinecap="round">
        <path d={arc(135)} stroke="#3a3d47" />
        {value > 0.005 && <path d={arc(angle)} stroke={color} />}
        <circle cx={16} cy={16} r={8.5} fill="#2a2d36" />
        <path d={`M ${at(angle, 3)} L ${at(angle, 7)}`} stroke="#eceef2" strokeWidth={2} />
      </svg>
    </div>
  )
}
