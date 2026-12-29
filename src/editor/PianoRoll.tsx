import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointer, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { endLive, goLive, hear, letGo, playLive, playRhythm, position, preview, wake } from '../player.ts'
import { chordHits, type Hit } from '../rules/comping.ts'
import { liveRhythm, paintRhythm, type Feel } from '../rules/generate.ts'
import { applyRules } from '../rules/rules.ts'
import { BAR, chordNotes, chordTones, inChord, keyLabel, LOW, melodyOf, nearest, noteName, pc, PPQ, scaleOver, TOP, toBlocks, type Chord, type Melody, type Mode, type Note } from '../rules/theory.ts'
import { endOf, get, hold, holding, live, loopOf, placed, release, ruleSong, set, useStore, type State } from '../store.ts'
import { chordColor, LINES, NOTES, ROWS } from './colors.ts'
import { ChordPicker } from './ChordPicker.tsx'
import { clearLoop, toggleFree } from './actions.ts'
import { Overview } from './Overview.tsx'
import { Fingers, HOLD, type Does } from './fingers.ts'
import { hands, LETTERS } from './hands.ts'
import { SMALL, useSmall } from './useMedia.ts'
import { anchored, BAR_MAX, clamp, follow, ROW_MAX, ROW_MIN, view, wheelZoom } from './view.ts'
import { carriedOn, lineFor, move, newLine, nextId, paste, resize } from './ops.ts'

/** How far into the next row, in rows, a painting mouse goes before it counts: a shaky hand stays on its row. */
const SHAKE = 0.25
/** Sizes in pixels: a row to start with, the piano keys, the chord strip and the bar numbers. */
const SIZES = { small: { row: 24, KEYS: 40, LANE: 40, RULER: 30 }, large: { row: 18, KEYS: 54, LANE: 34, RULER: 26 } }
const COUNT = TOP - LOW + 1
const black = (k: number) => [1, 3, 6, 8, 10].includes(pc(k))
/** What a press of the mouse or a finger tells the editor. */
interface Press { clientX: number; clientY: number; button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }

/** The current melody last, so it is drawn on top and picked first. */
const stacked = (s: State = get()) => [...placed(s)].sort((a, b) => +(melodyOf(a) === s.melody) - +(melodyOf(b) === s.melody))
/** What a new note needs to belong to the current melody. */
const mine = () => (get().melody === 1 ? {} : { melody: get().melody })

/** Each bar's rows: the bar's own color for its chord (lighter for the root, if that is switched on), dark gray for the rest of the key, black outside it. */
const Grid = memo(function Grid({ width, row: ROW, end, step, chords, tonic, mode, lit, roots, hits }: { width: number; row: number; end: number; step: number; chords: (Chord | null)[]; tonic: number; mode: Mode; lit: boolean; roots: boolean; hits: Hit[] }) {
  const x = (t: number) => (t / end) * width, yOf = (k: number) => (TOP - k) * ROW, HEIGHT = COUNT * ROW, letters = Math.min(16, ROW * 0.72)
  const rows = [], blocks: ReactNode[] = [], lines = [], names: ReactNode[] = [], scales = chords.map((c) => scaleOver(tonic, mode, c))
  for (let k = TOP; k >= LOW; k--) {
    chords.forEach((c, i) => {
      const tone = lit && c && inChord(c, k)
      const struck = hits.filter((h) => h.key === k && Math.floor(h.start / BAR) === i), named = (i + 0.5) * BAR - PPQ / 4
      const fill = tone ? chordColor(i)[roots && pc(k) === c.root ? 'root' : 'chord'] : scales[i].includes(pc(k)) ? ROWS.key : ROWS.outside
      // just left of the middle, between two grid lines, so a note starting on beat 3 doesn't cut the letter in half
      if (tone || struck.length) names.push(<text key={`${k}-${i}`} data-name={`${k}-${i}`} x={x(named)} y={yOf(k) + ROW / 2 + letters * 0.35} textAnchor="middle" fontSize={letters} fontWeight={600} fill="#fff" fillOpacity={0.25} stroke={struck.some((h) => h.start < named && h.start + h.len > named) ? chordColor(i).played : fill} strokeWidth={5} paintOrder="stroke" pointerEvents="none">{noteName(k)}</text>)
      for (const h of struck) blocks.push(<rect key={`p${k}-${h.start}`} data-played={`${k}-${i}`} x={x(h.start) + 1.5} y={yOf(k) + 1} width={x(h.len) - 3} height={ROW - 2} rx={3} fill={chordColor(i).played} />)
      rows.push(<rect key={`${k}-${i}`} data-row={`${k}-${i}`} x={x(i * BAR)} y={yOf(k)} width={x(BAR)} height={ROW} fill={fill} />)
    })
    rows.push(<line key={`l${k}`} x1={0} x2={width} y1={yOf(k) + ROW} y2={yOf(k) + ROW} stroke={pc(k) === 0 ? LINES.octave : LINES.row} strokeWidth={1} />)
  }
  for (let t = 0; t <= end; t += step)
    lines.push(<line key={t} x1={x(t)} x2={x(t)} y1={0} y2={HEIGHT} stroke={t % PPQ === 0 ? LINES.beat : LINES.step} />)
  return <g>{rows}{blocks}{lines}{names}</g>
})

