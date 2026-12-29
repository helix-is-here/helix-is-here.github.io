/* =========================
   Melodies
   A melody is { tonic, mode, bars }, where every note has a rhythm plus
   { degree, octave, pitch, midi } unless it is a rest.
   ========================= */

// Scale positions of the chord behind each bar
const BAR_CHORDS = { I: [0, 2, 4], ii: [1, 3, 5], IV: [3, 5, 0], V: [4, 6, 1], vi: [5, 0, 2] };

function scaleNotesInRange(tonic, mode, low, high) {
  const notes = [];
  for (let octave = -5; octave <= 5; octave++) {
    SCALE_DEGREES[mode].forEach((degree, i) => {
      const pitch = degreePitch(tonic, degree, octave);
      const midi = midiOf(pitch);
      if (midi >= low && midi <= high) notes.push({ index: octave * 7 + i, degree, octave, pitch, midi });
    });
  }
  return notes;
}

function withDegree(note, tonic, degree) {
  const pitch = degreePitch(tonic, degree, note.octave);
  return { ...note, degree, pitch, midi: midiOf(pitch) };
}

const shiftDegree = (degree, by) => {
  const { number, acc } = parseDegree(degree);
  return accidentalText(acc + by) + number;
};

// rhythmBars: bars of notes from CELLS. maxLeap: 1 is a 2nd, 2 is a 3rd...
// The range must cover at least an octave.
function generateMelody({ tonic, mode, low, high, maxLeap, rhythmBars, chromatic = false }) {
  const scale = scaleNotesInRange(tonic, mode, low, high);
  const tonics = scale.filter(n => mod(n.index, 7) === 0);
  const middle = (scale[0].index + scale[scale.length - 1].index) / 2;
  const barCount = rhythmBars.length;

  const slots = [];
  rhythmBars.forEach((bar, barIndex) => {
    let chord = pickRandom(Object.keys(BAR_CHORDS));
    if (barIndex === 0 || barIndex === barCount - 1) chord = "I";
    else if (barIndex === barCount - 2) chord = "V";
    let position = 0;
    bar.forEach(rhythm => {
      if (!rhythm.rest) slots.push({ chord, strong: position % 12 === 0 || rhythm.ticks >= 18 });
      position += rhythm.ticks;
    });
  });

  const line = [];
  slots.forEach((slot, i) => {
    const previous = line[i - 1];
    const before = line[i - 2];
    const remaining = slots.length - 1 - i;
    // always leave enough notes to get home to the tonic
    const canFinish = n => Math.min(...tonics.map(t => Math.abs(t.index - n.index))) <= remaining * maxLeap;
    const reachable = scale.filter(n =>
      canFinish(n) && (!previous || Math.abs(n.index - previous.index) <= maxLeap));

    line.push(pickWeighted(reachable, n => {
      const inChord = BAR_CHORDS[slot.chord].includes(mod(n.index, 7));
      let weight = 1 / (1 + Math.abs(n.index - middle) / 6);
      if (slot.strong && !inChord) weight *= 0.15;
      if (!previous) return inChord ? weight : 0.0001;

      const move = n.index - previous.index;
      weight *= [0.7, 5, 2.4, 1.5, 1.3, 1, 0.6, 0.8][Math.abs(move)] ?? 0.5;
      if (Math.abs(move) > 1 && !inChord) weight *= 0.4;
      if (before) {
        const lastMove = previous.index - before.index;
        // after a leap, melodies tend to turn back by step
        if (Math.abs(lastMove) >= 3 && (Math.sign(move) === Math.sign(lastMove) || Math.abs(move) > 2)) weight *= 0.15;
        if (move === 0 && lastMove === 0) weight *= 0.1;
      }
      return weight;
    }));
  });

  for (let i = 0; i < line.length - 1; i++) {
    const note = line[i];
    const next = line[i + 1];
    // minor keys raise the 7th on the way up to the tonic
    if (mode === "minor" && note.degree === "b7" && next.degree === "1" && next.index > note.index && line[i - 1]?.degree !== "b6") {
      line[i] = withDegree(note, tonic, "7");
    } else if (chromatic && i > 0 && Math.random() < 0.3 && Math.abs(next.midi - note.midi) === 2) {
      const altered = shiftDegree(note.degree, Math.sign(next.midi - note.midi));
      const jump = line[i - 1].midi - note.midi;
      if (syllable(altered, mode, "do") && syllable(altered, mode, "la") && Math.abs(jump) <= 4) {
        line[i] = withDegree(note, tonic, altered);
      }
    }
  }

  let used = 0;
  const bars = rhythmBars.map(bar => bar.map(rhythm => (rhythm.rest ? { ...rhythm } : { ...rhythm, ...line[used++] })));
  return { tonic, mode, bars };
}

const melodyNotes = melody => melody.bars.flat().filter(n => !n.rest);

// secondsPerTick comes from the tempo; onNote gets the index among all notes and rests
function melodyEvents(bars, secondsPerTick, onNote) {
  const events = [];
  let ticks = 0;
  bars.flat().forEach((note, i) => {
    if (!note.rest) {
      events.push({
        time: ticks * secondsPerTick,
        duration: note.ticks * secondsPerTick * 0.95,
        midis: [note.midi],
        onStart: onNote && (() => onNote(i))
      });
    }
    ticks += note.ticks;
  });
  return events;
}

const barsTicks = bars => bars.flat().reduce((sum, n) => sum + n.ticks, 0);

function tickLength(tempo, meterName) {
  return 60 / tempo / METERS[meterName].beatTicks;
}

// Clicks on every beat; offset is where in the bar the first click falls
function clickEvents(ticks, secondsPerTick, meterName, offset = 0) {
  const { beatTicks, barTicks } = METERS[meterName];
  const clicks = [];
  for (let t = 0; t < ticks; t++) {
    const position = (t + offset) % barTicks;
    if (position % beatTicks === 0) {
      clicks.push({ time: t * secondsPerTick, click: position === 0 ? "accent" : "beat" });
    }
  }
  return clicks;
}
