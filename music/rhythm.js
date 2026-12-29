/* =========================
   Rhythm
   Lengths are in ticks, 12 to a quarter note. Bars are built from cells:
   short patterns that fill one or more beats.
   ========================= */

const METERS = {
  "2/4": { beats: 2, beatTicks: 12, barTicks: 24, type: "simple" },
  "3/4": { beats: 3, beatTicks: 12, barTicks: 36, type: "simple" },
  "4/4": { beats: 4, beatTicks: 12, barTicks: 48, type: "simple" },
  "6/8": { beats: 2, beatTicks: 18, barTicks: 36, type: "compound" }
};

const TICKS = { w: 48, hd: 36, h: 24, qd: 18, q: 12, "8d": 9, "8": 6, "16": 3 };

// "8t" is a triplet eighth; a trailing "r" is a rest
function parseDuration(text) {
  const rest = text.endsWith("r");
  const base = rest ? text.slice(0, -1) : text;
  if (base === "8t") return { dur: "8", dots: 0, ticks: 4, triplet: true, rest };
  return { dur: base.replace("d", ""), dots: base.endsWith("d") ? 1 : 0, ticks: TICKS[base], triplet: false, rest };
}

const RHYTHM_GROUPS = [
  { id: "long", label: "Half and whole notes" },
  { id: "quarter", label: "Quarter notes" },
  { id: "eighth", label: "Eighth notes" },
  { id: "dotted", label: "Dotted rhythms" },
  { id: "sixteenth", label: "Sixteenth notes" },
  { id: "triplet", label: "Triplets" },
  { id: "syncopated", label: "Syncopation" },
  { id: "rest", label: "Rests" }
];

const CELLS = [
  { id: "w", group: "long", type: "simple", notes: "w" },
  { id: "hd", group: "long", type: "simple", notes: "hd" },
  { id: "h", group: "long", type: "simple", notes: "h" },
  { id: "q", group: "quarter", type: "simple", notes: "q" },
  { id: "8-8", group: "eighth", type: "simple", notes: "8 8" },
  { id: "qd-8", group: "dotted", type: "simple", notes: "qd 8" },
  { id: "8d-16", group: "dotted", type: "simple", notes: "8d 16" },
  { id: "16x4", group: "sixteenth", type: "simple", notes: "16 16 16 16" },
  { id: "8-16-16", group: "sixteenth", type: "simple", notes: "8 16 16" },
  { id: "16-16-8", group: "sixteenth", type: "simple", notes: "16 16 8" },
  { id: "trip", group: "triplet", type: "simple", notes: "8t 8t 8t" },
  { id: "8-q-8", group: "syncopated", type: "simple", notes: "8 q 8" },
  { id: "16-8-16", group: "syncopated", type: "simple", notes: "16 8 16" },
  { id: "qr", group: "rest", type: "simple", notes: "qr" },
  { id: "8r-8", group: "rest", type: "simple", notes: "8r 8" },

  { id: "c-hd", group: "long", type: "compound", notes: "hd" },
  { id: "c-qd", group: "quarter", type: "compound", notes: "qd" },
  { id: "c-q-8", group: "quarter", type: "compound", notes: "q 8" },
  { id: "c-8x3", group: "eighth", type: "compound", notes: "8 8 8" },
  { id: "c-8d-16-8", group: "dotted", type: "compound", notes: "8d 16 8" },
  { id: "c-8-16-16-8", group: "sixteenth", type: "compound", notes: "8 16 16 8" },
  { id: "c-8-q", group: "syncopated", type: "compound", notes: "8 q" },
  { id: "c-q-8r", group: "rest", type: "compound", notes: "q 8r" },
  { id: "c-8r-8-8", group: "rest", type: "compound", notes: "8r 8 8" }
].map(cell => {
  const notes = cell.notes.split(" ").map(parseDuration);
  return { ...cell, notes, ticks: notes.reduce((sum, n) => sum + n.ticks, 0) };
});

const cellById = id => CELLS.find(cell => cell.id === id);

function cellsFor(meterName, groups) {
  const meter = METERS[meterName];
  const cells = CELLS.filter(c =>
    c.type === meter.type && c.ticks <= meter.barTicks && groups.includes(c.group));
  // there must always be something that fits a single beat
  return cells.some(c => c.ticks === meter.beatTicks)
    ? cells
    : [...cells, cellById(meter.type === "simple" ? "q" : "c-qd")];
}

// Whether a cell may start at this point in the bar
function cellFits(cell, position, meterName) {
  const meter = METERS[meterName];
  if (position + cell.ticks > meter.barTicks) return false;
  // in 4/4, two-beat patterns other than a plain half note don't hide beat 3
  return !(meterName === "4/4" && cell.ticks === 24 && cell.id !== "h" && position === 12);
}

function randomBar(meterName, cells, weightOf = () => 1) {
  const bar = [];
  let position = 0;
  while (position < METERS[meterName].barTicks) {
    const fitting = cells.filter(c => cellFits(c, position, meterName));
    const cell = pickWeighted(fitting, c => weightOf(c) / (c.ticks >= 36 ? 3 : 1));
    bar.push(cell);
    position += cell.ticks;
  }
  return bar;
}

const isSilent = cells => cells.every(c => c.notes.every(n => n.rest));
