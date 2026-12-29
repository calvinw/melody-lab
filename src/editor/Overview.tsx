import { useEffect, useLayoutEffect, useRef, type PointerEvent, type RefObject } from 'react'
import { position } from '../player.ts'
import { melodyOf, type Note } from '../rules/theory.ts'
import { useStore } from '../store.ts'
import { NOTES } from './colors.ts'
import { BAR_MAX, dragged, grabAt, type Grab } from './view.ts'

const CURSOR: Record<Grab, string> = { window: 'grab', left: 'ew-resize', right: 'ew-resize', outside: 'default' }

interface Props {
  notes: Note[]; bars: number; end: number
  scroller: RefObject<HTMLDivElement | null>
  /** The width of the piano keys, of all bars as zoomed, and of the piano roll. */
  keys: number; width: number; room: number
  small: boolean
  onShow: (start: number, length: number, zooms: boolean) => void
  onAll: () => void
}

/** The strip above the piano roll, as in FL Studio and LYNX SHARE: the whole melody small, with a window around what is
 *  in view. Dragging the window scrolls, and dragging its ends zooms. */
export function Overview({ notes, bars, end, scroller, keys, width, room, small, onShow, onAll }: Props) {
  const strip = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null), line = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; grab: Grab; from: number; x: number; start: number; length: number; moved: boolean } | null>(null)
  const { playing } = useStore(), across = room - keys, height = small ? 28 : 22

  // the window goes along with every scroll, without drawing the rest again
  useLayoutEffect(() => {
    const el = scroller.current!
    const place = () => {
      frame.current!.style.left = `${(el.scrollLeft / width) * 100}%`
      frame.current!.style.width = `${Math.min(1, across / width) * 100}%`
    }
    place()
    el.addEventListener('scroll', place)
    return () => el.removeEventListener('scroll', place)
  }, [scroller, width, across])
  useEffect(() => {
    if (!playing) return
    const el = line.current!
    let next = 0
    const draw = () => {
      const p = position()
      el.style.opacity = p === null ? '0' : '1'
      if (p !== null) el.style.left = `${(p / end) * 100}%`
      next = requestAnimationFrame(draw)
    }
    draw()
    return () => { cancelAnimationFrame(next); el.style.opacity = '0' }
  }, [playing, end])

  /** Where the pointer is, what is in view and what it would take hold of, in bars. */
  const look = (e: PointerEvent) => {
    const box = strip.current!.getBoundingClientRect(), bar = width / bars
    const at = ((e.clientX - box.left) / box.width) * bars, start = scroller.current!.scrollLeft / bar, length = Math.min(bars, across / bar)
    return { at, start, length, grab: grabAt(at, start, length, ((e.pointerType === 'touch' ? 22 : 6) / box.width) * bars) }
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const { at, start, length, grab } = look(e)
    drag.current = { id: e.pointerId, grab, from: at, x: e.clientX, start, length, moved: false }
    if (grab === 'window') e.currentTarget.style.cursor = 'grabbing'
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current, { at, grab } = look(e)
    if (!d) { e.currentTarget.style.cursor = CURSOR[grab]; return }
    if (d.id !== e.pointerId || (!d.moved && Math.abs(e.clientX - d.x) < 3)) return
    d.moved = true
    const [start, length] = dragged(d.grab, d.start, d.length, d.from, at, bars, Math.min(bars, across / BAR_MAX))
    onShow(start, length, d.grab === 'left' || d.grab === 'right')
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return
    drag.current = null
    e.currentTarget.style.cursor = CURSOR[look(e).grab]
  }

  const pitches = notes.map((n) => n.key), low = Math.min(...pitches), high = Math.max(...pitches)
  const span = Math.max(12, high - low + 1), top = (low + high + span) / 2, thick = Math.max(2, (height - 6) / span)
  return (
    <div ref={strip} data-testid="overview" title="Drag the box to scroll, or its ends to zoom. Double-click to show everything."
      className="relative order-first shrink-0 touch-none overflow-hidden rounded-md bg-[#1d282f] select-none" style={{ height, marginLeft: keys + 1, width: across }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={onAll}>
      <svg className="pointer-events-none absolute inset-0 size-full" viewBox={`0 0 ${end} ${height}`} preserveAspectRatio="none" aria-hidden>
        {Array.from({ length: bars - 1 }, (_, i) => <line key={i} x1={((i + 1) * end) / bars} x2={((i + 1) * end) / bars} y1={0} y2={height} stroke="#fff" strokeOpacity={0.15} vectorEffect="non-scaling-stroke" />)}
        {notes.map((n) => <rect key={n.id} x={n.start} width={n.len * 0.94} y={3 + ((top - n.key) / span) * (height - 6 - thick)} height={thick} fill={NOTES[melodyOf(n)]} />)}
      </svg>
      <div ref={line} className="pointer-events-none absolute inset-y-0 w-px bg-white opacity-0" />
      <div ref={frame} data-testid="window" className="pointer-events-none absolute inset-y-0 rounded-md border border-white/50 bg-white/10">
        <span className="absolute inset-y-1 left-0.5 w-1 rounded-full bg-white/70" /><span className="absolute inset-y-1 right-0.5 w-1 rounded-full bg-white/70" />
      </div>
    </div>
  )
}
