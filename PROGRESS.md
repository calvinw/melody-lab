# Melody Lab: progress so far

Last updated 2026-12-29. How to run it and where the code lives are in [README.md](README.md).

## What it is for

A melody drawing app that uses rules, not AI. It is a testbed: melody tools that work well here can later be built into
the LYNX SHARE fork. It grew out of a small lesson page about snapping a melody to a chord lane; that page is finished
and separate from this project.

## What works now

**Song:** 4 or 8 bars, any major or minor key, a choice of progressions, or your own chord in each bar. Key and
progression have their own tab in the sidebar, which shows the real chord names. Tempo, MIDI
export.

**Chord style,** on the same tab: Rhythm holds the chords or plays them as a pulse, offbeat stabs, syncopated hits, or an
arpeggio going up, or up and down. Bass note adds the root low down, held for the bar. Sevenths adds the key's 7th to each chord (notes snap to it too). Inversion plays the
chords from the root, the 3rd or the 5th, or Smooth, where each stays as close as it can to the one before. It changes the
sound, the bright blocks and the MIDI file, not where notes snap.

**Looping:** the whole song, unless a stretch is marked. Drag across the bar numbers to mark one, drag either end to change
it, or click a bar to loop it. Dragging it by the middle moves
it: by bars when it is whole bars, otherwise by beats. Clicking the loop, its x or Esc removes it.

**Editing:** draw, paint, select and delete tools; move, lengthen, move a whole melody up or down (its drawn shape shifts, then the rules fit it again), with ghosts of the old places that fade out, copy, paste, repeat, octave and pitch steps, undo and
redo. Keys follow LYNX SHARE and FL Studio (the Shortcuts button lists them). Work is kept in the browser.

**Painting:** the Paint tool works like a brush. Every box the mouse goes through gets a note, up and down as well as along,
unless a note of that melody was drawn there or already sounds where the new one would land. Notes that snap leave a fading
outline. Paint rhythm sets how wide the boxes are: as long as the last note, or a calm, medium or busy rhythm, new with
each stroke. With One note at a time on (under
Rules), each stroke is a single line: its note follows the mouse up and down. Other strokes stay as they are.
The Paint tool always paints, even from on top of a note; Draw and Select move notes.

**Two melodies:** keys or buttons 1 and 2 choose which melody new notes go to, and move selected notes to it. Each has its
own color, its own MIDI track, and its own instrument: electric piano, flute, clarinet, guitar, soft
synth, super saw, synth pluck, acid, chip, glass bell, organ or strings. The chords
have a warm pad or any of the same. Each melody and the chords have an on/off button
and a volume knob; all are on when the page opens. Random melody fills only the current one.

**Hearing edits:** a note sounds as it is drawn or moved, during playback too. Hear notes as you edit switches this off.

**Row colors:** each bar's chord has its own color, in the order green, yellow, blue, purple, then round again; its root is
lighter if Show root notes is on. The rest of the key is dark gray, and anything outside it is black. The notes a chord is actually played with are brighter blocks (Show chords as played switches them off). Each chord row has its note's name near the middle of the bar. Notes are colored by melody and have no names on them.

**Rules:**
- Snap to chords: a note goes to the nearest chord note where it starts; a tie goes down. Notes that start together keep
  apart.
- Passing and neighbor notes may stay off the chord when they are quick (up to 1/2 beat unless changed), off the beat,
  on their own, and move by step from the note before and to the note after.
- A melody can have several lines, one above the other: each paint stroke and each paste starts one or more, and a note drawn by hand
  joins the line it carries on. Older lines are placed first, so a new line never moves them. Lines of one
  melody may land on the same note, so clicking a spot again stacks another copy on the note it snaps to; a
  small ×2, ×3 and so on shows how many are there.
- Passing and neighbor notes are judged within each line of a melody. When both melodies start together on the same chord note,
  melody 1 keeps it and melody 2 takes the nearest other one.
- A free note is outside the rules. Shift-click draws one; double-click or F frees a note or snaps it again.

