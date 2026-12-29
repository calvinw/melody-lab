# Melody Lab

Draw short melodies over four or eight bars of chords, and hear what simple melody rules do to them. There is no AI in it:
every note's pitch comes from rules you can read, switch on and off, and test. It is a place to try melody tools before
building them into [LYNX SHARE](https://github.com/calvinw/LYNX-SHARE).

Try it: <https://calvinw.github.io/melody-lab/>

## Run it

```
npm install
npm run dev      # open the address it prints
npm test         # the rules, the editing operations and the MIDI file
npm run build    # the finished site, in dist/
```

## Where things are

| Path | What it holds |
|---|---|
| `src/rules/rules.ts` | The melody rules. Drawn notes in, placed notes out, each with its reason. |
| `src/rules/cases.json` | Worked examples: notes in, expected pitches and reasons out. |
| `src/rules/generate.ts` | The random melody generator: any notes of the key, for the rules to work on. |
| `src/rules/theory.ts` | Keys, scales, chords, progressions. |
| `src/editor/` | The piano roll, keys and mouse, and the editing operations. |
| `src/player.ts`, `src/instruments.ts`, `src/midi.ts` | Playing, the instruments, and MIDI export. |

Nothing in `src/rules/` touches the screen or the sound, so it can be rewritten in C++ and checked against `cases.json`.
Times there are in beats and every case is in C major. In the code, times are ticks, 960 to a beat, as in LYNX.

## The rules

1. **Snap to chords.** A note goes to the nearest note of the chord where it starts; a tie goes down. Notes that start
   together keep apart. This is the rule in LYNX SHARE's `ChordSnap.h`.
2. **Passing and neighbor notes.** A note may stay off the chord, in the key, when it is quick, starts off the beat, and
   moves by step from the note before and to the note after.
3. **Two melodies.** Each is a line of its own for rule 2. Where both start together on the same chord note, melody 1 keeps
   it and melody 2 goes to the nearest other one.

A melody can have several **lines**, such as one paint stroke above another. Rule 2 looks at one line at a time, and older
lines are placed first, so a new line never moves the ones that were there. Notes carry a `line` number; without one they
are the melody's first line.

A **free** note is outside the rules and stays where it was put.

A note remembers the pitch it was drawn at. The snap only decides where it sounds, so switching the snap off shows the
melody as drawn, and switching it on fits it to the chords again. Copies carry the drawn pitches. **Keep snapped notes**
makes the snapped pitches the melody's own.

## GitHub Pages

`.github/workflows/deploy.yml` tests, builds and deploys on every push to `main`.
