import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointer, type ReactNode } from 'react'
import { hear, position, preview } from '../player.ts'
import { chordHits, type Hit } from '../rules/comping.ts'
import { paintRhythm } from '../rules/generate.ts'
import { applyRules } from '../rules/rules.ts'
import { BAR, chordNotes, inChord, keyLabel, LOW, melodyOf, noteName, pc, PPQ, scaleOver, TOP, toBlocks, type Chord, type Mode, type Note } from '../rules/theory.ts'
import { endOf, get, hold, holding, live, loopOf, placed, release, ruleSong, set, useStore, workAt, type State } from '../store.ts'
import { chordColor, LINES, NOTES, ROWS } from './colors.ts'
import { ChordPicker } from './ChordPicker.tsx'
import { toggleFree } from './actions.ts'
import { carriedOn, lineFor, move, newLine, nextId, paste, resize } from './ops.ts'

/** How far into the next row, in rows, a painting mouse goes before it counts: a shaky hand stays on its row. */
const SHAKE = 0.25
const ROW = 18, KEYS = 54, LANE = 34, RULER = 26
const HEIGHT = (TOP - LOW + 1) * ROW
const black = (k: number) => [1, 3, 6, 8, 10].includes(pc(k))
const yOf = (k: number) => (TOP - k) * ROW

/** The current melody last, so it is drawn on top and picked first. */
const stacked = (s: State = get()) => [...placed(s)].sort((a, b) => +(melodyOf(a) === s.melody) - +(melodyOf(b) === s.melody))
/** What a new note needs to belong to the current melody. */
const mine = () => (get().melody === 1 ? {} : { melody: get().melody })

/** Each bar's rows: the bar's own color for its chord (lighter for the root, if that is switched on), dark gray for the rest of the key, black outside it. */
const Grid = memo(function Grid({ width, end, step, chords, tonic, mode, lit, roots, hits }: { width: number; end: number; step: number; chords: (Chord | null)[]; tonic: number; mode: Mode; lit: boolean; roots: boolean; hits: Hit[] }) {
  const x = (t: number) => (t / end) * width
  const rows = [], blocks: ReactNode[] = [], lines = [], names: ReactNode[] = [], scales = chords.map((c) => scaleOver(tonic, mode, c))
  for (let k = TOP; k >= LOW; k--) {
    chords.forEach((c, i) => {
      const tone = lit && c && inChord(c, k)
      const struck = hits.filter((h) => h.key === k && Math.floor(h.start / BAR) === i), named = (i + 0.5) * BAR - PPQ / 4
      const fill = tone ? chordColor(i)[roots && pc(k) === c.root ? 'root' : 'chord'] : scales[i].includes(pc(k)) ? ROWS.key : ROWS.outside
      // just left of the middle, between two grid lines, so a note starting on beat 3 doesn't cut the letter in half
      if (tone || struck.length) names.push(<text key={`${k}-${i}`} data-name={`${k}-${i}`} x={x(named)} y={yOf(k) + 13.5} textAnchor="middle" fontSize={13} fontWeight={600} fill="#fff" fillOpacity={0.25} stroke={struck.some((h) => h.start < named && h.start + h.len > named) ? chordColor(i).played : fill} strokeWidth={5} paintOrder="stroke" pointerEvents="none">{noteName(k)}</text>)
      for (const h of struck) blocks.push(<rect key={`p${k}-${h.start}`} data-played={`${k}-${i}`} x={x(h.start) + 1.5} y={yOf(k) + 1} width={x(h.len) - 3} height={ROW - 2} rx={3} fill={chordColor(i).played} />)
      rows.push(<rect key={`${k}-${i}`} data-row={`${k}-${i}`} x={x(i * BAR)} y={yOf(k)} width={x(BAR)} height={ROW} fill={fill} />)
    })
    rows.push(<line key={`l${k}`} x1={0} x2={width} y1={yOf(k) + ROW} y2={yOf(k) + ROW} stroke={pc(k) === 0 ? LINES.octave : LINES.row} strokeWidth={1} />)
  }
  for (let t = 0; t <= end; t += step)
    lines.push(<line key={t} x1={x(t)} x2={x(t)} y1={0} y2={HEIGHT} stroke={t % PPQ === 0 ? LINES.beat : LINES.step} />)
  return <g>{rows}{blocks}{lines}{names}</g>
})

