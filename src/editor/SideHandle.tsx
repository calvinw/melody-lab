import { useRef } from 'react'
import { set, SIDE, SIDE_MIN, useStore } from '../store.ts'

const MIN = SIDE_MIN, MAX = 520
const clamp = (w: number) => Math.round(Math.min(MAX, window.innerWidth / 2, Math.max(MIN, w)))

/** The gap beside the sidebar: drag it to change the width, double-click for the usual one. */
export function SideHandle() {
  const { side } = useStore(), from = useRef<{ x: number; side: number } | null>(null)
  return (
    <div role="separator" aria-orientation="vertical" aria-label="Sidebar width" aria-valuenow={side} aria-valuemin={MIN} aria-valuemax={MAX} tabIndex={0}
      title="Drag to change the sidebar's width; double-click to reset it"
      className="group absolute inset-y-0 -left-3 hidden w-3 cursor-col-resize touch-none items-center justify-center outline-none lg:flex"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        from.current = { x: e.clientX, side: clamp(side) }
      }}
      onPointerMove={(e) => { if (from.current) set({ side: clamp(from.current.side + from.current.x - e.clientX) }) }}
      onPointerUp={() => { from.current = null }}
      onPointerCancel={() => { from.current = null }}
      onDoubleClick={() => set({ side: SIDE })}
      onKeyDown={(e) => {
        if (e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
        e.preventDefault()
        set({ side: clamp(side + (e.key === 'ArrowLeft' ? 20 : -20)) })
      }}>
      <div className="h-10 w-1 rounded-full bg-white/20 transition-colors group-hover:bg-white/60 group-focus-visible:bg-white group-active:bg-white" />
    </div>
  )
}