/** A note played with the Live tool. It is only on the screen, for a moment. */
interface Played { id: number; start: number; len: number; key: number; drawn: number; melody: Melody; held: string | null }
/** One stroke of the Paint tool: where its notes can start, the ones it has laid down, and where the mouse was (`y` in rows from the top). */
interface Stroke { places: { start: number; len: number }[]; ids: Set<number>; tick: number; y: number }
const pressAt = (p: { x: number; y: number }): Press => ({ clientX: p.x, clientY: p.y, button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false })

type Gesture =
  | { kind: 'live'; start: number; y: number; row: number; key: number; rhythm: boolean }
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
  const small = useSmall(), { row: usual, KEYS, LANE, RULER } = SIZES[small ? 'small' : 'large']
  // the zoom: a bar's width and a row's height, null until they are changed. `at` runs ahead of the screen, because
  // several gestures can come between two drawings of it.
  const [zoom, setZoom] = useState<{ bar: number | null; row: number | null }>({ bar: null, row: null })
  const at = useRef({ bar: 0, row: 0, left: 0, top: 0, moved: false })
  const ROW = Math.round(zoom.row ?? usual), HEIGHT = COUNT * ROW, yOf = (k: number) => (TOP - k) * ROW
  const [landed, setLanded] = useState<string | null>(null), touching = useRef(false), byHand = useRef(false)
  const [lives, setLives] = useState<Played[]>([]), [bar0, setBar0] = useState<number | null>(null), liveId = useRef(0)
  // for keys, which have no place on the piano roll: the keys held, and the bar they play in while the song is stopped
  const down0 = useRef(new Map<string, { row: number; key: number }>()), trail = useRef(0), steady = useRef(false), [home, setHome] = useState(0)
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const pressed = useRef<(number | null)[]>([]) // the notes under the last two presses, for the double click
  const { song } = s, end = endOf(song), notes = stacked(s), loop = loopOf(s)
  const { chords, voicing, rhythm, bass } = song
  const hits = useMemo(() => (s.showPlayed ? chordHits(toBlocks(chords), { voicing, rhythm, bass }) : []), [s.showPlayed, chords, voicing, rhythm, bass])
  // wide enough for the names of a chord's notes beside it
  const narrowest = song.chords.some((c) => c && chordNotes(c).length > 3) ? 172 : 130
  const least = (room - KEYS) / song.bars, bar = zoom.bar === null ? Math.max(narrowest, least) : clamp(zoom.bar, least, Math.max(least, BAR_MAX)), width = song.bars * bar
  const x = (t: number) => (t / end) * width

  /** Zooms time and rows, and keeps what was under `from` under `to` (places in the window). */
  const change = (from: { x: number; y: number }, to: { x: number; y: number }, time: number, rows: number) => {
    const el = scroller.current!, box = el.getBoundingClientRect(), v = at.current
    const across = el.clientWidth - KEYS, down = el.clientHeight - LANE - RULER, fits = across / song.bars
    const nextBar = clamp(v.bar * time, fits, Math.max(fits, BAR_MAX)), nextRow = clamp(v.row * rows, ROW_MIN, ROW_MAX)
    if (!v.moved) { v.left = el.scrollLeft; v.top = el.scrollTop }
    v.left = anchored(v.left, v.bar * song.bars, nextBar * song.bars, across, from.x - box.left - KEYS, to.x - box.left - KEYS)
    v.top = anchored(v.top, Math.round(v.row) * COUNT, Math.round(nextRow) * COUNT, down, from.y - box.top - LANE - RULER, to.y - box.top - LANE - RULER)
    v.bar = nextBar
    v.row = nextRow
    byHand.current = true
    // the place is set at once, or with a zoom that is still to be drawn
    if (time === 1 && rows === 1 && !v.moved) { el.scrollLeft = v.left; el.scrollTop = v.top }
    else {
      v.moved = true
      setZoom((z) => ({ bar: time === 1 ? z.bar : nextBar, row: rows === 1 ? z.row : nextRow }))
    }
  }
  /** Shows the bars from `start`, `length` of them across the view: the overview strip's window. */
  const showBars = (start: number, length: number, zooms: boolean) => {
    const el = scroller.current!, v = at.current, across = el.clientWidth - KEYS, fits = across / song.bars
    byHand.current = true
    if (!zooms && !v.moved) { el.scrollLeft = start * v.bar; return }
    if (zooms) v.bar = clamp(across / length, fits, Math.max(fits, BAR_MAX))
    if (!v.moved) v.top = el.scrollTop
    v.left = start * v.bar
    v.moved = true
    const next = v.bar
    setZoom((z) => ({ ...z, bar: next }))
  }
  useLayoutEffect(() => {
    const el = scroller.current!, v = at.current
    v.bar = bar
    v.row = zoom.row ?? usual
    if (v.moved) { el.scrollLeft = v.left; el.scrollTop = v.top; v.moved = false }
  }, [bar, zoom, usual])
  // the wheel as in LYNX: up and down, Shift sideways, Ctrl (or Cmd, or a trackpad's pinch) zooms time, with Alt the rows
  const latest = useRef(change)
  useEffect(() => { latest.current = change })
  useEffect(() => {
    const el = scroller.current!
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const p = { x: e.clientX, y: e.clientY }, by = wheelZoom(e.deltaY || e.deltaX)
      latest.current(p, p, e.altKey ? 1 : by, e.altKey ? by : 1)
    }
    const middle = () => { const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 } }
    el.addEventListener('wheel', wheel, { passive: false })
    view.zoom = (by) => latest.current(middle(), middle(), by, 1)
    view.bars = (n) => {
      // from the start of the bar at the left edge
      const v = at.current, b = el.getBoundingClientRect(), edge = b.left + SIZES[window.matchMedia(SMALL).matches ? 'small' : 'large'].KEYS
      const across = b.left + el.clientWidth - edge, count = get().song.bars, left = v.moved ? v.left : el.scrollLeft, first = Math.floor(left / v.bar + 0.01) * v.bar - left
      latest.current({ x: n === 'all' ? edge : edge + first, y: b.top }, { x: edge, y: b.top }, across / (n === 'all' ? count : Math.min(n, count)) / v.bar, 1)
    }
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  useLayoutEffect(() => {
    const el = scroller.current!
    const watch = new ResizeObserver(() => setRoom(el.clientWidth))
    watch.observe(el)
    // open on the melody, and on the chords as played under it when there is room for both
    const st = get(), seenHeight = el.clientHeight - LANE - RULER, keys = placed().map((n) => n.key)
    const both = [...keys, ...(st.showPlayed ? chordHits(toBlocks(st.song.chords), st.song).map((h) => h.key) : [])]
    const tall = (k: number[]) => (Math.max(...k) - Math.min(...k) + 1) * ROW
    const seen = both.length && tall(both) <= seenHeight ? both : keys.length ? keys : [69]
    el.scrollTop = (yOf(Math.max(...seen)) + yOf(Math.min(...seen)) + ROW - seenHeight) / 2
    return () => watch.disconnect()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only when the page opens
  }, [])
  // a melody moved as a whole stays in view
  useEffect(() => {
    if (!s.reveal) return
    const el = scroller.current!, high0 = el.clientHeight - LANE - RULER
    let top = yOf(s.reveal[1]), bottom = yOf(s.reveal[0]) + ROW
    // its ghosts too, when there is room for both
    const was = get().ghosts.map((n) => yOf(n.key)), high = Math.min(top, ...was), low = Math.max(bottom, ...was.map((y) => y + ROW))
    if (low - high <= high0 - 2 * ROW) { top = high; bottom = low }
    if (bottom - top > high0) el.scrollTop = (top + bottom - high0) / 2
    else if (top < el.scrollTop) el.scrollTop = top - ROW
    else if (bottom > el.scrollTop + high0) el.scrollTop = bottom - high0 + ROW
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only when a melody has been moved
  }, [s.reveal])
  useEffect(() => { byHand.current = false }, [s.playing])
  useEffect(() => {
    if (!s.playing) return
    let frame = 0, seen = scroller.current?.scrollLeft ?? 0
    const draw = () => {
      const p = position(), el = scroller.current
      // the view follows the playhead, until it is moved by hand
      if (el && Math.abs(el.scrollLeft - seen) > 1) byHand.current = true
      if (p !== null && el && !gesture.current && !byHand.current) {
        const left = follow(el.scrollLeft, el.clientWidth - KEYS, (p / end) * width, width)
        if (Math.abs(left - el.scrollLeft) > 1) el.scrollLeft = left
      }
      seen = el?.scrollLeft ?? 0
      setBar0(p === null ? null : Math.min(get().song.bars - 1, Math.floor(p / BAR)))
      if (head.current) {
        head.current.style.opacity = p === null ? '0' : '1'
        if (p !== null) head.current.style.transform = `translateX(${(p / end) * width}px)`
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    const line = head.current
    return () => { cancelAnimationFrame(frame); setBar0(null); if (line) line.style.opacity = '0' }
  }, [s.playing, end, width, KEYS])

  /** Plays a note being drawn or moved, and shows its name while a finger covers it. */
  const sound = (key: number, melody?: Melody) => {
    hear(key, melody)
    if (touching.current) setLanded(keyLabel(key))
  }
  /** The note a row gives when played live: the nearest of the chord of the bar it is in, if Snap is on. */
  const landing = (row: number, tick: number) => {
    const { rules, song: { chords: all } } = get(), chord = all[Math.floor(tick / BAR)]
    const key = rules.snap && chord ? nearest(row, chordTones(chord)) : row
    return key > TOP ? key - 12 : key < LOW ? key + 12 : key
  }
  /** Plays along with the pointer: a new note in each new box it gets to, or, with a paint rhythm, notes in that rhythm
   *  at the height where the pointer is. */
  const playAt = (tick: number, y: number) => {
    const g = gesture.current?.kind === 'live' ? gesture.current : null, { step, paint, song: { bars } } = get()
    // a small shake over a row's edge stays in the row
    const row = g && y > g.y - SHAKE && y < g.y + 1 + SHAKE ? g.row : clamp(TOP - Math.floor(y), LOW, TOP)
    const start = Math.floor(tick / step) * step, key = landing(row, tick)
    if (g && g.start === start && g.key === key) { gesture.current = { ...g, row, y: TOP - row }; return }
    const rhythm = g ? g.rhythm : paint !== 'last', bar = Math.floor(start / BAR)
    gesture.current = { kind: 'live', start, y: TOP - row, row, key, rhythm }
    setHome(bar)
    goLive(bar)
    if (!rhythm) {
      playLive(key)
      return show(step)
    }
    if (g) return
    playRhythm(liveRhythm(paint as Feel, bars, get().liveSpeed, get().liveLength), bars * BAR, (len) => {
      show(len)
      return (gesture.current as Gesture & { kind: 'live' }).key
    })
  }
  /** Shows the note that is played live now. */
  const show = (len: number) => {
    const g = gesture.current
    if (g?.kind !== 'live') return
    if (touching.current) setLanded(keyLabel(g.key))
    showNote('hand', g.start, len, g.key, g.row)
  }
  const showNote = (by: string, start: number, len: number, key: number, row: number) => {
    const { melody } = get(), id = ++liveId.current
    setLives((l) => [...l.slice(-60).filter((n) => n.key !== key || n.start !== start).map((n) => (n.held === by ? { ...n, held: null } : n)), { id, start, len: Math.min(len, end - start), key, drawn: row, melody, held: by }])
  }

  const stopLive = () => {
    gesture.current = null
    endLive()
    down0.current.clear()
    setLives((l) => l.map((n) => (n.held ? { ...n, held: null } : n)))
  }

  /** Where a key plays, `wait` seconds from now: at the playhead, or in the bar chosen while the song is stopped, a step further each time. */
  const keyTick = (wait = 0) => position(wait + 0.005) ?? Math.min(home, song.bars - 1) * BAR + ((trail.current++ * get().step) % BAR)
  const strikeKey = (id: string, len: number, tick: number) => {
    const k = down0.current.get(id)!, { step } = get()
    k.key = landing(k.row, tick)
    showNote(steady.current ? 'hand' : id, Math.floor(tick / step) * step, len, k.key, k.row)
    // up or down to it, if it is out of sight
    const el = scroller.current!, top = yOf(k.key), high = el.clientHeight - LANE - RULER
    if (top < el.scrollTop) el.scrollTop = Math.max(0, top - 2 * ROW)
    else if (top + ROW > el.scrollTop + high) el.scrollTop = top + 3 * ROW - high
    return k.key
  }
  const keyDown = (id: string, played: number) => {
    if (gesture.current || down0.current.has(id)) return
    let row = played
    while (row > TOP) row -= 12
    while (row < LOW) row += 12
    const { playing, paint, step } = get(), first = !down0.current.size
    down0.current.set(id, { row, key: row })
    if (first) {
      if (!playing) goLive(Math.min(home, song.bars - 1))
      steady.current = paint !== 'last'
      // a rhythm goes on while any key is held, on the one pressed last
      if (steady.current) return playRhythm(liveRhythm(paint as Feel, song.bars, get().liveSpeed, get().liveLength), song.bars * BAR, (len, wait) => strikeKey([...down0.current.keys()].at(-1)!, len, keyTick(wait)))
    }
    if (!steady.current) playLive(strikeKey(id, step, keyTick()), id)
  }
  const keyUp = (id: string) => {
    if (!down0.current.delete(id)) return
    if (!down0.current.size) return stopLive()
    if (steady.current) return
    letGo(id)
    setLives((l) => l.map((n) => (n.held === id ? { ...n, held: null } : n)))
  }
  const hand = useRef<typeof hands>({ down: keyDown, up: keyUp, allUp: () => {}, turn: () => {} })
  useEffect(() => {
    hand.current = {
      down: keyDown, up: keyUp,
      allUp: () => { if (down0.current.size) { down0.current.clear(); stopLive() } },
      turn: (by) => { if (!get().playing) setHome((Math.min(home, song.bars - 1) + by + song.bars) % song.bars) },
    }
  })
  useEffect(() => {
    Object.assign(hands, { down: (id: string, key: number) => hand.current.down(id, key), up: (id: string) => hand.current.up(id), allUp: () => hand.current.allUp(), turn: (by: 1 | -1) => hand.current.turn(by) })
    const held = down0.current
    return () => { held.clear(); endLive() }
  }, [])
  // keys held over a change of chord go along with it
  useEffect(() => {
    if (bar0 === null || steady.current) return
    for (const [id, k] of down0.current) if (landing(k.row, bar0 * BAR) !== k.key) playLive(strikeKey(id, get().step, bar0 * BAR), id)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only when another bar sounds
  }, [bar0])
  useEffect(() => {
    const cancel = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !gesture.current) return
      if (gesture.current.kind === 'live') return stopLive()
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
    live([...rest, note], { trace })
    const n = placed().find((o) => o.id === note.id)
    if (!n) return
    if (n.key !== n.drawn) set({ trace: new Set([...trace, n.id]) })
    if (n.key !== sounded) sound(n.key)
  }
  /** Where a stroke of the Paint tool puts its notes: a new rhythm each time, or one length after another. */
  const places = () => {
    const { paint, lastLen, song } = get()
    if (paint !== 'last') return paintRhythm(paint, song.bars)
    return Array.from({ length: Math.ceil(end / lastLen) }, (_, i) => ({ start: i * lastLen, len: Math.min(lastLen, end - i * lastLen) }))
  }

  function down(e: Press, touch = false) {
    if (gesture.current || holding()) return
    const at = spot(e), hit = noteAt(at.px, at.py), st = get(), cmd = e.metaKey || e.ctrlKey
    pressed.current = [pressed.current.at(-1) ?? null, hit?.n.id ?? null]
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (st.tool === 'live') { if (e.button === 0) playAt(at.tick, at.py / ROW); return }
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
      // without a Ctrl key, a tap with the Select tool adds the note
      const chosen = touch && st.tool === 'select' ? new Set([...st.selected, hit.n.id]) : st.selected
      const ids = chosen.has(hit.n.id) ? new Set(chosen) : new Set([hit.n.id])
      const pick = { selected: chosen.has(hit.n.id) ? chosen : new Set<number>(), lastLen: hit.n.len }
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
      sound(hit.n.key, melodyOf(hit.n))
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
    live(next, { selected: new Set() })
    const { key, drawn: row } = placed().find((n) => n.id === id)!
    if (key !== row) set({ trace: new Set([id]) })
    sound(key)
    gesture.current = { kind: 'move', notes: next, ids: new Set([id]), shown: new Map([[id, at.row]]), tick: start, row: at.row, heard: key, armed: true }
  }

  /** A double click on a note frees it from the rules, or snaps it again. */
  function twice() {
    const [a, b] = pressed.current
    if (a !== null && a === b && (get().tool === 'draw' || get().tool === 'select')) toggleFree(new Set([a]))
  }

  function drag(e: Press, over?: SVGSVGElement) {
    const g = gesture.current, at = spot(e), st = get()
    if (!g) {
      if (!over) return
      const hit = noteAt(at.px, at.py), cmd = e.metaKey || e.ctrlKey
      over.style.cursor = st.tool === 'live' ? 'pointer' : cmd ? 'crosshair' : st.tool === 'paint' && !e.shiftKey ? 'default' : hit ? (st.tool === 'erase' ? 'not-allowed' : hit.edge ? 'ew-resize' : 'grab') : st.tool === 'select' ? 'crosshair' : 'default'
      return
    }
    if (g.kind === 'live') playAt(at.tick, at.py / ROW)
    else if (g.kind === 'erase') {
      const hit = noteAt(at.px, at.py)
      if (hit) erase(hit.n.id)
    } else if (g.kind === 'paint') paintAt(g, at.tick, at.py / ROW)
    else if (g.kind === 'resize') {
      const to = (at.px / width) * end, step = e.altKey ? 1 : st.step
      const by = Math.round(to / step) * step - (g.grabbed.start + g.grabbed.len)
      const next = resize(g.notes, g.ids, by, e.altKey ? PPQ / 16 : st.step, end)
      live(next, { lastLen: next.find((n) => n.id === g.grabbed.id)!.len })
    } else if (g.kind === 'move') {
      const raw = (at.px / width) * end - g.tick, step = e.altKey ? 1 : st.step
      const ticks = g.heard !== null && Math.abs(raw) < st.step / 2 ? 0 : Math.round(raw / step) * step
      // Shift pressed during the drag frees the notes (held from the start, it dragged a copy)
      if (!e.shiftKey) g.armed = true
      const moved = move(g.notes, g.shown, g.ids, ticks, at.row - g.row, end)
      const next = e.shiftKey && g.armed ? moved.map((n) => (g.ids.has(n.id) && !n.free ? { ...n, key: at.row === g.row ? g.shown.get(n.id)! : n.key, free: true } : n)) : moved
      // an outline under the mouse for each note that has just been moved and snaps somewhere else
      const spots = new Map(st.song.notes.map((n) => [n.id, `${n.start}:${n.key}`]))
      live(next, { trace: st.trace })
      const fresh = placed().filter((n) => g.ids.has(n.id) && n.key !== n.drawn && spots.get(n.id) !== `${n.start}:${n.drawn}`)
      if (fresh.length) set({ trace: new Set([...st.trace, ...fresh.map((n) => n.id)]) })
      const now = placed().find((n) => g.ids.has(n.id))
      if (now && now.key !== g.heard) { g.heard = now.key; sound(now.key, melodyOf(now)) }
    } else {
      if (!g.moved && Math.hypot(at.px - g.x, at.py - g.y) < 4) return
      g.moved = true
      const b = { x: Math.min(g.x, at.px), y: Math.min(g.y, at.py), w: Math.abs(at.px - g.x), h: Math.abs(at.py - g.y) }
      setBox(b)
      const inBox = placed().filter((n) => x(n.start) < b.x + b.w && x(n.start + n.len) > b.x && yOf(n.key) < b.y + b.h && yOf(n.key) + ROW > b.y).map((n) => n.id)
      set({ selected: new Set([...g.base, ...inBox]) })
    }
  }
  function up(keep = true) {
    const g = gesture.current
    if (g?.kind === 'live') return stopLive()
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
    release(keep)
  }

  // fingers: one uses the tool, two move and pinch the view, a long press on a note selects it
  const does: Does = {
    press: (p) => { touching.current = true; down(pressAt(p), true) },
    move: (p) => drag(pressAt(p)),
    lift: () => { up(); endTouch() },
    undo: () => { if (gesture.current?.kind === 'live') stopLive(); gesture.current = null; setBox(null); release(false); endTouch() },
    atOnce: () => get().tool === 'live',
    hold(p) {
      const spotted = spot(pressAt(p)), hit = noteAt(spotted.px, spotted.py)
      if (!hit) return false
      set({ selected: new Set([...get().selected, hit.n.id]), message: '' })
      navigator.vibrate?.(15)
      return true
    },
    view: (from, to, by, axis) => change(from, to, axis === 'time' ? by : 1, axis === 'rows' ? by : 1),
  }
  const endTouch = () => { touching.current = false; setLanded(null) }
  const newest = useRef(does), waiting = useRef(0), fingers = useRef<Fingers | null>(null)
  useEffect(() => { newest.current = does })
  useEffect(() => {
    fingers.current = new Fingers({
      press: (p) => newest.current.press(p), move: (p) => newest.current.move(p), lift: (p) => newest.current.lift(p), undo: () => newest.current.undo(),
      hold: (p) => newest.current.hold(p), atOnce: () => newest.current.atOnce(), view: (a, b, by, axis) => newest.current.view(a, b, by, axis),
    })
    return () => clearTimeout(waiting.current)
  }, [])
  const pointer = {
    onPointerDown(e: RPointer<SVGSVGElement>) {
      e.currentTarget.setPointerCapture(e.pointerId)
      if (e.pointerType !== 'touch') return down(e)
      fingers.current?.start(e.pointerId, { x: e.clientX, y: e.clientY }, e.timeStamp)
      clearTimeout(waiting.current)
      if (fingers.current?.waiting) waiting.current = window.setTimeout(() => fingers.current?.tick(performance.now() + 5), HOLD)
    },
    onPointerMove(e: RPointer<SVGSVGElement>) {
      if (e.pointerType === 'touch') fingers.current?.move(e.pointerId, { x: e.clientX, y: e.clientY }, e.timeStamp)
      else drag(e, e.currentTarget)
    },
    onPointerUp(e: RPointer<SVGSVGElement>) {
      if (e.pointerType !== 'touch') return up()
      wake() // an iPhone lets sound start when a finger lifts, not when it lands
      fingers.current?.end(e.pointerId, { x: e.clientX, y: e.clientY })
    },
    onPointerCancel(e: RPointer<SVGSVGElement>) {
      if (e.pointerType === 'touch') fingers.current?.end(e.pointerId, { x: e.clientX, y: e.clientY }, true)
      else up(false)
    },
  }

  const part = s.loop && loop
  const shownBar = bar0 ?? (s.tool === 'live' ? Math.min(home, song.bars - 1) : null), pressedKeys = new Set(lives.filter((n) => n.held).map((n) => n.key))

  // the bar numbers: drag across them for a new loop, drag either end to change it, click a bar to loop it. Dragging
  // the loop by its middle moves it, and a click on it takes it away. Nothing changes until the mouse moves or lets go.
  const sweep = useRef<{ x: number; anchor: number; edge: boolean; whole: [number, number] | null; moved: boolean; was: State['loop'] } | null>(null)
  const along = (e: RPointer<HTMLDivElement>) => e.clientX - e.currentTarget.getBoundingClientRect().left
  const beatAt = (px: number) => Math.max(0, Math.min(end, Math.round(((px / width) * end) / PPQ) * PPQ))
  /** The loop's end under the mouse: 0 for the left one, 1 for the right one. */
  const edgeAt = (px: number) => {
    if (!part) return null
    const [l, r] = part.map((t) => Math.abs(px - x(t)))
    return Math.min(l, r) > 9 ? null : l < r ? 0 : 1
  }
  const onLoop = (px: number) => { const t = (px / width) * end; return part && t >= part[0] && t < part[1] ? part : null }
  const ruler = {
    onPointerDown(e: RPointer<HTMLDivElement>) {
      if (e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      const px = along(e), edge = edgeAt(px)
      sweep.current = { x: px, anchor: edge === null ? beatAt(px) : part![1 - edge], edge: edge !== null, whole: edge === null ? onLoop(px) : null, moved: false, was: get().loop }
    },
    onPointerMove(e: RPointer<HTMLDivElement>) {
      const w = sweep.current, px = along(e)
      if (!w) {
        e.currentTarget.style.cursor = edgeAt(px) !== null ? 'ew-resize' : onLoop(px) ? 'grab' : 'pointer'
        return
      }
      if (!w.moved && Math.abs(px - w.x) < 4) return
      w.moved = true
      e.currentTarget.style.cursor = w.whole ? 'grabbing' : 'ew-resize'
      if (w.whole) {
        // held by its middle it moves as it is: whole bars go from bar to bar, anything else by beats
        const [from, to] = w.whole, unit = from % BAR === 0 && to % BAR === 0 ? BAR : PPQ
        const at = clamp(from + Math.round((((px - w.x) / width) * end) / unit) * unit, 0, end - (to - from))
        set({ loop: [at, at + to - from], message: '' })
        return
      }
      let to = beatAt(px)
      // never shorter than a beat
      if (to === w.anchor) to += (px < x(w.anchor) && to > 0) || to === end ? -PPQ : PPQ
      set({ loop: [Math.min(w.anchor, to), Math.max(w.anchor, to)], message: '' })
    },
    onPointerUp() {
      const w = sweep.current
      sweep.current = null
      if (!w || w.moved) return
      const tick = (w.x / width) * end, bar = clamp(Math.floor(tick / BAR), 0, song.bars - 1) * BAR
      if (w.edge || w.whole) clearLoop()
      else set({ loop: [bar, bar + BAR], message: '' })
    },
    onPointerCancel() {
      if (sweep.current) set({ loop: sweep.current.was })
      sweep.current = null
    },
  }

  return (
    <div className="relative flex h-full flex-col gap-1">
    {landed && <p className="pointer-events-none absolute top-20 left-1/2 z-30 -translate-x-1/2 rounded-full bg-foreground px-4 py-1 text-lg font-bold text-background shadow-lg" data-testid="landed">{landed}</p>}
    <div ref={scroller} className="relative min-h-0 flex-1 overflow-auto overscroll-contain rounded-lg border border-white/10 bg-[#1d282f] select-none" data-testid="scroller">
      <div className="relative" style={{ width: KEYS + width }}>
        <div className="sticky top-0 z-20 flex bg-[#1d282f]">
          <div className="sticky left-0 z-10 flex items-start bg-[#26333b] px-1.5 pt-2.5 text-[11px] text-muted-foreground" style={{ width: KEYS, height: LANE + RULER }}>{!small && 'Chords'}</div>
          <div style={{ width }}>
            <div className="relative" style={{ height: LANE }}>
              {song.chords.map((c, i) => <ChordPicker key={i} bar={i} chord={c} left={x(i * BAR)} width={x(BAR)} sounding={shownBar === null ? null : shownBar === i} />)}
            </div>
            <div {...ruler} className="relative cursor-pointer touch-none border-b border-[#0e1519] bg-[#1d282f]" style={{ height: RULER }} data-testid="ruler" title={part ? 'Drag the loop to move it, or its ends to change it. Click it to remove it (Esc)' : 'Drag to loop a stretch, or click a bar'}>
              {part && <div data-testid="stretch" className="absolute inset-y-0 rounded-sm border-x-6 border-foreground bg-foreground/20" style={{ left: x(part[0]), width: x(part[1] - part[0]) }}>
                {x(part[1] - part[0]) > 40 && (
                  <button type="button" aria-label="Remove loop" onPointerDown={(e) => e.stopPropagation()} onClick={clearLoop}
                    className="absolute inset-y-0 right-0 z-10 grid w-7 cursor-pointer place-items-center text-foreground hover:bg-foreground/25 [&_svg]:size-3.5"><X strokeWidth={3} /></button>
                )}
              </div>}
              {song.chords.map((_, i) => <span key={i} className="pointer-events-none absolute top-1 pl-2.5 text-xs text-[#c3c7d0]" style={{ left: x(i * BAR) }}>Bar {i + 1}</span>)}
            </div>
          </div>
        </div>
        <div className="flex">
          <div className="sticky left-0 z-10 shrink-0" style={{ width: KEYS, height: HEIGHT }}>
            {Array.from({ length: TOP - LOW + 1 }, (_, i) => TOP - i).map((k) => (
              <div key={k} onPointerDown={() => preview(k)} className={`flex items-center justify-end border-b border-[#9a9ea8]/40 pr-1.5 text-[11px] ${pressedKeys.has(k) ? 'bg-[#ffb3b0] text-[#141519]' : black(k) ? 'bg-[#141519] text-[#8b909c]' : 'bg-[#d9dce2] text-[#2a2c33]'} ${pc(k) === 0 ? 'font-bold' : ''}`} style={{ height: ROW, fontSize: Math.min(11, ROW - 2) }}>
                {s.tool === 'live' && !small && ROW >= 13 && LETTERS.has(k - s.keysFrom) && <span data-letter={k} className="mr-auto ml-1 font-bold opacity-60">{LETTERS.get(k - s.keysFrom)}</span>}
                {(ROW >= 13 || pc(k) === 0) && keyLabel(k)}
              </div>
            ))}
          </div>
          <div className="relative" style={{ width, height: HEIGHT }}>
            <svg ref={grid} width={width} height={HEIGHT} className="block touch-none" role="img" aria-label={`Piano roll with ${notes.length} notes`} data-testid="grid"
              {...pointer} onDoubleClick={twice} onContextMenu={(e) => e.preventDefault()}>
              <Grid width={width} row={ROW} end={end} step={s.step} chords={song.chords} tonic={song.tonic} mode={song.mode} lit={s.rules.snap} roots={s.showRoots} hits={hits} />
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
                    {pile > 1 && <text data-pile={pile} x={x(n.start) + 5} y={yOf(n.key) + ROW / 2 + 4} fontSize={Math.min(11, ROW - 3)} fontWeight={700} fill="#141519" pointerEvents="none">×{pile}</text>}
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
              {lives.length > 0 && (
                <g pointerEvents="none" data-testid="live">
                  {lives.map((n) => (
                    <g key={n.id} data-live={n.key} className={n.held ? undefined : 'live'} onAnimationEnd={() => setLives((l) => l.filter((o) => o.id !== n.id))}>
                      {n.drawn !== n.key && <rect x={x(n.start) + 1.5} y={yOf(n.drawn) + 1.5} width={Math.max(4, x(n.len) - 3)} height={ROW - 3} rx={3} fill="none" stroke="#fff" strokeOpacity={0.6} strokeDasharray="4 3" />}
                      <rect x={x(n.start) + 1} y={yOf(n.key) + 1} width={Math.max(4, x(n.len) - 1.5)} height={ROW - 2} rx={3} fill={NOTES[n.melody]} stroke="#fff" strokeWidth={2} />
                    </g>
                  ))}
                </g>
              )}
              {box && <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="#7fb0e6" fillOpacity={0.15} stroke="#7fb0e6" />}
            </svg>
            <div ref={head} className="pointer-events-none absolute inset-y-0 left-0 w-0.5 bg-white opacity-0 shadow-[0_0_0_1px_#000]" data-testid="playhead" />
          </div>
        </div>
      </div>
    </div>
    {/* last here though first on the screen: it needs the piano roll to be there */}
    <Overview notes={notes} bars={song.bars} end={end} scroller={scroller} keys={KEYS} width={width} room={room} small={small} onShow={showBars} onAll={() => view.bars('all')} />
    </div>
  )
}
