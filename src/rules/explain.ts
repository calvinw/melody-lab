import type { Placed } from './rules.ts'
import { chordAt, chordName, keyLabel, type ChordBlock } from './theory.ts'

/** One line on why a note is where it is. */
export function explain(n: Placed, all: Placed[], blocks: ChordBlock[]): string {
  const chord = chordAt(blocks, n.start), name = chord ? chordName(chord) : '', at = keyLabel(n.key)
  const i = all.findIndex((o) => o.id === n.id), before = all[i - 1], after = all[i + 1]
  switch (n.why) {
    case 'chord': return `${at} is in the ${name} chord.`
    case 'snapped': return `${at} is the nearest note of ${name}.`
    case 'apart': return `${at} is the next note of ${name} up, because another note took the nearest one.`
    case 'passing': return `${at} is a passing note from ${keyLabel(before.key)} to ${keyLabel(after.key)}.`
    case 'neighbor': return `${at} is a neighbor note: a step away from ${keyLabel(before.key)}, then back.`
    case 'noChord': return `${at} stays where you put it, because this bar has no chord.`
    case 'free': return `${at} is free, so the rules leave it alone.`
    default: return `${at}, as you drew it.`
  }
}
