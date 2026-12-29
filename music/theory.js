/* =========================
   Music theory
   Everything is described with degrees of the major scale ("b3", "#4", "9"),
   so notes keep their correct spelling in every key.

   A pitch is { step, acc }: step counts letter names from C0, acc is the
   number of sharps (or, if negative, flats).
   ========================= */

const LETTERS = "CDEFGAB";
const MAJOR_SEMITONES = [0, 2, 4, 5, 7, 9, 11];

const mod = (n, m) => ((n % m) + m) % m;
const randomInt = (low, high) => low + Math.floor(Math.random() * (high - low + 1));
const pickRandom = items => items[Math.floor(Math.random() * items.length)];

function pickWeighted(items, weightOf) {
  const weights = items.map(weightOf);
  let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll < 0) return items[i];
  }
  return items[items.length - 1];
}

/* ---------- Pitches ---------- */

function naturalMidi(step) {
  return 12 * (Math.floor(step / 7) + 1) + MAJOR_SEMITONES[mod(step, 7)];
}

function midiOf(pitch) {
  return naturalMidi(pitch.step) + pitch.acc;
}

function parsePitch(text) {
  const [, letter, accidental, octave] = text.match(/^([A-G])(b*|#*)(-?\d+)$/);
  return {
    step: Number(octave) * 7 + LETTERS.indexOf(letter),
    acc: accidental.startsWith("b") ? -accidental.length : accidental.length
  };
}

function accidentalText(acc) {
  return acc < 0 ? "b".repeat(-acc) : "#".repeat(acc);
}

function pretty(text) {
  return text.replace(/b/g, "♭").replace(/#/g, "♯");
}

function pitchName(pitch, withOctave = false) {
  const name = LETTERS[mod(pitch.step, 7)] + pretty(accidentalText(pitch.acc));
  return withOctave ? name + Math.floor(pitch.step / 7) : name;
}

/* ---------- Degrees ---------- */

function parseDegree(degree) {
  const [, accidental, number] = degree.match(/^(b*|#*)(\d+)$/);
  return {
    number: Number(number),
    acc: accidental.startsWith("b") ? -accidental.length : accidental.length
  };
}

function degreeSemitones(degree) {
  const { number, acc } = parseDegree(degree);
  return 12 * Math.floor((number - 1) / 7) + MAJOR_SEMITONES[(number - 1) % 7] + acc;
}

// The pitch a given degree above (or, with a negative octave, below) a tonic
function degreePitch(tonic, degree, octave = 0) {
  const step = tonic.step + parseDegree(degree).number - 1 + 7 * octave;
  const midi = midiOf(tonic) + degreeSemitones(degree) + 12 * octave;
  return { step, acc: midi - naturalMidi(step) };
}

/* ---------- Roots and keys ---------- */

const ROOT_NAMES = [["C"], ["C#", "Db"], ["D"], ["D#", "Eb"], ["E"], ["F"], ["F#", "Gb"], ["G"], ["G#", "Ab"], ["A"], ["A#", "Bb"], ["B"]];

// Chooses the root spelling that needs the fewest accidentals for these degrees
function spellRoot(midi, degrees) {
  const octave = Math.floor(midi / 12) - 1;
  const cost = root => degrees.reduce((sum, d) => {
    const acc = Math.abs(degreePitch(root, d).acc);
    return sum + acc * acc;
  }, 0);
  return ROOT_NAMES[mod(midi, 12)]
    .map(name => parsePitch(name + octave))
    .sort((a, b) => cost(a) - cost(b))[0];
}

// [tonic, number of sharps (negative for flats)]
const MAJOR_KEYS = [["C", 0], ["G", 1], ["D", 2], ["A", 3], ["E", 4], ["B", 5], ["F#", 6], ["F", -1], ["Bb", -2], ["Eb", -3], ["Ab", -4], ["Db", -5], ["Gb", -6]];
const MINOR_KEYS = [["A", 0], ["E", 1], ["B", 2], ["F#", 3], ["C#", 4], ["G#", 5], ["D#", 6], ["D", -1], ["G", -2], ["C", -3], ["F", -4], ["Bb", -5], ["Eb", -6]];

const keysFor = mode => (mode === "minor" ? MINOR_KEYS : MAJOR_KEYS);
const keyLabel = (name, mode) => `${pretty(name)} ${mode}`;

/* ---------- Intervals ---------- */

const INTERVALS = [
  { id: "m2", degree: "b2", label: "Minor 2nd" },
  { id: "M2", degree: "2", label: "Major 2nd" },
  { id: "m3", degree: "b3", label: "Minor 3rd" },
  { id: "M3", degree: "3", label: "Major 3rd" },
  { id: "P4", degree: "4", label: "Perfect 4th" },
  { id: "TT", degree: "b5", label: "Tritone" },
  { id: "P5", degree: "5", label: "Perfect 5th" },
  { id: "m6", degree: "b6", label: "Minor 6th" },
  { id: "M6", degree: "6", label: "Major 6th" },
  { id: "m7", degree: "b7", label: "Minor 7th" },
  { id: "M7", degree: "7", label: "Major 7th" },
  { id: "P8", degree: "8", label: "Octave" },
  { id: "m9", degree: "b9", label: "Minor 9th", compound: true },
  { id: "M9", degree: "9", label: "Major 9th", compound: true },
  { id: "m10", degree: "b10", label: "Minor 10th", compound: true },
  { id: "M10", degree: "10", label: "Major 10th", compound: true },
  { id: "P11", degree: "11", label: "Perfect 11th", compound: true },
  { id: "A11", degree: "#11", label: "Augmented 11th", compound: true },
  { id: "P12", degree: "12", label: "Perfect 12th", compound: true },
  { id: "m13", degree: "b13", label: "Minor 13th", compound: true },
  { id: "M13", degree: "13", label: "Major 13th", compound: true },
  { id: "m14", degree: "b14", label: "Minor 14th", compound: true },
  { id: "M14", degree: "14", label: "Major 14th", compound: true },
  { id: "P15", degree: "15", label: "Two octaves", compound: true }
];

/* ---------- Scales ---------- */

const SCALES = [
  { id: "major", label: "Major (Ionian)", group: "Major and minor", degrees: "1 2 3 4 5 6 7" },
  { id: "minor", label: "Natural minor (Aeolian)", group: "Major and minor", degrees: "1 2 b3 4 5 b6 b7" },
  { id: "harmonic", label: "Harmonic minor", group: "Major and minor", degrees: "1 2 b3 4 5 b6 7" },
  { id: "melodic", label: "Melodic minor (ascending form)", group: "Major and minor", degrees: "1 2 b3 4 5 6 7" },
  { id: "dorian", label: "Dorian", group: "Modes", degrees: "1 2 b3 4 5 6 b7" },
  { id: "phrygian", label: "Phrygian", group: "Modes", degrees: "1 b2 b3 4 5 b6 b7" },
  { id: "lydian", label: "Lydian", group: "Modes", degrees: "1 2 3 #4 5 6 7" },
  { id: "mixolydian", label: "Mixolydian", group: "Modes", degrees: "1 2 3 4 5 6 b7" },
  { id: "locrian", label: "Locrian", group: "Modes", degrees: "1 b2 b3 4 b5 b6 b7" },
  { id: "majorPent", label: "Major pentatonic", group: "Pentatonic and blues", degrees: "1 2 3 5 6" },
  { id: "minorPent", label: "Minor pentatonic", group: "Pentatonic and blues", degrees: "1 b3 4 5 b7" },
  { id: "blues", label: "Blues", group: "Pentatonic and blues", degrees: "1 b3 4 b5 5 b7" },
  { id: "wholeTone", label: "Whole tone", group: "Symmetric and altered", degrees: "1 2 3 #4 #5 b7" },
  { id: "dimWH", label: "Diminished (whole–half)", group: "Symmetric and altered", degrees: "1 2 b3 4 b5 b6 6 7" },
  { id: "dimHW", label: "Diminished (half–whole)", group: "Symmetric and altered", degrees: "1 b2 b3 3 #4 5 6 b7" },
  { id: "phrygianDom", label: "Phrygian dominant", group: "Symmetric and altered", degrees: "1 b2 3 4 5 b6 b7" },
  { id: "lydianDom", label: "Lydian dominant", group: "Symmetric and altered", degrees: "1 2 3 #4 5 6 b7" },
  { id: "altered", label: "Altered", group: "Symmetric and altered", degrees: "1 b2 b3 b4 b5 b6 b7" }
].map(scale => ({ ...scale, degrees: scale.degrees.split(" ") }));

/* ---------- Chords ---------- */

const CHORDS = [
  { id: "maj", label: "Major", group: "Triads", degrees: "1 3 5" },
  { id: "min", label: "Minor", group: "Triads", degrees: "1 b3 5" },
  { id: "dim", label: "Diminished", group: "Triads", degrees: "1 b3 b5" },
  { id: "aug", label: "Augmented", group: "Triads", degrees: "1 3 #5" },
  { id: "sus2", label: "sus2", group: "Sus, 6th and add", degrees: "1 2 5" },
  { id: "sus4", label: "sus4", group: "Sus, 6th and add", degrees: "1 4 5" },
  { id: "add9", label: "add9", group: "Sus, 6th and add", degrees: "1 3 5 9" },
  { id: "madd9", label: "m(add9)", group: "Sus, 6th and add", degrees: "1 b3 5 9" },
  { id: "6", label: "6", group: "Sus, 6th and add", degrees: "1 3 5 6" },
  { id: "m6", label: "m6", group: "Sus, 6th and add", degrees: "1 b3 5 6" },
  { id: "maj7", label: "maj7", group: "7ths", degrees: "1 3 5 7" },
  { id: "7", label: "7 (dominant)", group: "7ths", degrees: "1 3 5 b7" },
  { id: "m7", label: "m7", group: "7ths", degrees: "1 b3 5 b7" },
  { id: "m7b5", label: "m7♭5 (ø)", group: "7ths", degrees: "1 b3 b5 b7" },
  { id: "dim7", label: "dim7", group: "7ths", degrees: "1 b3 b5 bb7" },
  { id: "mMaj7", label: "m(maj7)", group: "7ths", degrees: "1 b3 5 7" },
  { id: "7sus4", label: "7sus4", group: "7ths", degrees: "1 4 5 b7" },
  { id: "maj9", label: "maj9", group: "Extensions", degrees: "1 3 5 7 9" },
  { id: "9", label: "9", group: "Extensions", degrees: "1 3 5 b7 9" },
  { id: "m9", label: "m9", group: "Extensions", degrees: "1 b3 5 b7 9" },
  { id: "69", label: "6/9", group: "Extensions", degrees: "1 3 5 6 9" },
  { id: "m11", label: "m11", group: "Extensions", degrees: "1 b3 5 b7 9 11" },
  { id: "13", label: "13", group: "Extensions", degrees: "1 3 5 b7 9 13" },
  { id: "maj7#11", label: "maj7♯11", group: "Extensions", degrees: "1 3 5 7 9 #11" },
  { id: "7b5", label: "7♭5", group: "Altered dominants", degrees: "1 3 b5 b7" },
  { id: "7#5", label: "7♯5", group: "Altered dominants", degrees: "1 3 #5 b7" },
  { id: "7b9", label: "7♭9", group: "Altered dominants", degrees: "1 3 5 b7 b9" },
  { id: "7#9", label: "7♯9", group: "Altered dominants", degrees: "1 3 5 b7 #9" },
  { id: "9#11", label: "9♯11", group: "Altered dominants", degrees: "1 3 5 b7 9 #11" },
  { id: "7#5#9", label: "7♯5♯9 (alt)", group: "Altered dominants", degrees: "1 3 #5 b7 #9" }
].map(chord => ({ ...chord, degrees: chord.degrees.split(" ") }));

/* ---------- Solfège ---------- */

const SYLLABLES = {
  "1": "do", "#1": "di", "b2": "ra", "2": "re", "#2": "ri", "b3": "me", "3": "mi",
  "4": "fa", "#4": "fi", "b5": "se", "5": "sol", "#5": "si", "b6": "le", "6": "la",
  "#6": "li", "b7": "te", "7": "ti"
};

// La-based minor names notes from the relative major, whose tonic is this key's b3
const LA_BASED = {
  "1": "6", "#1": "#6", "b2": "b7", "2": "7", "b3": "1", "3": "#1", "4": "2",
  "#4": "#2", "b5": "b3", "5": "3", "b6": "4", "6": "#4", "b7": "5", "7": "#5"
};

function syllable(degree, mode, minorSystem) {
  const name = mode === "minor" && minorSystem === "la" ? LA_BASED[degree] : degree;
  return SYLLABLES[name] || "";
}

// labels: "both", "solfege" or "numbers"
function degreeLabel(degree, mode, { labels, minorSystem }) {
  const name = syllable(degree, mode, minorSystem);
  if (labels === "numbers" || !name) return pretty(degree);
  if (labels === "solfege") return name;
  return `${name} ${pretty(degree)}`;
}

const SCALE_DEGREES = {
  major: ["1", "2", "3", "4", "5", "6", "7"],
  minor: ["1", "2", "b3", "4", "5", "b6", "b7"]
};

const CHROMATIC_UP = ["1", "#1", "2", "#2", "3", "4", "#4", "5", "#5", "6", "#6", "7"];
const CHROMATIC_DOWN = ["1", "b2", "2", "b3", "3", "4", "b5", "5", "b6", "6", "b7", "7"];

// Spells a semitone above the tonic: scale notes as themselves, others raised
// when the melody goes on upwards and lowered when it goes down.
function spellSemitone(semitone, mode, goingUp) {
  const inScale = SCALE_DEGREES[mode].find(d => degreeSemitones(d) === semitone);
  if (inScale) return inScale;
  const raised = CHROMATIC_UP[semitone];
  // e.g. #5 and #2 have no la-based name, and are really b6 and b3 in minor
  if (mode === "minor" && !LA_BASED[raised]) return CHROMATIC_DOWN[semitone];
  return goingUp ? raised : CHROMATIC_DOWN[semitone];
}
