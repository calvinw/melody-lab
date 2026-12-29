/** The notes of melody 1 and melody 2. */
export const NOTES = { 1: '#ff9496', 2: '#eb9cf8' }
/** A color for each bar's chord: green, yellow, blue, purple, then round again. `name` is for the chord strip, `chord` its
 *  rows in the piano roll, `root` the lighter rows of its root, `played` the notes it is played with. */
const CHORDS = [
  { name: '#2bb8ae', chord: '#1a3f3c', root: '#285a56', played: '#2a7770' },
  { name: '#e0a526', chord: '#4a3b1a', root: '#68552a', played: '#8a6a24' },
  { name: '#4a94e6', chord: '#1f3654', root: '#2f4f75', played: '#33639b' },
  { name: '#a07be0', chord: '#372b52', root: '#4f4072', played: '#6a5299' },
]
export const chordColor = (bar: number) => CHORDS[bar % CHORDS.length]
/** The other rows: dark gray for the rest of the key, black outside it. */
export const ROWS = { key: '#1c1d20', outside: '#000000' }
/** Lighter than the dark rows, and stronger for beats. */
export const LINES = { row: '#17181a', octave: '#3a3c41', step: '#2c2e32', beat: '#43464c' }
