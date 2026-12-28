# Melody Lab: progress so far

Last updated 2026-12-27. How to run it and where the code lives are in [README.md](README.md).

## What it is for

A melody drawing app that uses rules, not AI. It is a testbed: melody tools that work well here can later be built into
the LYNX SHARE fork. It grew out of a small lesson page about snapping a melody to a chord lane; that page is finished
and separate from this project.

## What works now

**Song:** 4 or 8 bars, any major or minor key, a menu of progressions, or your own chord in each bar. Tempo, looping
(all bars, the bar being edited, a stretch picked on the ruler, or off), chords on or off, MIDI export.

**Editing:** draw, paint, select and delete tools; move, lengthen, copy, paste, repeat, octave and pitch steps, undo and
redo. Keys follow LYNX SHARE and FL Studio (the Shortcuts button lists them). Work is kept in the browser.

**Row colors:** bright red is the chord's root, dark red its other notes, grey the rest of the key, nearly black
outside the key. Notes are all one color.

**Rules:**
- Snap to chords: a note goes to the nearest chord note where it starts; a tie goes down. Notes that start together keep
  apart.
- Passing and neighbor notes may stay off the chord when they are quick (up to 1/2 beat unless changed), off the beat,
  on their own, and move by step from the note before and to the note after.
- A free note is outside the rules. Shift-click draws one; double-click or F frees a note or snaps it again.

**Random melody:** random notes of the key, in calm, medium or busy rhythms. It does not aim for the chords, so the snap
has something to do.

## Decisions, and why

- **Snapping moves the notes for good.** We tried always keeping an unsnapped version behind the scenes and dropped it
  as more than was needed. Now:
  - Turning snap on moves the notes that don't fit. Outlines show where they were until the next edit.
  - Undo puts them back and turns snap off again.
  - Turning snap off leaves every note where it is, so you can draw more and snap again.
  - While snap stays on, the app remembers where each note was put. That lets D in a quick C D E find its place once E is
    drawn.
- **No outline under the mouse before drawing,** and no lasting display of where notes came from.
- **Random melodies don't fit the chords on purpose.** They first used only chord and passing notes, which left the snap
  nothing to show. Then they used any pitch at all, and now any note of the key.
- **The rules are kept apart from the screen and sound,** with worked examples in `src/rules/cases.json`, so a C++ version
  for LYNX SHARE can be checked against the same examples.

## Planned, not built

### 1. Copy bars onto different chords
Copy bar 1 to bar 5, where the chords differ, and have the notes snap to the new chords. Pasting with snap on already
does the snapping. To add:
- With no notes selected, copy just the bar picked on the ruler.
- Keep the notes' place in the bar when pasting at a picked bar (a rest at the start is lost today).
- Outlines after a paste, showing the original tune.
- Separate progression menus for bars 1–4 and 5–8.
- A choice of how the copy meets the new chord:
  - **Snap:** stay near the same pitches and change as little as possible.
  - **Follow the chord:** keep the motif's shape and move it with the chord. In music this is a *sequence* (a tonal or
    diatonic one, since it stays in the key), part of *motivic development*.

How "Follow the chord" would work: read each note in relation to its chord (root, 2nd, 3rd, 5th and so on), then rebuild
it on the new chord in the key. Passing notes come along the same way. The motif moves up or down by the shorter way;
the octave keys shift it from there.

Example, C D E G over C (root, 2nd, 3rd, 5th):

| New chord | Snap | Follow the chord |
|---|---|---|
| F | C C F F | F G A C |
| Am | | A B C E |
| G | | G A B D |

### 2. Several melodies, by color
- Four colors, chosen with buttons or keys 1–4. With notes selected, the key moves them to that melody.
- Passing and neighbor notes judged within each melody.
- Mute, solo and a different sound for each; a focus option that fades and locks the others.
- Random melody fills only the current color. One MIDI track per melody.

### 3. Rules between melodies
For example, melody 2 follows a third below melody 1, or fills the gaps when melody 1 rests.

### Still to decide
- Should pasting use Snap or Follow the chord unless told otherwise?
- Should a copy start from the notes as seen (suggested) or from where they were first clicked?
- When two melodies land on the same pitch together, should one move (suggested: melody 1 keeps its note) or may they
  double?
- Is the order above right: copying first, then colors?

## Where it lives

In git on this Mac only. It is set up to become a GitHub page, but has not been put on GitHub.
