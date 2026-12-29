// Everything a key or a button can do.
import { hear, stop, preview, previewChord, wake } from '../player.ts'
import { chordProgram, INSTRUMENTS, type ChordSound, type Instrument } from '../instruments.ts'
import { midiFile } from '../midi.ts'
import type { Placed } from '../rules/rules.ts'
import type { ChordStyle } from '../rules/comping.ts'
import { randomMelody } from '../rules/generate.ts'
import { BAR, buildChords, LOW, melodyOf, NAMES, PROGRESSIONS, seventh, TOP, triad, type Chord, type Melody, type Mode, type Progression } from '../rules/theory.ts'
import { edit, endOf, get, holding, inside, loopOf, placed, ruleSong, set, type SongState, type Tool, type Track } from '../store.ts'
import { around, copy, mark, setFree, settle, move, nextId, nudgePitch, paste, quantize, repeatAt, translate, type Clip } from './ops.ts'

let clipboard: Clip = []
const say = (message: string) => set({ message })
const count = (n: number) => `${n} ${n === 1 ? 'note' : 'notes'}`
const shown = () => new Map(placed().map((n) => [n.id, n.key]))
/** The selected notes, or all of them when none is selected (as in LYNX). */
const chosen = () => get().selected.size ? get().selected : new Set(inside(get().song).map((n) => n.id))

