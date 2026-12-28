/** The notes of melody 1 and melody 2. */
export const NOTES = { 1: '#fa6d70', 2: '#d968ea' }
/** A color for each bar's chord: green, yellow, blue, purple, then round again. `name` is for the chord strip, `chord` its
 *  rows in the piano roll, `root` the lighter rows of its root. */
const CHORDS = [
  { name: '#2bb8ae', chord: '#1d6f6a', root: '#238780' },
  { name: '#e0a526', chord: '#8f6a1d', root: '#a67a20' },
  { name: '#4a94e6', chord: '#285a92', root: '#3673b8' },
  { name: '#a07be0', chord: '#5c4388', root: '#7f61b8' },
]
export const chordColor = (bar: number) => CHORDS[bar % CHORDS.length]
/** The other rows: dark gray for the rest of the key, black outside it. */
export const ROWS = { key: '#26282c', outside: '#000000' }
/** Lighter than the dark rows, and stronger for beats. */
export const LINES = { row: '#17181a', octave: '#3a3c41', step: '#2c2e32', beat: '#43464c' }
