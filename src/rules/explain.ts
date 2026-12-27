import type { Placed } from './rules.ts'
import { chordAt, chordName, keyLabel, type ChordBlock } from './theory.ts'

/** One line on why a note is where it is. */
export function explain(n: Placed, all: Placed[], blocks: ChordBlock[]): string {
  const chord = chordAt(blocks, n.start), name = chord ? chordName(chord) : '', at = keyLabel(n.key)
  const i = all.findIndex((o) => o.id === n.id), before = all[i - 1], after = all[i + 1]
  const from = n.drawn === n.key ? '' : ` You drew ${keyLabel(n.drawn)}.`
  switch (n.why) {
    case 'chord': return `${at} is in the ${name} chord.`
    case 'snapped': return `${at} is the nearest note of ${name}.${from}`
    case 'apart': return `${at} is the next note of ${name} up, because another note took the nearest one.${from}`
    case 'passing': return `${at} is a passing note from ${keyLabel(before.key)} to ${keyLabel(after.key)}.${from}`
    case 'neighbor': return `${at} is a neighbor note: a step away from ${keyLabel(before.key)}, then back.${from}`
    case 'noChord': return `${at} stays where you drew it, because this bar has no chord.`
    default: return `${at}, as drawn.`
  }
}