export const selectAll = () => set({ selected: new Set(inside(get().song).map((n) => n.id)) })
export const deselect = () => set({ selected: new Set() })
export function copyNotes() {
  clipboard = copy(placed(), get().selected)
  say(clipboard.length ? `Copied ${count(clipboard.length)}.` : 'There are no notes to copy.')
}
export function removeNotes(ids: ReadonlySet<number> = get().selected) {
  if (!ids.size) return say('Select some notes first.')
  edit({ notes: get().song.notes.filter((n) => !ids.has(n.id)) }, { selected: new Set() })
}
export function cutNotes() {
  const ids = chosen()
  if (!ids.size) return
  clipboard = copy(placed(), ids)
  removeNotes(ids)
  say(`Cut ${count(clipboard.length)}.`)
}
function add(clip: Clip, at: number, full: string) {
  const { song } = get(), out = paste(song.notes, clip, at, endOf(song))
  if (!out.ids.size) return say(full)
  edit({ notes: out.notes }, { selected: out.ids })
  traceSnapped(out.ids)
  if (out.ids.size < clip.length) say(`${count(clip.length - out.ids.size)} fell past the last bar and were left out.`)
}
/** At the start of a stretch picked on the ruler; otherwise in the bar after the notes that were copied. */
export function pasteNotes() {
  if (!clipboard.length) return say('Copy some notes first.')
  const s = get(), picked = s.loop && loopOf(s)
  add(clipboard, picked ? picked[0] : repeatAt(clipboard), 'No room after the last bar. Click a bar number to choose where to paste.')
}
export function repeat() {
  const clip = copy(placed(), get().selected)
  if (clip.length) add(clip, repeatAt(clip), 'No room after the last bar.')
}
export function shift(steps: number) {
  const { song, step } = get(), ids = chosen()
  edit({ notes: move(song.notes, shown(), ids, steps * step, 0, endOf(song)) })
  if (get().rules.snap) set({ trace: ids })
}
export function pitch(dir: 1 | -1, octave: boolean) {
  const { song, rules } = get(), ids = chosen()
  if (!ids.size) return
  const before = placed(), near = inside(song), far = song.notes.filter((n) => !near.includes(n))
  edit({ notes: [...(octave ? move(near, shown(), ids, 0, 12 * dir, endOf(song)) : nudgePitch(near, ids, dir, ruleSong(song), rules)), ...far] })
  leaveGhosts(before)
  const first = placed().find((n) => ids.has(n.id))
  if (first) hear(first.key, melodyOf(first))
}
/** Leaves a ghost, which fades out, where each note was that now sounds at another pitch. */
function leaveGhosts(before: Placed[]) {
  const now = shown()
  set({ ghosts: before.filter((n) => now.has(n.id) && now.get(n.id) !== n.key) })
}
/** Moves all of the current melody, whatever is selected. */
export function moveMelody(dir: 1 | -1, octave: boolean) {
  const { song, rules, melody } = get(), mine = () => placed().filter((n) => melodyOf(n) === melody)
  if (holding()) return
  if (!mine().length) return say(`Melody ${melody} has no notes yet.`)
  const notes = translate(song.notes, melody, dir, octave, ruleSong(song), rules, endOf(song), LOW, TOP)
  if (!notes) return say(`Melody ${melody} can't go ${octave ? 'an octave ' : ''}${dir > 0 ? 'higher' : 'lower'}: it would leave the piano roll.`)
  const before = placed()
  edit({ notes })
  leaveGhosts(before)
  const keys = mine().map((n) => n.key)
  set({ reveal: [Math.min(...keys), Math.max(...keys)] })
  hear(keys[0], melody)
}
/** On: the notes go to the chords. Off: they go back to where they were drawn. Marks where each one was. */
export function setSnap(snap: boolean) {
  const { song, rules } = get()
  if (holding() || snap === rules.snap) return
  const before = placed()
  edit({ notes: song.notes }, { rules: { ...rules, snap } })
  if (snap) return traceSnapped(new Set(before.map((n) => n.id)), ' Switch the snap off to see them as drawn.')
  leaveGhosts(before)
  const back = get().ghosts.length
  if (back) say(`${count(back)} back where ${back === 1 ? 'it was' : 'they were'} drawn. Switch the snap on to fit the chords again.`)
}
/** Outlines, for a moment, where these notes were drawn if the snap moved them. */
function traceSnapped(ids: ReadonlySet<number>, more = '') {
  const moved = placed().filter((n) => ids.has(n.id) && n.key !== n.drawn)
  if (!get().rules.snap || !moved.length) return
  set({ trace: new Set(moved.map((n) => n.id)), message: `${count(moved.length)} moved to fit the chords. The fading outlines show where.${more}` })
}
/** Makes the snapped pitches the melody's own, in place of the ones it was drawn with. */
export function keepSnapped() {
  const { song } = get(), moved = placed().filter((n) => n.key !== n.drawn).length
  if (holding() || !moved) return
  edit({ notes: settle(song.notes, shown()) }, { message: `Kept. ${count(moved)} now ${moved === 1 ? 'belongs' : 'belong'} where the snap put ${moved === 1 ? 'it' : 'them'}. Undo brings the drawn pitches back.` })
}
/** Frees the notes, or snaps them again when they are all free already. */
export function toggleFree(ids: ReadonlySet<number> = get().selected) {
  const { song } = get(), mine = song.notes.filter((n) => ids.has(n.id))
  if (!mine.length) return say('Select some notes first.')
  const free = !mine.every((n) => n.free)
  edit({ notes: setFree(song.notes, shown(), ids, free) }, { message: free ? `${count(mine.length)} free: drag anywhere.` : `${count(mine.length)} following the rules again.` })
}
/** New notes go to this melody, and so do the selected ones. */
export function chooseMelody(melody: Melody) {
  const { song, selected } = get()
  if (holding()) return
  const mine = song.notes.filter((n) => selected.has(n.id) && melodyOf(n) !== melody)
  if (!mine.length) return set({ melody, message: '' })
  const before = shown()
  edit({ notes: mark(song.notes, selected, melody) }, { melody })
  const moved = placed().filter((n) => before.get(n.id) !== n.key).length
  say(`${count(mine.length)} now in melody ${melody}.${moved ? ` ${count(moved)} changed pitch, because each melody has its own passing notes.` : ''}`)
}
/** Changes a melody's sound, and plays a note of it when the song is stopped. */
export function setSound(melody: Melody, sound: Instrument) {
  set({ sounds: { ...get().sounds, [melody]: sound } })
  if (!get().playing) preview(placed().find((n) => melodyOf(n) === melody)?.key ?? 72, melody)
}
export const togglePart = (track: Track) => set({ on: { ...get().on, [track]: !get().on[track] } })
export function setChordSound(chordSound: ChordSound) {
  set({ chordSound })
  previewChord()
}
export function quantizeStarts() {
  const { song, step } = get()
  edit({ notes: quantize(song.notes, chosen(), step, endOf(song)) }, { message: 'Note starts moved to the grid.' })
}
export function loopSelection() {
  const clip = copy(placed(), get().selected)
  if (clip.length) set({ loop: around(clip) })
}
export function chooseTool(tool: Tool) {
  // the tap that picks Live is also what lets a phone make sound
  if (tool === 'live') wake()
  set({ tool, message: tool === 'live' ? matchMedia('(pointer: coarse)').matches ? 'The song goes to the bar you touch. Nothing you play is added to the melody.' : 'Play with the mouse, or the keys Z to M and Q to I. Nothing is added to the melody.' : '' })
}
export const clearLoop = () => { if (get().loop) set({ loop: null, message: '' }) }
/** The bars a random melody would fill: the ones being looped, or all of them. */
export function randomBars(): [number, number] {
  const s = get(), loop = loopOf(s)
  return [Math.floor(loop[0] / BAR), Math.ceil(loop[1] / BAR)]
}
/** Any notes of the key, for the current melody; the other one stays. With the snap on they land snapped, with outlines where they were. */
export function randomise() {
  const { song, feel, melody } = get(), [from, to] = randomBars()
  const kept = song.notes.filter((n) => melodyOf(n) !== melody || n.start < from * BAR || n.start >= to * BAR)
  let id = nextId(song.notes)
  const fresh = randomMelody(ruleSong(song), from, to, feel).map((n) => ({ ...n, id: id++, melody: melody === 1 ? undefined : melody }))
  edit({ notes: [...kept, ...fresh] }, { selected: new Set() })
  traceSnapped(new Set(fresh.map((n) => n.id)))
}
export const clear = () => edit({ notes: [] }, { selected: new Set(), message: 'Cleared. Undo brings it back.' })

