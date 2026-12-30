// The app's state. `song` and the snap switch can be undone; everything else is a setting. Both are kept in this browser.
import { useSyncExternalStore } from 'react'
import { applyRules, DEFAULT_RULES, type Placed, type Rules, type Song } from './rules/rules.ts'
import { SMALL } from './editor/useMedia.ts'
import type { ChordStyle } from './rules/comping.ts'
import type { ChordSound, Instrument } from './instruments.ts'
import type { Feel } from './rules/generate.ts'
import { BAR, buildChords, PPQ, PROGRESSIONS, toBlocks, type Chord, type Melody, type Mode, type Note } from './rules/theory.ts'

export interface SongState extends ChordStyle { tonic: number; mode: Mode; progression: string; bars: 4 | 8; chords: (Chord | null)[]; notes: Note[]; sevenths?: boolean }
export type Tool = 'draw' | 'paint' | 'erase' | 'select' | 'live'
export type Tab = 'settings' | 'chords'
export type Track = Melody | 'chords'
export interface State {
  song: SongState
  rules: Rules
  bpm: number
  step: number
  feel: Feel
  /** the rhythm the Paint tool lays down, or notes as long as the last one */
  paint: Feel | 'last'
  /** a paint stroke has one note at a time */
  single: boolean
  /** the melody new notes go to */
  melody: Melody
  /** give each chord's root its own shade in the piano roll */
  showRoots: boolean
  /** mark the notes each chord is played with in the piano roll */
  showPlayed: boolean
  /** play a note as it is drawn or moved */
  hearEdits: boolean
  /** the sidebar's open tab */
  tab: Tab
  /** which parts sound; all of them each time the page opens */
  on: Record<Track, boolean>
  /** the knobs, 0 to 1 */
  volume: Record<Track, number>
  sounds: Record<Melody, Instrument>
  chordSound: ChordSound
  /** the sidebar's width in pixels */
  side: number
  /** how many times as fast a rhythm goes when played live, and how much of its place each note sounds for */
  liveSpeed: number
  liveLength: number
  /** the C that the computer's Z key plays */
  keysFrom: number
  /** a MIDI keyboard plays along */
  midiKeys: boolean
  /** notes go to another program over this MIDI port instead of sounding here */
  midiOut: boolean
  midiPort: string
  /** the MIDI ports there are now */
  ports: { id: string; name: string }[]
  /** the sidebar is put away */
  sideHidden: boolean
  /** the stretch marked on the bar numbers, in ticks; null loops the whole song */
  loop: [number, number] | null
  tool: Tool
  lastLen: number
  selected: ReadonlySet<number>
  playing: boolean
  /** notes just snapped: an outline where each was drawn, which fades out */
  trace: ReadonlySet<number>
  message: string
  /** the lowest and highest pitch the piano roll should bring into view */
  reveal: [number, number] | null
  /** where the notes just moved by a key or button were; they fade out */
  ghosts: Placed[]
}

const firstSong: SongState = {
  tonic: 9, mode: 'minor', progression: 'm1', bars: 4,
  chords: buildChords(PROGRESSIONS.minor[0], 9, 4),
  notes: ([[0, 1, 64], [1, 0.5, 69], [1.5, 0.5, 71], [2, 2, 72], [4, 1, 72], [5, 0.5, 69], [5.5, 0.5, 67], [6, 2, 65],
    [8, 1, 64], [9, 0.5, 67], [9.5, 0.5, 69], [10, 2, 67], [12, 1, 71], [13, 0.5, 67], [13.5, 0.5, 69], [14, 2, 71]] as const)
    .map(([s, l, key], id) => ({ id, start: s * PPQ, len: l * PPQ, key })),
}
/** Where the knobs start. The limiter keeps all of them at full from distorting. */
export const VOLUME: Record<Track, number> = { 1: 0.8, 2: 0.8, chords: 0.6 }
export const SIDE = 330, SIDE_MIN = 320
const NONE: ReadonlySet<number> = new Set()
const KEY = 'melody-lab-1'
const saved = (): Partial<State> => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return Array.isArray(s.song?.notes) && Array.isArray(s.song?.chords) ? s : {}
  } catch { return {} }
}
/** On a phone the brush comes first, one note at a time. */
const phone = window.matchMedia(SMALL).matches
let state: State = {
  song: firstSong, rules: DEFAULT_RULES, bpm: 96, step: PPQ / 2, feel: 'medium', paint: 'last', single: phone, melody: 1, showRoots: false, showPlayed: true, hearEdits: true, tab: 'settings', sideHidden: false, liveSpeed: 2, liveLength: 1, keysFrom: 60, midiKeys: false, midiOut: false, midiPort: '', volume: VOLUME, sounds: { 1: 'epiano', 2: 'flute' }, chordSound: 'pad', side: SIDE,
  loop: null, tool: phone ? 'paint' : 'draw', lastLen: PPQ, ...saved(),
  on: { 1: true, 2: true, chords: true }, selected: new Set(), playing: false, trace: NONE, message: phone ? 'One finger paints. Two fingers move around and zoom.' : '', reveal: null, ghosts: [], ports: [],
}
/** Undo brings back the snap switch too, so undoing goes back to what was on the screen. */
interface Step { song: SongState; snap: boolean }
const here = (): Step => ({ song: state.song, snap: state.rules.snap })
let past: Step[] = [], future: Step[] = [], held: SongState | null = null
let saving = 0
const listeners = new Set<() => void>()

