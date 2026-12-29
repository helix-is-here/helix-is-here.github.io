/* =========================
   Sight Reading
   ========================= */

const SETTINGS_KEY = "sightReading.settings.v1";
const TALLY_KEY = "sightReading.tally.v1";

const RANGES = [
  { id: "soprano", label: "Voice: soprano", low: "C4", high: "G5", clef: "treble" },
  { id: "alto", label: "Voice: alto", low: "G3", high: "C5", clef: "treble" },
  { id: "tenor", label: "Voice: tenor", low: "C3", high: "G4", clef: "treble8vb" },
  { id: "bass", label: "Voice: baritone or bass", low: "G2", high: "C4", clef: "bass" },
  { id: "right", label: "Piano: right hand", low: "C4", high: "A5", clef: "treble" },
  { id: "left", label: "Piano: left hand", low: "E2", high: "C4", clef: "bass" },
  { id: "custom", label: "Choose my own" }
];

const NATURALS = [2, 3, 4, 5].flatMap(octave => [...LETTERS].map(letter => letter + octave)).concat("C6");
const noteOptions = NATURALS.map(id => ({ id, label: id }));

const KEYS = ["major", "minor"].flatMap(mode =>
  keysFor(mode).map(([name, count]) => ({ id: `${name} ${mode}`, name, mode, count, label: keyLabel(name, mode) })));

const FIELDS = [
  { id: "source", type: "select", legend: "Music", label: "Source", default: "generated", options: [
    { id: "generated", label: "Generated melodies" },
    { id: "tunes", label: "Real tunes, at random" },
    ...TUNES.map(t => ({ id: t.id, label: t.title }))
  ] },
  { id: "range", type: "select", legend: "Voice or Instrument", label: "Range", default: "alto", options: RANGES },
  { id: "low", type: "select", legend: "Voice or Instrument", label: "Lowest note", default: "A3", options: noteOptions },
  { id: "high", type: "select", legend: "Voice or Instrument", label: "Highest note", default: "D5", options: noteOptions },
  { id: "clef", type: "select", legend: "Voice or Instrument", label: "Clef", default: "auto", options: [
    { id: "auto", label: "To suit the range" }, { id: "treble", label: "Treble" },
    { id: "treble8vb", label: "Treble, octave lower" }, { id: "bass", label: "Bass" }] },
  { id: "key", type: "select", legend: "Key", label: "Key", default: "random",
    options: [{ id: "random", label: "Random" }, ...KEYS] },
  { id: "mode", type: "select", legend: "Key", label: "Random keys", default: "both",
    options: [{ id: "both", label: "Major and minor" }, { id: "major", label: "Major" }, { id: "minor", label: "Minor" }] },
  { id: "accidentals", type: "range", legend: "Key", label: "Most sharps or flats", min: 0, max: 6, default: 2 },
  { id: "bars", type: "select", legend: "Melody", label: "Length", default: "4",
    options: ["2", "4", "8", "12"].map(id => ({ id, label: `${id} bars` })) },
  { id: "maxLeap", type: "select", legend: "Melody", label: "Largest leap", default: "2",
    options: [["1", "2nd (steps only)"], ["2", "3rd"], ["3", "4th"], ["4", "5th"], ["5", "6th"], ["7", "Octave"]].map(([id, label]) => ({ id, label })) },
  { id: "chromatic", type: "toggle", legend: "Melody", label: "Include chromatic notes", default: false },
  { id: "meter", type: "select", legend: "Rhythm", label: "Time signature", default: "4/4",
    options: [...Object.keys(METERS), "random"].map(id => ({ id, label: id === "random" ? "Random" : id })) },
  { id: "rhythms", type: "checks", legend: "Rhythm", default: ["long", "quarter", "eighth"], options: RHYTHM_GROUPS },
  { id: "tempo", type: "range", legend: "Playback", label: "Tempo", min: 40, max: 160, step: 5, default: 80 },
  { id: "countIn", type: "toggle", legend: "Playback", label: "Count in before playing", default: true },
  { id: "metronome", type: "toggle", legend: "Playback", label: "Metronome", default: false },
  { id: "showNames", type: "toggle", legend: "Note Names", label: "Show names under the notes", default: false }
];

const GENERATED_ONLY = ["bars", "maxLeap", "chromatic", "meter", "rhythms"];
const KEEPS_MELODY = ["tempo", "countIn", "metronome", "showNames", "clef"];

