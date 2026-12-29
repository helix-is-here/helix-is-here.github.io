/* =========================
   Public-domain tunes
   Each note is degree:duration. A trailing ' is an octave up and a trailing
   , an octave down. Durations are the ones in rhythm.js (q, 8, qd, 8d...).
   A short first bar is a pickup.
   ========================= */

const TUNES = [
  { id: "twinkle", title: "Twinkle, Twinkle, Little Star", mode: "major", meter: "4/4",
    notes: "1:q 1:q 5:q 5:q | 6:q 6:q 5:h | 4:q 4:q 3:q 3:q | 2:q 2:q 1:h | 5:q 5:q 4:q 4:q | 3:q 3:q 2:h | 5:q 5:q 4:q 4:q | 3:q 3:q 2:h | 1:q 1:q 5:q 5:q | 6:q 6:q 5:h | 4:q 4:q 3:q 3:q | 2:q 2:q 1:h" },
  { id: "ode", title: "Ode to Joy (Beethoven)", mode: "major", meter: "4/4",
    notes: "3:q 3:q 4:q 5:q | 5:q 4:q 3:q 2:q | 1:q 1:q 2:q 3:q | 3:qd 2:8 2:h | 3:q 3:q 4:q 5:q | 5:q 4:q 3:q 2:q | 1:q 1:q 2:q 3:q | 2:qd 1:8 1:h" },
  { id: "jacques", title: "Frère Jacques", mode: "major", meter: "4/4",
    notes: "1:q 2:q 3:q 1:q | 1:q 2:q 3:q 1:q | 3:q 4:q 5:h | 3:q 4:q 5:h | 5:8 6:8 5:8 4:8 3:q 1:q | 5:8 6:8 5:8 4:8 3:q 1:q | 1:q 5,:q 1:h | 1:q 5,:q 1:h" },
  { id: "mary", title: "Mary Had a Little Lamb", mode: "major", meter: "4/4",
    notes: "3:q 2:q 1:q 2:q | 3:q 3:q 3:h | 2:q 2:q 2:h | 3:q 5:q 5:h | 3:q 2:q 1:q 2:q | 3:q 3:q 3:q 3:q | 2:q 2:q 3:q 2:q | 1:w" },
  { id: "london", title: "London Bridge", mode: "major", meter: "4/4",
    notes: "5:qd 6:8 5:q 4:q | 3:q 4:q 5:h | 2:q 3:q 4:h | 3:q 4:q 5:h | 5:qd 6:8 5:q 4:q | 3:q 4:q 5:h | 2:h 5:h | 3:q 1:hd" },
  { id: "clair", title: "Au clair de la lune", mode: "major", meter: "4/4",
    notes: "1:q 1:q 1:q 2:q | 3:h 2:h | 1:q 3:q 2:q 2:q | 1:w | 2:q 2:q 2:q 2:q | 6,:h 6,:h | 2:q 1:q 7,:q 6,:q | 5,:w | 1:q 1:q 1:q 2:q | 3:h 2:h | 1:q 3:q 2:q 2:q | 1:w" },
  { id: "wenceslas", title: "Good King Wenceslas", mode: "major", meter: "4/4",
    notes: "1:q 1:q 1:q 2:q | 1:q 1:q 5,:h | 6,:q 5,:q 6,:q 7,:q | 1:h 1:h | 1:q 1:q 1:q 2:q | 1:q 1:q 5,:h | 6,:q 5,:q 6,:q 7,:q | 1:h 1:h | 5:q 4:q 3:q 2:q | 3:q 2:q 1:h | 6,:q 5,:q 6,:q 7,:q | 1:h 1:h | 5,:q 5,:q 6,:q 7,:q | 1:q 1:q 2:h | 5:q 4:q 3:q 2:q | 1:h 4:h | 1:w" },
  { id: "jingle", title: "Jingle Bells (chorus)", mode: "major", meter: "4/4",
    notes: "3:q 3:q 3:h | 3:q 3:q 3:h | 3:q 5:q 1:qd 2:8 | 3:w | 4:q 4:q 4:qd 4:8 | 4:q 3:q 3:q 3:8 3:8 | 3:q 2:q 2:q 3:q | 2:h 5:h | 3:q 3:q 3:h | 3:q 3:q 3:h | 3:q 5:q 1:qd 2:8 | 3:w | 4:q 4:q 4:qd 4:8 | 4:q 3:q 3:q 3:8 3:8 | 5:q 5:q 4:q 2:q | 1:w" },
  { id: "joy", title: "Joy to the World", mode: "major", meter: "2/4",
    notes: "1':q 7:8d 6:16 | 5:qd 4:8 | 3:q 2:q | 1:qd 5:8 | 6:qd 6:8 | 7:qd 7:8 | 1':qd 1':8 | 1':8 7:8 6:8 5:8 | 5:8d 4:16 3:8 1':8 | 1':8 7:8 6:8 5:8 | 5:8d 4:16 3:8 3:8 | 3:8 3:8 3:8 3:16 4:16 | 5:qd 4:16 3:16 | 2:8 2:8 2:8 2:16 3:16 | 4:qd 3:16 2:16 | 1:8 1':q 6:8 | 5:8d 4:16 3:8 4:8 | 3:q 2:q | 1:h" },
  { id: "lou", title: "Skip to My Lou", mode: "major", meter: "4/4",
    notes: "3:q 3:q 1:q 1:q | 3:q 3:8 3:8 5:h | 2:q 2:q 7,:q 7,:q | 2:q 2:8 2:8 4:h | 3:q 3:q 1:q 1:q | 3:q 3:8 3:8 5:h | 2:q 3:8 4:8 3:q 2:q | 1:h 1:h" },
  { id: "row", title: "Row, Row, Row Your Boat", mode: "major", meter: "6/8",
    notes: "1:qd 1:qd | 1:q 2:8 3:qd | 3:q 2:8 3:q 4:8 | 5:hd | 1':8 1':8 1':8 5:8 5:8 5:8 | 3:8 3:8 3:8 1:8 1:8 1:8 | 5:q 4:8 3:q 2:8 | 1:hd" },
  { id: "greensleeves", title: "Greensleeves (first part)", mode: "minor", meter: "6/8",
    notes: "1:8 | b3:q 4:8 5:8d 6:16 5:8 | 4:q 2:8 b7,:8d 1:16 2:8 | b3:q 1:8 1:8d 7,:16 1:8 | 2:q 7,:8 5,:q 1:8 | b3:q 4:8 5:8d 6:16 5:8 | 4:q 2:8 b7,:8d 1:16 2:8 | b3:8d 2:16 1:8 7,:8d 6,:16 7,:8 | 1:qd 1:qd" },
  { id: "sailor", title: "Drunken Sailor (Dorian)", mode: "minor", meter: "2/4",
    notes: "5:8 5:16 5:16 5:8 5:16 5:16 | 5:8 1:8 b3:8 5:8 | 4:8 4:16 4:16 4:8 4:16 4:16 | 4:8 b7,:8 2:8 4:8 | 5:8 5:16 5:16 5:8 5:16 5:16 | 5:8 6:8 b7:8 1':8 | b7:8 5:8 4:8 2:8 | 1:q 1:q" }
].map(tune => ({
  ...tune,
  bars: tune.notes.split(" | ").map(bar => bar.split(" ").map(text => {
    const [name, duration] = text.split(":");
    const octave = name.endsWith("'") ? 1 : name.endsWith(",") ? -1 : 0;
    return { ...parseDuration(duration), degree: name.replace(/[',]/, ""), octave };
  }))
}));

// Places a tune on a tonic, in the octave that suits the range best.
// overflow is how many semitones it goes outside that range.
function placeTune(tune, tonicName, low, high) {
  let best = null;
  for (let octave = 1; octave <= 6; octave++) {
    const tonic = parsePitch(tonicName + octave);
    const bars = tune.bars.map(bar => bar.map(note => {
      const pitch = degreePitch(tonic, note.degree, note.octave);
      return { ...note, pitch, midi: midiOf(pitch) };
    }));
    const midis = bars.flat().map(n => n.midi);
    const bottom = Math.min(...midis);
    const top = Math.max(...midis);
    const overflow = Math.max(0, low - bottom) + Math.max(0, top - high);
    const offCentre = Math.abs((bottom + top) / 2 - (low + high) / 2);
    if (!best || overflow * 100 + offCentre < best.overflow * 100 + best.offCentre) {
      best = { tonic, mode: tune.mode, bars, overflow, offCentre };
    }
  }
  return best;
}