export const get = () => state
export function set(change: Partial<State>) {
  state = { ...state, ...change }
  clearTimeout(saving)
  saving = window.setTimeout(save, 200)
  listeners.forEach((l) => l())
}
function save() {
  const { on: _o, selected: _s, playing: _p, trace: _t, message: _m, reveal: _r, ghosts: _g, ports: _q, ...keep } = state
  try { localStorage.setItem(KEY, JSON.stringify(keep)) } catch { /* private window: nothing is kept */ }
}
window.addEventListener('pagehide', save)
export const useStore = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, get)

/** One undoable change to the song. */
export function edit(change: Partial<SongState>, more: Partial<State> = {}) {
  past = [...past.slice(-199), here()]
  future = []
  set({ message: '', trace: NONE, ghosts: [], ...more, song: { ...state.song, ...change } })
}
/** A mouse gesture is one undo step however far it goes: hold, then live() as often as needed, then release. */
export const hold = () => { held = state.song }
export const live = (notes: Note[], more: Partial<State> = {}) => set({ message: '', trace: NONE, ghosts: [], ...more, song: { ...state.song, notes } })
export function release(keep = true) {
  if (!held) return
  const before = held
  held = null
  if (!keep) return set({ song: before })
  if (JSON.stringify(before.notes) === JSON.stringify(state.song.notes)) return
  past = [...past.slice(-199), { song: before, snap: state.rules.snap }]
  future = []
  set({})
}
export const holding = () => held !== null
export const canUndo = () => past.length > 0
export const canRedo = () => future.length > 0
const goTo = ({ song, snap }: Step, message: string) =>
  set({ song, rules: { ...state.rules, snap }, selected: new Set(), trace: NONE, ghosts: [], message })
export function undo() {
  const step = past.at(-1)
  if (!step || held) return
  future = [here(), ...future]
  past = past.slice(0, -1)
  goTo(step, 'Undone.')
}
export function redo() {
  const [step, ...rest] = future
  if (!step || held) return
  past = [...past, here()]
  future = rest
  goTo(step, 'Redone.')
}

export const endOf = (s: SongState) => s.bars * BAR
export const ruleSong = (s: SongState): Song => ({ tonic: s.tonic, mode: s.mode, blocks: toBlocks(s.chords) })
/** Notes past the last bar wait out of sight, in case the song goes back to eight bars. */
export const inside = (s: SongState) => s.notes.filter((n) => n.start < endOf(s))
let memo: { song: SongState; rules: Rules; out: Placed[] } | null = null
export function placed(s: State = state): Placed[] {
  if (memo?.song !== s.song || memo.rules !== s.rules)
    memo = { song: s.song, rules: s.rules, out: applyRules(inside(s.song), ruleSong(s.song), s.rules) }
  return memo.out
}
/** What plays round and round: the stretch marked on the bar numbers, or else the whole song. */
export function loopOf(s: State = state): [number, number] {
  const end = endOf(s.song)
  return s.loop && s.loop[0] < end ? [s.loop[0], Math.min(s.loop[1], end)] : [0, end]
}