const settings = readSettings(FIELDS, loadStored(SETTINGS_KEY, {}));
const tally = { got: 0, total: 0, ...loadStored(TALLY_KEY, {}) };
let current = null; // the melody on screen
let noteElements = [];
let playingButton = null;

const $ = id => document.getElementById(id);

/* =========================
   Making melodies
   ========================= */

function rangeMidis() {
  const preset = RANGES.find(r => r.id === settings.range);
  const low = midiOf(parsePitch(preset.low || settings.low));
  const high = midiOf(parsePitch(preset.high || settings.high));
  // melodies need at least an octave to work with
  return { low, high: Math.max(high, low + 12), widened: high < low + 12 };
}

function clefFor({ low, high }) {
  if (settings.clef !== "auto") return settings.clef;
  const preset = RANGES.find(r => r.id === settings.range);
  return preset.clef || ((low + high) / 2 >= 59 ? "treble" : "bass");
}

function availableKeys(mode) {
  const chosen = KEYS.find(k => k.id === settings.key);
  if (chosen && (!mode || chosen.mode === mode)) return [chosen];
  // a tune in the other mode can't use the chosen key, so allow any easy one
  return KEYS.filter(k =>
    k.count >= -settings.accidentals && k.count <= settings.accidentals &&
    (mode ? k.mode === mode : settings.mode === "both" || k.mode === settings.mode));
}

const FINAL_NOTES = { "2/4": "h", "3/4": "hd", "4/4": "w", "6/8": "hd" };

function makeGenerated(range) {
  const key = pickRandom(availableKeys());
  const meter = settings.meter === "random" ? pickRandom(Object.keys(METERS)) : settings.meter;
  const cells = cellsFor(meter, settings.rhythms);
  const rhythmBars = Array.from({ length: Number(settings.bars) - 1 }, () => {
    let bar;
    do {
      bar = randomBar(meter, cells);
    } while (isSilent(bar));
    return bar.flatMap(cell => cell.notes);
  });
  rhythmBars.push([parseDuration(FINAL_NOTES[meter])]);
  const melody = generateMelody({
    tonic: parsePitch(key.name + "4"), mode: key.mode, ...range,
    maxLeap: Number(settings.maxLeap), rhythmBars, chromatic: settings.chromatic
  });
  return { ...melody, key, meter, title: key.label, overflow: 0 };
}

function makeTune(range) {
  const others = TUNES.filter(t => t.id !== current?.tuneId);
  const tune = TUNES.find(t => t.id === settings.source) || pickRandom(others);
  const placed = availableKeys(tune.mode).map(key => ({ key, ...placeTune(tune, key.name, range.low, range.high) }));
  const best = Math.min(...placed.map(p => p.overflow));
  const choice = pickRandom(placed.filter(p => p.overflow === best));
  return { ...choice, tuneId: tune.id, meter: tune.meter, title: `${tune.title}, ${choice.key.label}` };
}

function newMelody() {
  stopPlaying();
  const range = rangeMidis();
  current = settings.source === "generated" ? makeGenerated(range) : makeTune(range);
  const warning = $("range-warning");
  warning.hidden = !(current.overflow || range.widened);
  warning.textContent = current.overflow
    ? "This tune goes outside your range in the keys you've allowed."
    : "Your range is less than an octave, so some notes go above it.";
  render();
}

/* =========================
   Rendering
   ========================= */

function render() {
  $("melody-title").textContent = current.title;
  const bars = current.bars.map(bar => bar.map(note => ({
    ...note,
    label: settings.showNames && !note.rest ? degreeLabel(note.degree, current.mode, naming) : undefined
  })));
  noteElements = drawScore($("score"), {
    clef: clefFor(rangeMidis()), keyName: current.key.name, mode: current.mode, meter: current.meter, bars
  });
}

function renderTally() {
  $("tally").textContent = tally.total ? `${tally.got} of ${tally.total} right` : "";
}

function renderSettings() {
  const fields = [...FIELDS, ...NAMING_FIELDS].filter(field => {
    if (["low", "high"].includes(field.id)) return settings.range === "custom";
    if (GENERATED_ONLY.includes(field.id)) return settings.source === "generated";
    if (["mode", "accidentals"].includes(field.id)) return settings.key === "random";
    return true;
  });
  const values = new Proxy({}, {
    get: (_, id) => (id in naming ? naming[id] : settings[id]),
    set(_, id, value) {
      (id in naming ? naming : settings)[id] = value;
      return true;
    }
  });
  buildSettings($("settings"), fields, values, onSettingChanged);
}