/** One stroke of the Paint tool: where its notes can start, the ones it has laid down, and where the mouse was (`y` in rows from the top). */
interface Stroke { places: { start: number; len: number }[]; ids: Set<number>; tick: number; y: number }
type Gesture =
  | { kind: 'move'; notes: Note[]; ids: Set<number>; shown: Map<number, number>; tick: number; row: number; heard: number | null; armed: boolean }
  | { kind: 'resize'; notes: Note[]; ids: Set<number>; grabbed: Note }
  | ({ kind: 'paint' } & Stroke)
  | { kind: 'erase' }
  | { kind: 'box'; x: number; y: number; base: Set<number>; hit: number | null; add: boolean; moved: boolean }

export function PianoRoll() {
  const s = useStore()
  const scroller = useRef<HTMLDivElement>(null), grid = useRef<SVGSVGElement>(null), head = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const [room, setRoom] = useState(900)
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const pressed = useRef<(number | null)[]>([]) // the notes under the last two presses, for the double click
  const { song } = s, end = endOf(song), notes = stacked(s), loop = loopOf(s)
  const { chords, voicing, rhythm, bass } = song
  const hits = useMemo(() => (s.showPlayed ? chordHits(toBlocks(chords), { voicing, rhythm, bass }) : []), [s.showPlayed, chords, voicing, rhythm, bass])
  // wide enough for the names of a chord's notes beside it
  const narrowest = song.chords.some((c) => c && chordNotes(c).length > 3) ? 172 : 130
  const width = Math.max(song.bars * narrowest, room - KEYS)
  const x = (t: number) => (t / end) * width

  useLayoutEffect(() => {
    const el = scroller.current!
    const watch = new ResizeObserver(() => setRoom(el.clientWidth))
    watch.observe(el)
    // open on the melody, and on the chords as played under it when there is room for both
    const st = get(), view = el.clientHeight - LANE - RULER, keys = placed().map((n) => n.key)
    const both = [...keys, ...(st.showPlayed ? chordHits(toBlocks(st.song.chords), st.song).map((h) => h.key) : [])]
    const tall = (k: number[]) => (Math.max(...k) - Math.min(...k) + 1) * ROW
    const seen = both.length && tall(both) <= view ? both : keys.length ? keys : [69]
    el.scrollTop = (yOf(Math.max(...seen)) + yOf(Math.min(...seen)) + ROW - view) / 2
    return () => watch.disconnect()
  }, [])
  // a melody moved as a whole stays in view
  useEffect(() => {
    if (!s.reveal) return
    const el = scroller.current!, view = el.clientHeight - LANE - RULER
    let top = yOf(s.reveal[1]), bottom = yOf(s.reveal[0]) + ROW
    // its ghosts too, when there is room for both
    const was = get().ghosts.map((n) => yOf(n.key)), high = Math.min(top, ...was), low = Math.max(bottom, ...was.map((y) => y + ROW))
    if (low - high <= view - 2 * ROW) { top = high; bottom = low }
    if (bottom - top > view) el.scrollTop = (top + bottom - view) / 2
    else if (top < el.scrollTop) el.scrollTop = top - ROW
    else if (bottom > el.scrollTop + view) el.scrollTop = bottom - view + ROW
  }, [s.reveal])
  useEffect(() => {
    if (!s.playing) return
    let frame = 0
    const draw = () => {
      const p = position()
      if (head.current) {
        head.current.style.opacity = p === null ? '0' : '1'
        if (p !== null) head.current.style.transform = `translateX(${(p / end) * width}px)`
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    const line = head.current
    return () => { cancelAnimationFrame(frame); if (line) line.style.opacity = '0' }
  }, [s.playing, end, width])
  useEffect(() => {
    const cancel = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !gesture.current) return
      gesture.current = null
      setBox(null)
      release(false)
    }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [])

  const spot = (e: { clientX: number; clientY: number }) => {
    const r = grid.current!.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top
    return { px, py, tick: Math.max(0, Math.min(end - 1, (px / width) * end)), row: Math.max(LOW, Math.min(TOP, TOP - Math.floor(py / ROW))) }
  }
  const noteAt = (px: number, py: number) => {
    const n = stacked().reverse().find((o) => px >= x(o.start) && px < x(o.start + o.len) && py >= yOf(o.key) && py < yOf(o.key) + ROW)
    return n ? { n, edge: x(n.start + n.len) - px < Math.min(9, x(n.len) / 3) } : null
  }
  const floor = (t: number) => Math.floor(t / get().step) * get().step
  const erase = (id: number) => live(get().song.notes.filter((n) => n.id !== id), { selected: new Set([...get().selected].filter((i) => i !== id)) })
  /** Paints like a brush: a note in every box the mouse goes through, up and down as well as along. A box is taken when a
   *  note of the melody was drawn there or sounds where a note from there would land. Notes that snap leave an outline.
   *  With one note at a time, the stroke has a single note at each step along, at the height where the mouse was last. */
  const paintAt = (g: Stroke, tick: number, at: number) => {
    const was = { tick: g.tick, y: g.y }, row = Math.floor(was.y), back = tick < was.tick
    const y = at >= row + 1 && at < row + 1 + SHAKE ? row + 0.999 : at < row && at >= row - SHAKE ? row : at
    g.tick = tick
    g.y = y
    const yAt = (t: number) => (tick === was.tick ? y : was.y + ((y - was.y) * (t - was.tick)) / (tick - was.tick))
    const lo = Math.min(tick, was.tick), hi = Math.max(tick, was.tick)
    const crossed = g.places.filter((p) => p.start <= hi && p.start + p.len > lo)
    for (const place of back ? crossed.reverse() : crossed) {
      const left = Math.max(lo, place.start), right = Math.min(hi, place.start + place.len)
      const [a, b] = tick === was.tick ? [was.y, y] : back ? [yAt(right), yAt(left)] : [yAt(left), yAt(right)]
      const from = Math.floor(a), to = Math.floor(b), dir = to < from ? -1 : 1
      if (get().single) only(g, place, Math.max(LOW, Math.min(TOP, TOP - to)))
      else for (let i = from; i !== to + dir; i += dir) dab(g, place, Math.max(LOW, Math.min(TOP, TOP - i)))
    }
  }
  /** Is there a note of the melody, other than `but`, that was drawn in this box or sounds where a note from here would land? */
  const isTaken = ({ start, len }: { start: number; len: number }, key: number, but?: number) => {
    const { rules, melody, song } = get(), lands = applyRules([{ id: 0, start, len, key, ...mine() }], ruleSong(song), rules)[0].key
    return placed().some((n) => n.id !== but && melodyOf(n) === melody && (n.key === lands || n.drawn === key) && n.start < start + len && n.start + n.len > start)
  }
  /** The stroke's one note at this step, which follows the mouse up and down. Other strokes stay as they are. */
  const only = (g: Stroke, place: { start: number; len: number }, key: number) => {
    const { notes } = get().song, old = notes.find((n) => g.ids.has(n.id) && n.start === place.start)
    if (!old) return dab(g, place, key)
    if (old.key === key || isTaken(place, key, old.id)) return
    lay({ ...old, key }, notes.filter((n) => n !== old), placed().find((n) => n.id === old.id)?.key)
  }
  const dab = (g: Stroke, place: { start: number; len: number }, key: number) => {
    if (isTaken(place, key)) return
    const { notes } = get().song, note = { id: nextId(notes), ...place, key, ...mine() }
    // it carries on a line of this stroke, or starts a new one above or below
    const line = carriedOn(notes.filter((n) => g.ids.has(n.id)), note) ?? newLine(notes)
    g.ids.add(note.id)
    lay({ ...note, line }, notes)
  }
  /** Adds a painted note, with an outline if it snaps, and plays it unless it was `sounded` already. */
  const lay = (note: Note, rest: Note[], sounded?: number) => {
    const { trace } = get()
    live([...rest, note], { trace, ...workAt(note.start) })
    const n = placed().find((o) => o.id === note.id)
    if (!n) return
    if (n.key !== n.drawn) set({ trace: new Set([...trace, n.id]) })
    if (n.key !== sounded) hear(n.key)
  }
  /** Where a stroke of the Paint tool puts its notes: a new rhythm each time, or one length after another. */
  const places = () => {
    const { paint, lastLen, song } = get()
    if (paint !== 'last') return paintRhythm(paint, song.bars)
    return Array.from({ length: Math.ceil(end / lastLen) }, (_, i) => ({ start: i * lastLen, len: Math.min(lastLen, end - i * lastLen) }))
  }

  function down(e: RPointer<SVGSVGElement>) {
    if (gesture.current || holding()) return
    const at = spot(e), hit = noteAt(at.px, at.py), st = get(), cmd = e.metaKey || e.ctrlKey
    e.currentTarget.setPointerCapture(e.pointerId)
    pressed.current = [pressed.current.at(-1) ?? null, hit?.n.id ?? null]
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (e.button === 2 || (e.button === 0 && !cmd && st.tool === 'erase')) {
      hold()
      gesture.current = { kind: 'erase' }
      if (hit) erase(hit.n.id)
      return
    }
    if (e.button !== 0) return
    if (cmd || (st.tool === 'select' && !hit)) {
      gesture.current = { kind: 'box', x: at.px, y: at.py, base: e.shiftKey ? new Set(st.selected) : new Set(), hit: hit?.n.id ?? null, add: e.shiftKey, moved: false }
      return
    }
    hold()
    const shown = () => new Map(placed().map((n) => [n.id, n.key]))
    // the Paint tool always paints, on top of notes too; Shift still drags a copy
    if (hit && (st.tool !== 'paint' || e.shiftKey)) {
      const ids = st.selected.has(hit.n.id) ? new Set(st.selected) : new Set([hit.n.id])
      const pick = { selected: st.selected.has(hit.n.id) ? st.selected : new Set<number>(), lastLen: hit.n.len }
      if (hit.edge && !e.shiftKey) {
        set(pick)
        gesture.current = { kind: 'resize', notes: st.song.notes, ids, grabbed: hit.n }
        return
      }
      if (e.shiftKey) {
        // drag a copy: the copies are what the mouse holds
        const from = placed().filter((n) => ids.has(n.id))
        const out = paste(st.song.notes, from, Math.min(...from.map((n) => n.start)), end)
        live(out.notes, { ...pick, selected: out.ids })
        gesture.current = { kind: 'move', notes: out.notes, ids: out.ids, shown: shown(), tick: at.tick, row: at.row, heard: hit.n.key, armed: !e.shiftKey }
        return
      }
      set({ ...pick, message: '' })
      hear(hit.n.key, melodyOf(hit.n))
      gesture.current = { kind: 'move', notes: st.song.notes, ids, shown: shown(), tick: at.tick, row: at.row, heard: hit.n.key, armed: !e.shiftKey }
      return
    }
    if (st.tool === 'paint') {
      const g = { kind: 'paint' as const, places: places(), ids: new Set<number>(), tick: at.tick, y: at.py / ROW }
      gesture.current = g
      set({ selected: new Set() })
      return paintAt(g, at.tick, at.py / ROW)
    }
    const start = e.altKey ? Math.round(at.tick) : floor(at.tick), id = nextId(st.song.notes)
    const drawn = { start, len: Math.min(st.lastLen, end - start), key: at.row, free: e.shiftKey, ...mine() }
    const next = [...st.song.notes, { ...drawn, id, line: lineFor(st.song.notes, drawn) }]
    live(next, { selected: new Set(), ...workAt(start) })
    const { key, drawn: row } = placed().find((n) => n.id === id)!
    if (key !== row) set({ trace: new Set([id]) })
    hear(key)
    gesture.current = { kind: 'move', notes: next, ids: new Set([id]), shown: new Map([[id, at.row]]), tick: start, row: at.row, heard: key, armed: true }
  }

  /** A double click on a note frees it from the rules, or snaps it again. */
  function twice() {
    const [a, b] = pressed.current
    if (a !== null && a === b && (get().tool === 'draw' || get().tool === 'select')) toggleFree(new Set([a]))
  }

  function drag(e: RPointer<SVGSVGElement>) {
    const g = gesture.current, at = spot(e), st = get()
    if (!g) {
      const hit = noteAt(at.px, at.py), cmd = e.metaKey || e.ctrlKey
      e.currentTarget.style.cursor = cmd ? 'crosshair' : st.tool === 'paint' && !e.shiftKey ? 'default' : hit ? (st.tool === 'erase' ? 'not-allowed' : hit.edge ? 'ew-resize' : 'grab') : st.tool === 'select' ? 'crosshair' : 'default'
      return
    }
    if (g.kind === 'erase') {
      const hit = noteAt(at.px, at.py)
      if (hit) erase(hit.n.id)
    } else if (g.kind === 'paint') paintAt(g, at.tick, at.py / ROW)
    else if (g.kind === 'resize') {
      const to = (at.px / width) * end, step = e.altKey ? 1 : st.step
      const by = Math.round(to / step) * step - (g.grabbed.start + g.grabbed.len)
      const next = resize(g.notes, g.ids, by, e.altKey ? PPQ / 16 : st.step, end)
      live(next, { lastLen: next.find((n) => n.id === g.grabbed.id)!.len, ...workAt(g.grabbed.start) })
    } else if (g.kind === 'move') {
      const raw = (at.px / width) * end - g.tick, step = e.altKey ? 1 : st.step
      const ticks = g.heard !== null && Math.abs(raw) < st.step / 2 ? 0 : Math.round(raw / step) * step
      // Shift pressed during the drag frees the notes (held from the start, it dragged a copy)
      if (!e.shiftKey) g.armed = true
      const moved = move(g.notes, g.shown, g.ids, ticks, at.row - g.row, end)
      const next = e.shiftKey && g.armed ? moved.map((n) => (g.ids.has(n.id) && !n.free ? { ...n, key: at.row === g.row ? g.shown.get(n.id)! : n.key, free: true } : n)) : moved
      // an outline under the mouse for each note that has just been moved and snaps somewhere else
      const spots = new Map(st.song.notes.map((n) => [n.id, `${n.start}:${n.key}`]))
      live(next, { trace: st.trace, ...workAt(next.find((n) => g.ids.has(n.id))!.start) })
      const fresh = placed().filter((n) => g.ids.has(n.id) && n.key !== n.drawn && spots.get(n.id) !== `${n.start}:${n.drawn}`)
      if (fresh.length) set({ trace: new Set([...st.trace, ...fresh.map((n) => n.id)]) })
      const now = placed().find((n) => g.ids.has(n.id))
      if (now && now.key !== g.heard) { g.heard = now.key; hear(now.key, melodyOf(now)) }
    } else {
      if (!g.moved && Math.hypot(at.px - g.x, at.py - g.y) < 4) return
      g.moved = true
      const b = { x: Math.min(g.x, at.px), y: Math.min(g.y, at.py), w: Math.abs(at.px - g.x), h: Math.abs(at.py - g.y) }
      setBox(b)
      const inBox = placed().filter((n) => x(n.start) < b.x + b.w && x(n.start + n.len) > b.x && yOf(n.key) < b.y + b.h && yOf(n.key) + ROW > b.y).map((n) => n.id)
      set({ selected: new Set([...g.base, ...inBox]) })
    }
  }
  function up(e: RPointer<SVGSVGElement>) {
    const g = gesture.current
    gesture.current = null
    if (!g) return
    if (g.kind === 'box') {
      setBox(null)
      if (!g.moved) {
        const next = new Set(g.base)
        if (g.hit !== null) { if (g.add && next.has(g.hit)) next.delete(g.hit); else next.add(g.hit) }
        set({ selected: next })
      }
      return
    }
    release(e.type !== 'pointercancel')
  }

  const part = loop && (loop[0] > 0 || loop[1] < end) ? loop : null

  // the bar numbers: drag across them for a new loop, drag either end to change it, click a bar to loop it (again for
  // the whole song). Nothing changes until the mouse moves or lets go.
  const sweep = useRef<{ x: number; anchor: number; edge: boolean; moved: boolean; was: Pick<State, 'loopMode' | 'range'> } | null>(null)
  const along = (e: RPointer<HTMLDivElement>) => e.clientX - e.currentTarget.getBoundingClientRect().left
  const beatAt = (px: number) => Math.max(0, Math.min(end, Math.round(((px / width) * end) / PPQ) * PPQ))
  /** The loop's end under the mouse: 0 for the left one, 1 for the right one. */
  const edgeAt = (px: number) => {
    if (!part) return null
    const [l, r] = part.map((t) => Math.abs(px - x(t)))
    return Math.min(l, r) > 9 ? null : l < r ? 0 : 1
  }
  const ruler = {
    onPointerDown(e: RPointer<HTMLDivElement>) {
      if (e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      const px = along(e), edge = edgeAt(px), { loopMode, range } = get()
      sweep.current = { x: px, anchor: edge === null ? beatAt(px) : part![1 - edge], edge: edge !== null, moved: false, was: { loopMode, range } }
    },
    onPointerMove(e: RPointer<HTMLDivElement>) {
      const w = sweep.current, px = along(e)
      if (!w) {
        e.currentTarget.style.cursor = edgeAt(px) === null ? 'pointer' : 'ew-resize'
        return
      }
      if (!w.moved && Math.abs(px - w.x) < 4) return
      w.moved = true
      e.currentTarget.style.cursor = 'ew-resize'
      let to = beatAt(px)
      // never shorter than a beat
      if (to === w.anchor) to += (px < x(w.anchor) && to > 0) || to === end ? -PPQ : PPQ
      set({ loopMode: 'range', range: [Math.min(w.anchor, to), Math.max(w.anchor, to)], message: '' })
    },
    onPointerUp() {
      const w = sweep.current
      sweep.current = null
      if (!w || w.moved || w.edge) return
      const bar = Math.min(song.bars - 1, Math.floor(((w.x / width) * end) / BAR)) * BAR
      const same = w.was.loopMode === 'range' && w.was.range[0] === bar && w.was.range[1] === bar + BAR
      set({ ...(same ? { loopMode: 'all' } : { loopMode: 'range', range: [bar, bar + BAR] }), message: '' })
    },
    onPointerCancel() {
      if (sweep.current) set(sweep.current.was)
      sweep.current = null
    },
  }

  return (
    <div ref={scroller} className="relative h-full overflow-auto rounded-lg border border-white/10 bg-[#1d282f] select-none" data-testid="scroller">
      <div className="relative" style={{ width: KEYS + width }}>
        <div className="sticky top-0 z-20 flex bg-[#1d282f]">
          <div className="sticky left-0 z-10 flex items-start bg-[#26333b] px-1.5 pt-2.5 text-[11px] text-muted-foreground" style={{ width: KEYS, height: LANE + RULER }}>Chords</div>
          <div style={{ width }}>
            <div className="relative" style={{ height: LANE }}>
              {song.chords.map((c, i) => <ChordPicker key={i} bar={i} chord={c} left={x(i * BAR)} width={x(BAR)} />)}
            </div>
            <div {...ruler} className="relative cursor-pointer touch-none border-b border-[#0e1519] bg-[#1d282f]" style={{ height: RULER }} data-testid="ruler" title="Drag to loop a stretch, drag its ends to change it, or click a bar">
              {part && <div data-testid="stretch" className="absolute inset-y-0 rounded-sm border-x-6 border-foreground bg-foreground/20" style={{ left: x(part[0]), width: x(part[1] - part[0]) }} />}
              {song.chords.map((_, i) => <span key={i} className="pointer-events-none absolute top-1 pl-2.5 text-xs text-[#c3c7d0]" style={{ left: x(i * BAR) }}>Bar {i + 1}</span>)}
            </div>
          </div>
        </div>
        <div className="flex">
          <div className="sticky left-0 z-10 shrink-0" style={{ width: KEYS, height: HEIGHT }}>
            {Array.from({ length: TOP - LOW + 1 }, (_, i) => TOP - i).map((k) => (
              <div key={k} onPointerDown={() => preview(k)} className={`flex items-center justify-end border-b border-[#9a9ea8]/40 pr-1.5 text-[11px] ${black(k) ? 'bg-[#141519] text-[#8b909c]' : 'bg-[#d9dce2] text-[#2a2c33]'} ${pc(k) === 0 ? 'font-bold' : ''}`} style={{ height: ROW }}>{keyLabel(k)}</div>
            ))}
          </div>
          <div className="relative" style={{ width, height: HEIGHT }}>
            <svg ref={grid} width={width} height={HEIGHT} className="block touch-none" role="img" aria-label={`Piano roll with ${notes.length} notes`} data-testid="grid"
              onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onDoubleClick={twice} onContextMenu={(e) => e.preventDefault()}>
              <Grid width={width} end={end} step={s.step} chords={song.chords} tonic={song.tonic} mode={song.mode} lit={s.rules.snap} roots={s.showRoots} hits={hits} />
              {part && <><rect x={0} y={0} width={x(part[0])} height={HEIGHT} fill="#000" fillOpacity={0.35} /><rect x={x(part[1])} y={0} width={width - x(part[1])} height={HEIGHT} fill="#000" fillOpacity={0.35} /></>}
              {s.ghosts.length > 0 && (
                // a new key for each move starts the fade again
                <g key={s.ghosts.map((n) => `${n.id}:${n.key}`).join()} className="ghosts" pointerEvents="none" data-testid="ghosts" onAnimationEnd={() => set({ ghosts: [] })}>
                  {s.ghosts.map((n) => <rect key={n.id} data-ghost={n.key} x={x(n.start) + 1.5} y={yOf(n.key) + 1.5} width={Math.max(4, x(n.len) - 2.5)} height={ROW - 3} rx={3} fill={NOTES[melodyOf(n)]} fillOpacity={0.35} stroke={NOTES[melodyOf(n)]} strokeDasharray="4 3" />)}
                </g>
              )}
              {notes.map((n, i) => {
                // notes in one box look like one, so the top one says how many there are
                const same = (o: Note) => o.key === n.key && o.start === n.start
                const pile = notes.slice(i + 1).some(same) ? 1 : notes.filter(same).length
                const on = s.selected.has(n.id), w = Math.max(4, x(n.len) - 1.5)
                return (
                  <g key={n.id} data-note={n.id} data-key={n.key} data-why={n.why} data-melody={melodyOf(n)}>
                    {on && <rect x={x(n.start) + 1} y={yOf(n.key) + 1} width={w} height={ROW - 2} rx={3} fill="none" stroke="#000" strokeWidth={5} />}
                    <rect x={x(n.start) + 1} y={yOf(n.key) + 1} width={w} height={ROW - 2} rx={3} fill={NOTES[melodyOf(n)]} stroke={on ? '#fff' : '#141519'} strokeWidth={on ? 2 : 1} />
                    {pile > 1 && <text data-pile={pile} x={x(n.start) + 5} y={yOf(n.key) + 13} fontSize={11} fontWeight={700} fill="#141519" pointerEvents="none">×{pile}</text>}
                    {n.why === 'free' && <circle cx={x(n.start) + w - 5} cy={yOf(n.key) + ROW / 2} r={2.5} fill="#141519" pointerEvents="none" />}
                  </g>
                )
              })}
              {s.trace.size > 0 && s.rules.snap && (
                <g pointerEvents="none" data-testid="traces">
                  {notes.filter((n) => s.trace.has(n.id) && n.drawn !== n.key).map((n) => {
                    const at = { x: x(n.start) + 1.5, y: yOf(n.drawn) + 1.5, width: Math.max(4, x(n.len) - 3), height: ROW - 3, rx: 3, fill: 'none' }
                    // black under white dashes, to show on any row
                    // each fades on its own, so a stroke leaves a trail
                    return <g key={`${n.id}:${n.start}:${n.drawn}`} className="ghosts" data-trace={n.drawn} onAnimationEnd={() => set({ trace: new Set([...get().trace].filter((i) => i !== n.id)) })}><rect {...at} stroke="#000" strokeWidth={1.5} /><rect {...at} stroke="#fff" strokeDasharray="4 3" /></g>
                  })}
                </g>
              )}
              {box && <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="#7fb0e6" fillOpacity={0.15} stroke="#7fb0e6" />}
            </svg>
            <div ref={head} className="pointer-events-none absolute inset-y-0 left-0 w-0.5 bg-white opacity-0 shadow-[0_0_0_1px_#000]" data-testid="playhead" />
          </div>
        </div>
      </div>
    </div>
  )
}