**Random melody:** random notes of the key, in calm, medium or busy rhythms. It does not aim for the chords, so the snap
has something to do.

**Playing live:** with the Live tool (L), pressing or dragging on the piano roll plays notes in the current melody's sound
and adds nothing. A note sounds until the next box or until it is let go, then its block fades. The bar under the pointer
decides the chord: with Snap on, notes land on it, and it is what sounds. A playing song goes to that bar, keeping its place
in the beat, stays there while the pointer is down, and carries on from there. When the song is stopped, the bar's chord
sounds by itself. The chord that sounds is framed in the chord row. On a phone it starts as soon as the finger lands.
With Paint rhythm on Calm, Medium or Busy, holding the pointer down plays that rhythm by itself, in time with the song,
at the height where the pointer is; each press makes a new rhythm.
Live has its own Speed (as written, 2, 3 or 4 times as fast; 2 to start with) and Note length (how much of its place a note
sounds for), at the top of Settings while the tool is on, and in the Melody sheet on a phone.
The computer's keys play too, laid out as in FL Studio (Z to M, and Q to I an octave higher; the letters show on the piano
keys), and so does a MIDI keyboard once it is switched on in Settings. Keys play in the bar where the song is, and don't
move it; while it is stopped, in the framed bar (left and right arrows change it). Several keys sound together.

**MIDI out:** switched on under Sound, everything that would sound goes to another program over a MIDI port instead: melody 1
on channel 1, melody 2 on 2, the chords on 3, as hard as the part's knob is up. Notes leave 30 ms early with their exact
time, stopping ends them all, and it goes on while the window is behind the other program's.

**Phones and small screens:** the piano roll fills the screen, with Play, the tools and melody 1 or 2 at the bottom, or all
in one row sideways. Melody, Chords and Settings open in a sheet. One finger uses the tool, two fingers move the view and
pinch it. Holding a note, or tapping it with Select, selects it and shows Copy, Paste, Repeat, Free, Delete and Done. The
name of the note shows while a finger covers it. It starts with Paint and One note at a time.

**Scrolling and zooming:** as in LYNX SHARE. Ctrl or Cmd with the wheel, or a pinch, zooms time around the mouse; with Alt,
the rows. PageUp and PageDown zoom; Shift+1, 2 and 4 show one bar, four bars or all. The view follows the playhead until it
is scrolled by hand. A strip above the piano roll shows the whole melody small, as in FL Studio: drag its box to scroll,
the box's ends to zoom, anywhere else to go there, and double-click it to show everything.

## Decisions, and why

- **The gestures are LYNX's, the code is not.** LYNX SHARE is under the AGPL, so its code was not copied. The sums are in
  `src/editor/view.ts` and the fingers in `src/editor/fingers.ts`, both without any screen code and with tests, to compare
  with LYNX's `EditorGestures.h` and `TouchGestures.h` when features go there.

- **The snap is a view of the melody as drawn.** Until 2026-12-29 switching it off made the snapped notes permanent, which
  was simpler. Painting, copying and changing chords made the original worth keeping:
  - Every note keeps the pitch it was drawn at. Off shows those, to edit or copy; on fits them to the chords again.
  - Fading outlines show what moved, either way, and also for notes that are drawn, dragged, painted, pasted or random.
  - Copies carry the drawn pitches, and a random melody leaves the other notes' originals alone.
  - Keep snapped notes makes the snapped version the original. Freeing a note also fixes it where it sounds.
- **No outline under the mouse before drawing,** and no lasting display of where notes came from.
- **Random melodies don't fit the chords on purpose.** They first used only chord and passing notes, which left the snap
  nothing to show. Then they used any pitch at all, and now any note of the key.
- **The rules are kept apart from the screen and sound,** with worked examples in `src/rules/cases.json`, so a C++ version
  for LYNX SHARE can be checked against the same examples.

## What comes next

Ideas and plans are in [PLAN.md](PLAN.md).

## Where it lives

On GitHub at <https://github.com/calvinw/melody-lab>, and as a web page at <https://calvinw.github.io/melody-lab/>. Every
push to `main` tests, builds and updates the page.