export function setTonic(tonic: number) {
  const { song } = get()
  const by = ((tonic - song.tonic + 18) % 12) - 6
  edit({
    tonic, chords: song.chords.map((c) => c && { ...c, root: (c.root + by + 12) % 12 }),
    notes: song.notes.map((n) => ({ ...n, key: Math.min(127, Math.max(0, n.key + by)) })),
  })
}
export function setMode(mode: Mode) {
  const { song } = get()
  if (mode === song.mode) return
  const p = PROGRESSIONS[mode][0]
  edit({ mode, progression: p.id, chords: chordsFor(p, { ...song, mode }) })
}
export function setProgression(id: string) {
  const { song } = get(), p = PROGRESSIONS[song.mode].find((x) => x.id === id)
  if (p) edit({ progression: id, chords: chordsFor(p, song) })
}
/** A progression's chords in the song's key, with sevenths if they are on. */
export const chordsFor = (p: Progression, { tonic, mode, bars, sevenths }: Pick<SongState, 'tonic' | 'mode' | 'sevenths'> & { bars: number }) =>
  buildChords(p, tonic, bars).map((c) => (c && sevenths ? seventh(c, tonic, mode) : c))
/** Off: a progression goes back to how it is written, and chords picked by hand lose their 7ths. */
export function setSevenths(sevenths: boolean) {
  const { song } = get(), p = PROGRESSIONS[song.mode].find((x) => x.id === song.progression)
  edit({ sevenths, chords: p ? chordsFor(p, { ...song, sevenths }) : song.chords.map((c) => c && (sevenths ? seventh(c, song.tonic, song.mode) : triad(c))) })
}
export const setStyle = (style: ChordStyle) => edit(style)
export function setBars(bars: 4 | 8) {
  const { song } = get()
  if (bars === song.bars) return
  const long = PROGRESSIONS[song.mode].some((p) => p.id === song.progression && p.steps.length > 4)
  const ids = new Set(song.notes.filter((n) => n.start < bars * BAR).map((n) => n.id))
  edit(
    { bars, chords: bars === 8 ? [...song.chords, ...song.chords] : song.chords.slice(0, 4), progression: bars === 4 && long ? 'custom' : song.progression },
    { selected: new Set([...get().selected].filter((i) => ids.has(i))), loop: null },
  )
}
export function setChord(bar: number, chord: Chord | null) {
  const { song } = get()
  edit({ chords: song.chords.map((c, i) => (i === bar ? chord : c)), progression: 'custom' })
}
export function download() {
  const s = get(), notes = placed(s)
  if (!notes.length) return say('Draw a melody first.')
  const url = URL.createObjectURL(new Blob([midiFile(notes, ruleSong(s.song).blocks, s.bpm, endOf(s.song), { 1: INSTRUMENTS[s.sounds[1]].program, 2: INSTRUMENTS[s.sounds[2]].program, chords: chordProgram(s.chordSound) }, s.song)], { type: 'audio/midi' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `melody ${NAMES[s.song.tonic].replace('♯', ' sharp')} ${s.song.mode}.mid`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  say('Saved a MIDI file with the notes and the chords, each on its own track.')
}
export { stop }
