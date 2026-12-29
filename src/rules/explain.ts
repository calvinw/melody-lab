import type { Placed } from './rules.ts'
import { chordAt, chordName, keyLabel, lineOf, melodyOf, type ChordBlock } from './theory.ts'

/** One line on why a note is where it is. */
export function explain(n: Placed, all: Placed[], blocks: ChordBlock[]): string {
  const chord = chordAt(blocks, n.start), name = chord ? chordName(chord) : '', at = keyLabel(n.key)
  const line = all.filter((o) => melodyOf(o) === melodyOf(n) && lineOf(o) === lineOf(n)), i = line.findIndex((o) => o.id === n.id), before = line[i - 1], after = line[i + 1]
  switch (n.why) {
    case 'chord': return `${at} is in the ${name} chord.`
    case 'snapped': return `${at} is the nearest note of ${name}.`
    case 'apart': return `${at} is another note of ${name}, because another note took the nearest one.`
    case 'passing': return `${at} is a passing note from ${keyLabel(before.key)} to ${keyLabel(after.key)}.`
    case 'neighbor': return `${at} is a neighbor note: a step away from ${keyLabel(before.key)}, then back.`
    case 'noChord': return `${at} stays where you put it, because this bar has no chord.`
    case 'free': return `${at} is free, so the rules leave it alone.`
    default: return `${at}, as you drew it.`
  }
}
