# Melody Lab: plan and ideas

Nothing here is built yet. What works now is in [PROGRESS.md](PROGRESS.md). Everything stays rules, not AI, so the good
parts can move to the LYNX SHARE fork.

## 1. Motif panel (suggested first)

Write one good bar, then reuse it over the other chords without copying and pasting:

1. Click a bar's number to make it the motif.
2. Tick the bars it should go to.
3. Choose how it changes.
4. Click **Fill**. It replaces what is in those bars, and one undo takes it back.

The first version needs only two ways to change:

- **Snap:** stay near the same pitches and move as little as possible. The shape can get flattened.
- **Follow the chord:** keep the shape and move it with the chord. Each note is read against its old chord (root, 2nd,
  3rd, 5th and so on) and rebuilt on the new one, in the key. Passing notes come along the same way. It goes up or down
  by the shorter way; the octave keys shift it from there.

Example, C D E G over C (root, 2nd, 3rd, 5th):

| New chord | Snap | Follow the chord |
|---|---|---|
| F | C C F F | F G A C |
| Am | | A B C E |
| G | | G A B D |

The musical name for this is a **sequence**: a motif repeated from another pitch. It is *tonal* (or diatonic) when it
stays in the key, as here, and *real* when every interval stays exact. Reworking a small idea in general is called
**motivic development**.

### More ways to change a motif, added one at a time

| Tool | What it does |
|---|---|
| New ending | Keeps the start, changes the last note or two |
| Same rhythm, new notes | Keeps the rhythm, picks other pitches |
| Fragment | Repeats just a piece of it |
| Flip (inversion) | Up becomes down |
| Reverse (retrograde) | Plays it backwards |
| Stretch or squeeze | Doubles or halves the note lengths |
| Shift in time | Starts it a half beat or a beat later |

New ending and Same rhythm, new notes come first: they should give the most for the least work. Snap can tidy the
result of any of them.

## 2. Better copy and paste

Still useful for small edits. Pasting with snap on already fits the notes to the new chords. To add:

- With no notes selected, copy just the bar picked on the ruler.
- Keep the notes' place in the bar when pasting at a picked bar (a rest at the start is lost today).
- Outlines after a paste, showing the original tune.
- Separate progressions for bars 1–4 and 5–8.

## 3. Several melodies, by color

- Four colors, chosen with buttons or keys 1–4. With notes selected, the key moves them to that melody, so you can lay
  down a lot of notes first and sort them afterwards.
- Passing and neighbor notes judged within each melody.
- Mute, solo and a different sound for each; a focus option that fades and locks the others.
- Random melody fills only the current color. One MIDI track per melody.

Later, rules between melodies: melody 2 follows a third below melody 1, or fills the gaps when melody 1 rests.

## 4. Progressions

- **Circle of fifths in one key,** such as Am – Dm – G – C. This one is already in the menu; longer trips round the
  circle could be added.
- **Am – Gsus2 – Dm – Fsus4** (i – VIIsus2 – iv – VIsus4 in A minor).
  - The B♭ in Fsus4 is the only note outside the key: the flat 2nd, a Phrygian color. It falls to A when Am returns.
  - A melody ending to try: hold B♭ over Fsus4, then A over Am.
  - Fsus2 in place of Fsus4 keeps everything in the key.
  - Rule change it needs: over Fsus4, B♭ should replace B in the key. Today both count, so a passing note can land on B
    and clash.
- **Two chords in a bar,** for moves like Fsus4 to F.

## 5. Changing key along the circle of fifths

Neighboring keys share six of their seven notes (C to G changes only F to F♯), so moving one step at a time sounds
smooth. The motif is moved into each new key.

- The new key's V chord just before the change helps it arrive (D or D7 going into G).
- A loop needs a way home, such as C – G – C.
- This comes last. The app has one key for the whole song, so chords, row colors and rules would all need a key for each
  section.

## Still to decide

- Which should a motif use unless told otherwise? Suggested: Follow the chord.
- Should a copy start from the notes as seen (suggested) or from where they were first clicked?
- When two melodies land on the same pitch together, should one move (suggested: melody 1 keeps its note) or may they
  double?