function onSettingChanged(id) {
  if (id in naming) {
    store(NAMING_KEY, naming);
    if (!playingButton) render();
    return;
  }
  store(SETTINGS_KEY, settings);
  if (["source", "range", "key"].includes(id)) renderSettings();
  if (!KEEPS_MELODY.includes(id)) {
    newMelody();
  } else {
    stopPlaying();
    render();
  }
}

/* =========================
   Playback
   ========================= */

const PLAY_LABELS = { "play-button": "Play", "metronome-button": "Count me in" };

function highlight(index) {
  noteElements.forEach((element, i) => element?.classList.toggle("now-playing", i === index));
}

function stopPlaying() {
  stopSound();
  highlight(-1);
  if (playingButton) $(playingButton).textContent = PLAY_LABELS[playingButton];
  playingButton = null;
}

async function play(events, buttonId = null) {
  stopPlaying();
  playingButton = buttonId;
  if (buttonId) $(buttonId).textContent = "Stop";
  const status = $("sound-status");
  if (!Sound.samples) status.textContent = "Loading piano…";
  try {
    if (await playEvents(events, () => { status.textContent = ""; })) stopPlaying();
  } catch {
    status.textContent = "The sound couldn't load. Check your connection and try again.";
    stopPlaying();
  }
}

// One bar of clicks, plus the empty part of the bar before a pickup
function performance({ withNotes, countIn, metronome }) {
  const perTick = tickLength(settings.tempo, current.meter);
  const { barTicks } = METERS[current.meter];
  const firstBar = barsTicks([current.bars[0]]);
  const pickupOffset = barTicks - firstBar; // 0 when the first bar is full
  const introTicks = countIn ? barTicks + pickupOffset : 0;
  const intro = countIn ? clickEvents(introTicks, perTick, current.meter) : [];
  const clicks = metronome ? clickEvents(barsTicks(current.bars), perTick, current.meter, pickupOffset) : [];
  const notes = withNotes ? melodyEvents(current.bars, perTick, highlight) : [];
  return [...intro, ...shiftEvents([...clicks, ...notes], introTicks * perTick)];
}

function togglePlay() {
  if (playingButton === "play-button") return stopPlaying();
  play(performance({ withNotes: true, countIn: settings.countIn, metronome: settings.metronome }), "play-button");
}

function toggleCountIn() {
  if (playingButton === "metronome-button") return stopPlaying();
  play(performance({ withNotes: false, countIn: true, metronome: true }), "metronome-button");
}

const playStartingNote = () => play(block([melodyNotes(current)[0].midi], 1.5));
const playKey = () => play(cadenceEvents(midiOf(current.tonic), current.mode));

/* =========================
   Event Handlers
   ========================= */

function recordResult(gotIt) {
  tally.total++;
  if (gotIt) tally.got++;
  store(TALLY_KEY, tally);
  renderTally();
  newMelody();
}

$("play-button").addEventListener("click", togglePlay);
$("metronome-button").addEventListener("click", toggleCountIn);
$("start-note-button").addEventListener("click", playStartingNote);
$("key-button").addEventListener("click", playKey);
$("got-it-button").addEventListener("click", () => recordResult(true));
$("missed-button").addEventListener("click", () => recordResult(false));
$("next-button").addEventListener("click", newMelody);

// so Space plays the melody instead of pressing the last clicked button again
document.addEventListener("click", event => {
  if (event.detail > 0) event.target.closest?.("button")?.blur();
});

document.addEventListener("keydown", event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  if (event.target.closest("input, select, textarea")) return;
  const key = event.key.toLowerCase();
  if (key === " " && !event.target.closest("button, a, summary")) {
    event.preventDefault();
    togglePlay();
  } else if (key === "g") playStartingNote();
  else if (key === "c") toggleCountIn();
  else if (key === "n") newMelody();
});

let resizeTimer = null;
let lastWidth = window.innerWidth;
window.addEventListener("resize", () => {
  if (window.innerWidth === lastWidth) return; // phone toolbars change only the height
  lastWidth = window.innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(render, 150);
});

/* =========================
   Initialisation
   ========================= */

renderSettings();
renderTally();
newMelody();
