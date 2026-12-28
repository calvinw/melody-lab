/** The notes of melody 1 and melody 2. */
export const NOTES = { 1: '#ff9496', 2: '#eb9cf8' }
/** A color for each bar's chord: green, yellow, blue, purple, then round again. `name` is for the chord strip, `chord` its
 *  rows in the piano roll, `root` the lighter rows of its root. */
const CHORDS = [
  { name: '#2bb8ae', chord: '#26524f', root: '#36716d' },
  { name: '#e0a526', chord: '#625029', root: '#846c38' },
  { name: '#4a94e6', chord: '#2c4869', root: '#3e648f' },
  { name: '#a07be0', chord: '#483b66', root: '#65548c' },
]
export const chordColor = (bar: number) => CHORDS[bar % CHORDS.length]
/** The other rows: dark gray for the rest of the key, black outside it. */
export const ROWS = { key: '#26282c', outside: '#000000' }
/** Lighter than the dark rows, and stronger for beats. */
export const LINES = { row: '#17181a', octave: '#3a3c41', step: '#2c2e32', beat: '#43464c' }
