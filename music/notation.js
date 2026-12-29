/* =========================
   Notation (drawn with VexFlow)
   A score is { clef, keyName, mode, meter, bars }. Each bar is a list of notes:
   { dur, dots, ticks, triplet, rest, pitch, label?, color? }
   ========================= */

// "treble8vb" is a treble clef that sounds an octave lower, as tenors read
const CLEFS = {
  treble: { vex: "treble", rest: "b/4", octaves: 0 },
  treble8vb: { vex: "treble", rest: "b/4", octaves: 1, annotation: "8vb" },
  bass: { vex: "bass", rest: "d/3", octaves: 0 }
};

function vexKey(pitch, octaves = 0) {
  return `${LETTERS[mod(pitch.step, 7)].toLowerCase()}${accidentalText(pitch.acc)}/${Math.floor(pitch.step / 7) + octaves}`;
}

function toStaveNote(note, clef) {
  const { Flow } = Vex;
  const pitches = note.pitches || [note.pitch];
  const staveNote = new Flow.StaveNote({
    clef: clef.vex,
    keys: note.rest ? [clef.rest] : pitches.map(p => vexKey(p, clef.octaves)),
    duration: note.dur + (note.rest ? "r" : ""),
    dots: note.dots || 0,
    auto_stem: !note.rest
  });
  if (note.dots) Flow.Dot.buildAndAttach([staveNote], { all: true });
  if (note.color) staveNote.setStyle({ fillStyle: note.color, strokeStyle: note.color });
  return staveNote;
}

function triplets(notes, staveNotes) {
  const result = [];
  for (let i = 0; i < notes.length; i++) {
    if (!notes[i].triplet) continue;
    result.push(new Vex.Flow.Tuplet(staveNotes.slice(i, i + 3)));
    i += 2;
  }
  return result;
}

// Draws into the element and returns the SVG group of every note, in order
function drawScore(element, score) {
  const { Flow } = Vex;
  element.innerHTML = "";
  const clef = CLEFS[score.clef];
  const meter = METERS[score.meter];
  const keySpec = score.keyName ? score.keyName + (score.mode === "minor" ? "m" : "") : "C";
  const keySize = Math.abs((keysFor(score.mode).find(k => k[0] === score.keyName) || [0, 0])[1]);
  const hasLabels = score.bars.some(bar => bar.some(n => n.label));

  const width = Math.max(260, element.clientWidth);
  const headWidth = 50 + keySize * 11;
  const barWidths = score.bars.map(bar =>
    Math.max(70, 30 + bar.reduce((sum, n) => sum + (hasLabels ? 40 : 30) + (n.dots ? 6 : 0), 0)));

  // break into lines, then stretch each line to the full width
  const lines = [];
  let used = Infinity;
  barWidths.forEach((barWidth, i) => {
    if (used + barWidth > width - 20) {
      lines.push([]);
      used = headWidth + (lines.length === 1 && meter ? 30 : 0);
    }
    lines[lines.length - 1].push(i);
    used += barWidth;
  });

  const lineHeight = hasLabels ? 165 : 130;
  const renderer = new Flow.Renderer(element, Flow.Renderer.Backends.SVG);
  renderer.resize(width, lines.length * lineHeight + 20);
  const context = renderer.getContext();
  const drawn = [];

  lines.forEach((bars, lineIndex) => {
    const head = headWidth + (lineIndex === 0 && meter ? 30 : 0);
    const natural = bars.reduce((sum, i) => sum + barWidths[i], 0);
    const available = width - 20 - head;
    const isShortLastLine = lineIndex === lines.length - 1 && natural < available * 0.6;
    const scale = isShortLastLine ? Math.min(1.4, available / natural) : available / natural;
    const y = lineIndex * lineHeight + 20;
    let x = 10;

    bars.forEach((barIndex, position) => {
      const barWidth = barWidths[barIndex] * scale + (position === 0 ? head : 0);
      const stave = new Flow.Stave(x, y, barWidth);
      if (position === 0) {
        stave.addClef(clef.vex, "default", clef.annotation);
        if (keySize) stave.addKeySignature(keySpec);
        if (lineIndex === 0 && meter) stave.addTimeSignature(score.meter);
      }
      if (barIndex === score.bars.length - 1) stave.setEndBarType(Flow.Barline.type.END);
      stave.setContext(context).draw();
      x += barWidth;

      const notes = score.bars[barIndex];
      if (!notes.length) return;
      const staveNotes = notes.map(n => toStaveNote(n, clef));
      const tuplets = triplets(notes, staveNotes);
      const beams = Flow.Beam.generateBeams(staveNotes, {
        groups: [meter?.type === "compound" ? new Flow.Fraction(3, 8) : new Flow.Fraction(1, 4)]
      });
      const voice = new Flow.Voice({ num_beats: 4, beat_value: 4 }).setStrict(false).addTickables(staveNotes);
      Flow.Accidental.applyAccidentals([voice], keySpec);
      const room = stave.getX() + barWidth - stave.getNoteStartX() - 15;
      new Flow.Formatter().joinVoices([voice]).format([voice], Math.max(20, room));
      voice.draw(context, stave);
      beams.forEach(beam => beam.setContext(context).draw());
      tuplets.forEach(tuplet => tuplet.setContext(context).draw());

      staveNotes.forEach((staveNote, i) => {
        drawn.push(staveNote.getSVGElement());
        if (!notes[i].label) return;
        const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
        text.setAttribute("x", staveNote.getAbsoluteX() + 6);
        text.setAttribute("y", y + 142);
        text.setAttribute("class", "note-label");
        text.textContent = notes[i].label;
        element.querySelector("svg").appendChild(text);
      });
    });
  });

  return drawn;
}

// A small picture of a rhythm pattern, for buttons
function drawCell(element, cell) {
  const { Flow } = Vex;
  const width = 26 + cell.notes.length * 22;
  const renderer = new Flow.Renderer(element, Flow.Renderer.Backends.SVG);
  renderer.resize(width, 62);
  const context = renderer.getContext();
  const stave = new Flow.Stave(0, -28, width, { num_lines: 0 });
  stave.setContext(context);
  const notes = cell.notes.map(n => {
    const note = toStaveNote({ ...n, pitch: parsePitch("A4") }, CLEFS.treble);
    if (!n.rest) note.setStemDirection(1);
    return note;
  });
  const tuplets = triplets(cell.notes, notes);
  const beams = Flow.Beam.generateBeams(notes, {
    groups: [cell.type === "compound" ? new Flow.Fraction(3, 8) : new Flow.Fraction(1, 4)],
    stem_direction: 1
  });
  const voice = new Flow.Voice({ num_beats: 4, beat_value: 4 }).setStrict(false).addTickables(notes);
  new Flow.Formatter().joinVoices([voice]).format([voice], width - 26);
  voice.draw(context, stave);
  beams.forEach(beam => beam.setContext(context).draw());
  tuplets.forEach(tuplet => tuplet.setContext(context).draw());
}
