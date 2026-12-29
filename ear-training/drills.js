/* =========================
   Ear training drills
   Every drill has settings and a build() that makes a question. Two kinds:

   choice  one answer from a list of options
   entry   an answer built up one piece at a time, on buttons or a piano

   All answers are plain ids or MIDI note numbers, so another input (such as a
   MIDI keyboard) only needs to call the same functions in app.js.
   ========================= */

const NOTE_COLORS = { correct: "#1d7f45", wrong: "#c62828", waiting: "#b5b5b5" };

const optionsFrom = items => items.map(({ id, label, group }) => ({ id, label, group }));
const choose = (items, ids) => items.filter(item => ids.includes(item.id));

const MODE_FIELD = {
  id: "mode", type: "radio", legend: "Key", default: "major",
  options: [{ id: "major", label: "Major" }, { id: "minor", label: "Minor" }, { id: "both", label: "Both" }]
};
const NEW_KEY_FIELD = { id: "newKey", type: "toggle", legend: "Key", label: "New key every question", default: true };

const pickMode = settings => (settings.mode === "both" ? pickRandom(["major", "minor"]) : settings.mode);

const wholeNote = pitch => ({ dur: "w", dots: 0, ticks: 48, pitch });
const wholeChord = pitches => ({ dur: "w", dots: 0, ticks: 48, pitches });
const staff = (bars, midis) => ({
  clef: Math.min(...midis) < 55 && Math.max(...midis) < 67 ? "bass" : "treble", bars, mode: "major"
});

/* ---------- Tonic memory: keeps one key going when asked to ---------- */

const lastTonic = {};

function pickTonic(drillId, mode, settings, low, high) {
  const last = lastTonic[drillId];
  if (!settings.newKey && last && last.mode === mode) return last;
  const [name] = pickRandom(keysFor(mode).filter(k => Math.abs(k[1]) <= 5));
  let tonic = parsePitch(name + "3");
  while (midiOf(tonic) < low) tonic = { ...tonic, step: tonic.step + 7 };
  while (midiOf(tonic) > high) tonic = { ...tonic, step: tonic.step - 7 };
  return (lastTonic[drillId] = { tonic, name, mode });
}

/* ---------- Intervals ---------- */

const intervalsDrill = {
  id: "intervals",
  name: "Intervals",
  prompt: "Which interval do you hear?",
  fields: [
    { id: "items", type: "checks", legend: "Intervals", default: INTERVALS.filter(i => !i.compound).map(i => i.id),
      options: INTERVALS.map(i => ({ id: i.id, label: i.label, group: i.compound ? "Compound" : "Within an octave" })) },
    { id: "directions", type: "checks", legend: "Direction", default: ["up"],
      options: [{ id: "up", label: "Ascending" }, { id: "down", label: "Descending" }, { id: "together", label: "Together" }] }
  ],
  items: s => (s.directions.length ? optionsFrom(choose(INTERVALS, s.items)) : []),
  build(s, pick) {
    const items = this.items(s);
    const answer = pick(items);
    const direction = pickRandom(s.directions);
    const degreeOf = id => INTERVALS.find(i => i.id === id).degree;
    const span = degreeSemitones(degreeOf(answer.id));
    // when descending, every option has to fit below the first note
    const widest = Math.max(...items.map(item => degreeSemitones(degreeOf(item.id))));
    const start = direction === "down"
      ? Math.max(36 + widest, randomInt(50, 62) + span)
      : randomInt(50, 67);

    const pitches = id => {
      const size = degreeSemitones(degreeOf(id));
      const bottom = spellRoot(direction === "down" ? start - size : start, ["1", degreeOf(id)]);
      const pair = [bottom, degreePitch(bottom, degreeOf(id))];
      return direction === "down" ? pair.reverse() : pair;
    };
    return {
      kind: "choice", answer: answer.id, options: items,
      eventsFor(id, slow) {
        const midis = pitches(id).map(midiOf);
        if (direction !== "together") return sequence(midis, slow ? 1.4 : 0.8);
        return slow
          ? [...sequence(midis, 0.9), ...shiftEvents(block(midis, 1.8), 1.9)]
          : block(midis, 1.8);
      },
      scoreFor(id) {
        const pair = pitches(id);
        return staff([direction === "together" ? [wholeChord(pair)] : pair.map(wholeNote)], pair.map(midiOf));
      },
      describe: id => pitches(id).map(p => pitchName(p, true)).join(direction === "together" ? " + " : " → ")
    };
  }
};

/* ---------- Scales ---------- */

const scalesDrill = {
  id: "scales",
  name: "Scales",
  prompt: "Which scale or mode do you hear?",
  fields: [
    { id: "items", type: "checks", legend: "Scales", options: optionsFrom(SCALES),
      default: ["major", "minor", "harmonic", "melodic", "dorian", "mixolydian"] },
    { id: "direction", type: "radio", legend: "Direction", default: "up",
      options: [{ id: "up", label: "Ascending" }, { id: "down", label: "Descending" }, { id: "both", label: "Up and down" }] }
  ],
  items: s => optionsFrom(choose(SCALES, s.items)),
  build(s, pick) {
    const items = this.items(s);
    const rootMidi = randomInt(53, 64);
    const pitches = id => {
      const { degrees } = SCALES.find(scale => scale.id === id);
      const root = spellRoot(rootMidi, degrees);
      const up = [...degrees.map(d => degreePitch(root, d)), degreePitch(root, "8")];
      if (s.direction === "up") return up;
      const down = [...up].reverse();
      return s.direction === "down" ? down : [...up, ...down.slice(1)];
    };
    const describe = id => pretty(SCALES.find(scale => scale.id === id).degrees.join(" "));
    return {
      kind: "choice", answer: pick(items).id, options: items, describe,
      eventsFor: (id, slow) => sequence(pitches(id).map(midiOf), slow ? 0.7 : 0.34),
      scoreFor: id => staff([pitches(id).map(wholeNote)], pitches(id).map(midiOf))
    };
  }
};

/* ---------- Chords and inversions ---------- */

const PLAY_STYLE_FIELD = {
  id: "style", type: "radio", legend: "Played", default: "together",
  options: [{ id: "together", label: "Together" }, { id: "broken", label: "One note at a time" }, { id: "both", label: "One at a time, then together" }]
};

function chordEvents(midis, style, slow) {
  const broken = sequence(midis, slow ? 0.6 : 0.3);
  if (style === "broken") return broken;
  if (style === "together" && !slow) return block(midis, 2);
  return [...broken, ...shiftEvents(block(midis, 2), eventsEnd(broken) + 0.15)];
}

const chordsDrill = {
  id: "chords",
  name: "Chords",
  prompt: "Which type of chord do you hear?",
  fields: [
    { id: "items", type: "checks", legend: "Chords", options: optionsFrom(CHORDS),
      default: ["maj", "min", "dim", "aug", "maj7", "7", "m7", "m7b5", "dim7"] },
    PLAY_STYLE_FIELD
  ],
  items: s => optionsFrom(choose(CHORDS, s.items)),
  build(s, pick) {
    const items = this.items(s);
    const rootMidi = randomInt(48, 60);
    const degreesOf = id => CHORDS.find(chord => chord.id === id).degrees;
    const pitches = id => {
      const root = spellRoot(rootMidi, degreesOf(id));
      return degreesOf(id).map(d => degreePitch(root, d));
    };
    return {
      kind: "choice", answer: pick(items).id, options: items,
      eventsFor: (id, slow) => chordEvents(pitches(id).map(midiOf), s.style, slow),
      scoreFor: id => staff([[wholeChord(pitches(id))]], pitches(id).map(midiOf)),
      describe: id => `${pretty(degreesOf(id).join(" "))} (${pitches(id).map(p => pitchName(p)).join(" ")})`
    };
  }
};

const INVERSION_NAMES = ["root position", "1st inversion", "2nd inversion", "3rd inversion"];
const INVERTIBLE = ["maj", "min", "dim", "maj7", "7", "m7", "m7b5"];

const inversionsDrill = {
  id: "inversions",
  name: "Inversions",
  prompt: "Which chord and inversion do you hear?",
  fields: [
    { id: "items", type: "checks", legend: "Chords", default: ["maj", "min"],
      options: choose(CHORDS, INVERTIBLE).map(({ id, label }) => ({ id, label })) },
    { id: "inversions", type: "checks", legend: "Positions", default: ["0", "1", "2"],
      options: INVERSION_NAMES.map((label, i) => ({ id: String(i), label: label[0].toUpperCase() + label.slice(1) })) },
    PLAY_STYLE_FIELD
  ],
  items: s => choose(CHORDS, s.items).flatMap(chord =>
    s.inversions.filter(i => Number(i) < chord.degrees.length)
      .map(i => ({ id: `${chord.id}:${i}`, label: `${chord.label}, ${INVERSION_NAMES[i]}` }))),
  build(s, pick) {
    const items = this.items(s);
    const rootMidi = randomInt(48, 60);
    const pitches = id => {
      const [chordId, inversion] = id.split(":");
      const { degrees } = CHORDS.find(chord => chord.id === chordId);
      const root = spellRoot(rootMidi, degrees);
      const turn = Number(inversion);
      return [
        ...degrees.slice(turn).map(d => degreePitch(root, d)),
        ...degrees.slice(0, turn).map(d => degreePitch(root, d, 1))
      ];
    };
    return {
      kind: "choice", answer: pick(items).id, options: items,
      eventsFor: (id, slow) => chordEvents(pitches(id).map(midiOf), s.style, slow),
      scoreFor: id => staff([[wholeChord(pitches(id))]], pitches(id).map(midiOf)),
      describe: id => `from the bottom: ${pitches(id).map(p => pitchName(p)).join(" ")}`
    };
  }
};

/* ---------- Progressions ---------- */

// numeral: [root, chord tones, bass tone if not the root]
const NUMERALS = {
  "I": ["1", "1 3 5"], "i": ["1", "1 b3 5"], "I7": ["1", "1 3 5 b7"], "Imaj7": ["1", "1 3 5 7"], "i7": ["1", "1 b3 5 b7"],
  "I⁶": ["1", "1 3 5", "3"], "i⁶": ["1", "1 b3 5", "b3"], "I⁶₄": ["1", "1 3 5", "5"], "i⁶₄": ["1", "1 b3 5", "5"],
  "Iadd9": ["1", "1 3 5 9"], "Isus4": ["1", "1 4 5"], "#i°7": ["#1", "1 b3 b5 bb7"],
  "V7/IV": ["1", "1 3 5 b7"], "V7/iv": ["1", "1 3 5 b7"],
  "bII7": ["b2", "1 3 5 b7"], "N⁶": ["b2", "1 3 5", "3"],
  "ii": ["2", "1 b3 5"], "ii⁶": ["2", "1 b3 5", "b3"], "ii7": ["2", "1 b3 5 b7"], "ii9": ["2", "1 b3 5 b7 9"],
  "ii°⁶": ["2", "1 b3 b5", "b3"], "iiø7": ["2", "1 b3 b5 b7"], "V/V": ["2", "1 3 5"], "V7/V": ["2", "1 3 5 b7"],
  "bIII": ["b3", "1 3 5"], "bIIImaj7": ["b3", "1 3 5 7"], "biii°7": ["b3", "1 b3 b5 bb7"],
  "iii": ["3", "1 b3 5"], "iii7": ["3", "1 b3 5 b7"], "V7/vi": ["3", "1 3 5 b7"],
  "IV": ["4", "1 3 5"], "iv": ["4", "1 b3 5"], "IV7": ["4", "1 3 5 b7"], "IVmaj7": ["4", "1 3 5 7"], "iv7": ["4", "1 b3 5 b7"], "iv⁶": ["4", "1 b3 5", "b3"],
  "vii°7/V": ["#4", "1 b3 b5 bb7"],
  "V": ["5", "1 3 5"], "v": ["5", "1 b3 5"], "V⁶": ["5", "1 3 5", "3"], "Vsus4": ["5", "1 4 5"], "V7": ["5", "1 3 5 b7"], "V13": ["5", "1 3 b7 9 13"], "V7b9": ["5", "1 3 5 b7 b9"], "V7alt": ["5", "1 3 #5 b7 #9"],
  "bVI": ["b6", "1 3 5"], "bVImaj7": ["b6", "1 3 5 7"], "It⁺⁶": ["b6", "1 3 #6"], "Fr⁺⁶": ["b6", "1 3 #4 #6"], "Ger⁺⁶": ["b6", "1 3 5 #6"],
  "vi": ["6", "1 b3 5"], "vi7": ["6", "1 b3 5 b7"], "V7/ii": ["6", "1 3 5 b7"],
  "bVII": ["b7", "1 3 5"], "bVII7": ["b7", "1 3 5 b7"],
  "vii°⁶": ["7", "1 b3 b5", "b3"], "vii°7": ["7", "1 b3 b5 bb7"], "V7/iii": ["7", "1 3 5 b7"]
};

const PROGRESSIONS = {
  pop: {
    major: ["I V vi IV", "vi IV I V", "I vi IV V", "I IV V I", "I IV I V", "I iii IV V", "I bVII IV I", "I IV iv I", "I V/V IV I", "I bIII IV I", "I Vsus4 V I", "I Isus4 I IV", "Iadd9 V vi IV", "bVI bVII I", "I V vi iii IV I IV V", "I7 IV7 I7 V7", "I V7/vi vi IV", "I bVI bVII I"],
    minor: ["i bVII bVI V", "i bVI bIII bVII", "i iv v i", "i bVII bVI bVII", "i iv bVII bIII", "i bIII bVII IV", "i v bVI bVII", "i IV i IV", "i bVI iv V7"]
  },
  jazz: {
    major: ["ii7 V7 Imaj7", "Imaj7 vi7 ii7 V7", "iii7 vi7 ii7 V7", "ii7 bII7 Imaj7", "ii9 V13 Imaj7", "iiø7 V7b9 Imaj7", "Imaj7 V7/ii ii7 V7", "Imaj7 #i°7 ii7 V7", "iii7 biii°7 ii7 V7", "ii7 V7alt Imaj7", "Imaj7 IVmaj7 iii7 vi7", "Imaj7 V7/IV IVmaj7 bVII7 Imaj7", "iii7 V7/ii ii7 bII7 Imaj7", "Imaj7 V7/V ii7 V7", "IVmaj7 iv7 bVII7 Imaj7"],
    minor: ["iiø7 V7b9 i7", "i7 iv7 i7 V7", "i7 bVImaj7 iiø7 V7b9", "iv7 bVII7 bIIImaj7 bVImaj7", "iiø7 V7alt i7", "i7 iv7 bVII7 bIIImaj7", "iiø7 bII7 i7", "bVImaj7 V7 i7"]
  },
  classical: {
    major: ["I IV V I", "I ii⁶ V7 I", "I ii⁶ I⁶₄ V7 I", "I V⁶ vi IV", "I vi ii⁶ V", "I IV V7 vi", "I V7/V V I", "I vii°⁶ I⁶ IV", "I V7/IV IV V7 I", "I V7/vi vi ii⁶ V7 I", "I vii°7/V V7 I", "I V7/ii ii V7 I", "I V7/iii iii IV V", "I V vi iii IV I IV V", "I N⁶ V7 I", "I Ger⁺⁶ I⁶₄ V7 I", "I IV I"],
    minor: ["i iv V i", "i ii°⁶ V7 i", "i N⁶ V7 i", "i It⁺⁶ V i", "i Fr⁺⁶ V i", "i Ger⁺⁶ i⁶₄ V7 i", "i vii°7 i iv", "i iv i⁶₄ V7 i", "i iv⁶ V", "i bVI ii°⁶ V", "i V7/iv iv V7 i", "i V7/V V7 i", "i V7 bVI", "i i⁶ iv V", "i vii°7/V V i"]
  }
};

const numeralLabel = id => id.replace(/b/g, "♭").replace("#", "♯");

// The notes of a chord, as semitones above the tonic, with its bass
function numeralTones(id) {
  const [root, tones, bass = "1"] = NUMERALS[id];
  const base = degreeSemitones(root);
  return {
    bass: mod(base + degreeSemitones(bass), 12),
    tones: [...new Set(tones.split(" ").map(t => mod(base + degreeSemitones(t), 12)))]
  };
}

// Some chords have two names for the same sound, such as I7 and V7/IV
function soundsSame(a, b) {
  const signature = id => {
    const { bass, tones } = numeralTones(id);
    return `${bass}:${[...tones].sort((x, y) => x - y)}`;
  };
  return a === b || signature(a) === signature(b);
}

// Picks voicings that move as little as possible from chord to chord
function voiceProgression(ids, tonicClass) {
  let previousBass = 45;
  let previousUpper = null;
  return ids.map(id => {
    const { bass, tones } = numeralTones(id);
    const bassClass = mod(tonicClass + bass, 12);
    const bassMidi = [36, 48].map(o => o + bassClass).filter(m => m >= 38 && m <= 55)
      .sort((a, b) => Math.abs(a - previousBass) - Math.abs(b - previousBass))[0];

    const upperTones = tones.length > 3 ? tones.filter(t => t !== bass) : tones;
    const classes = upperTones.map(t => mod(tonicClass + t, 12)).sort((a, b) => a - b);
    let best = null;
    for (let turn = 0; turn < classes.length; turn++) {
      const rotated = [...classes.slice(turn), ...classes.slice(0, turn)];
      for (const octave of [48, 60]) {
        const upper = [octave + rotated[0]];
        rotated.slice(1).forEach(c => {
          const last = upper[upper.length - 1];
          upper.push(last + mod(c - last, 12));
        });
        if (upper[0] <= bassMidi || upper[0] < 53 || upper[upper.length - 1] > 79) continue;
        const centre = upper.reduce((a, b) => a + b, 0) / upper.length;
        const cost = previousUpper
          ? upper.reduce((sum, m) => sum + Math.min(...previousUpper.map(p => Math.abs(p - m))), 0) + Math.abs(centre - 64) * 0.3
          : Math.abs(centre - 64);
        if (!best || cost < best.cost) best = { cost, upper };
      }
    }
    previousBass = bassMidi;
    previousUpper = best.upper;
    return [bassMidi, ...best.upper];
  });
}

const progressionsDrill = {
  id: "progressions",
  name: "Progressions",
  prompt: "Name each chord in the progression.",
  note: "Numerals are measured from the major scale, so a minor key's VI is written ♭VI. Chords with two names for the same sound are both accepted.",
  fields: [
    { id: "styles", type: "checks", legend: "Style", default: ["pop"],
      options: [{ id: "pop", label: "Pop and rock" }, { id: "jazz", label: "Jazz" }, { id: "classical", label: "Classical" }] },
    MODE_FIELD, NEW_KEY_FIELD,
    { id: "bassBoost", type: "toggle", legend: "Help", label: "Louder bass", default: false },
    { id: "giveFirst", type: "toggle", legend: "Help", label: "Show the first chord", default: true }
  ],
  items: s => s.styles.map(id => ({ id, label: id })),
  minimum: 1,
  build(s) {
    const mode = pickMode(s);
    const { tonic, name } = pickTonic(this.id, mode, s, 48, 59);
    const pool = PROGRESSIONS[pickRandom(s.styles)][mode];
    let answer;
    do {
      answer = pickRandom(pool);
    } while (answer === this.last && pool.length > 1);
    this.last = answer;
    answer = answer.split(" ");
    const used = new Set(pool.flatMap(p => p.split(" ")));
    return {
      kind: "entry", input: "palette", answer, mode,
      given: s.giveFirst ? answer.slice(0, 1) : [],
      palette: Object.keys(NUMERALS).filter(id => used.has(id)).map(id => ({ id, label: numeralLabel(id) })),
      keyName: keyLabel(name, mode),
      keyEvents: cadenceEvents(midiOf(tonic), mode),
      canAdd: entries => entries.length < answer.length,
      isComplete: entries => entries.length === answer.length,
      marks: entries => answer.map((id, i) => Boolean(entries[i]) && soundsSame(id, entries[i])),
      statItems: marks => answer.map((id, i) => ({ id, label: numeralLabel(id), correct: marks[i] })).slice(s.giveFirst ? 1 : 0),
      eventsFor(ids, slow) {
        const length = slow ? 2 : 1.15;
        return voiceProgression(ids, mod(midiOf(tonic), 12)).flatMap(([bass, ...upper], i) => [
          { time: i * length, duration: length * 0.95, midis: [bass], volume: s.bassBoost ? 0.95 : 0.55 },
          { time: i * length, duration: length * 0.95, midis: upper, volume: s.bassBoost ? 0.5 : 0.8 }
        ]);
      },
      draw: (element, entries, marks) => drawSlots(element, answer.length, entries.map(numeralLabel), marks),
      solution: () => answer.map(numeralLabel).join(" – ")
    };
  }
};

/* ---------- Scale degrees ---------- */

// Buttons don't say which way the melody is going, so show both spellings
function semitoneLabel(semitone, mode) {
  const names = [...new Set([true, false].map(up => spellSemitone(semitone, mode, up)))];
  const syllables = names.map(d => syllable(d, mode, naming.minorSystem)).join("/");
  const numbers = pretty(names.join("/"));
  if (naming.labels === "solfege") return syllables;
  if (naming.labels === "numbers") return numbers;
  return `${syllables} ${numbers}`;
}

const DEGREE_SETS = {
  triad: { major: ["1", "3", "5"], minor: ["1", "b3", "5"] },
  five: { major: ["1", "2", "3", "4", "5"], minor: ["1", "2", "b3", "4", "5"] },
  pentatonic: { major: ["1", "2", "3", "5", "6"], minor: ["1", "b3", "4", "5", "b7"] },
  scale: SCALE_DEGREES
};

const degreesDrill = {
  id: "degrees",
  name: "Scale degrees",
  prompt: "Name each note's place in the key.",
  fields: [
    { id: "set", type: "radio", legend: "Notes", default: "scale", options: [
      { id: "triad", label: "1, 3 and 5" }, { id: "five", label: "First five notes" },
      { id: "pentatonic", label: "Pentatonic" }, { id: "scale", label: "Whole scale" },
      { id: "chromatic", label: "Chromatic" }] },
    { id: "count", type: "range", legend: "Notes", label: "Notes per question", min: 1, max: 8, default: 1 },
    { id: "wide", type: "toggle", legend: "Notes", label: "Spread over two octaves", default: false },
    MODE_FIELD, NEW_KEY_FIELD
  ],
  items: () => [{ id: "any" }],
  minimum: 1,
  build(s, pick) {
    const mode = pickMode(s);
    const { tonic, name } = pickTonic(this.id, mode, s, 55, 66);
    const pool = s.set === "chromatic" ? [...Array(12).keys()] : DEGREE_SETS[s.set][mode].map(degreeSemitones);
    const statId = semitone => `${mode}:${semitone}`;
    const answer = [];
    while (answer.length < s.count) {
      const semitone = pick(pool.map(p => ({ id: statId(p), semitone: p }))).semitone;
      if (semitone !== answer[answer.length - 1] || Math.random() < 0.1) answer.push(semitone);
    }
    const tonicMidi = midiOf(tonic);
    const shifts = answer.map(() => (s.wide ? pickRandom([-12, 0]) : 0));
    const spelled = answer.map((semitone, i) => {
      const next = i + 1 < answer.length ? answer[i + 1] + shifts[i + 1] : -Infinity;
      return spellSemitone(semitone, mode, next > semitone + shifts[i]);
    });
    const labelAt = (semitone, i) =>
      (semitone === answer[i] ? degreeLabel(spelled[i], mode, naming) : semitoneLabel(semitone, mode));
    return {
      kind: "entry", input: "palette", answer, mode, given: [],
      get palette() { return pool.map(p => ({ id: p, label: semitoneLabel(p, mode) })); },
      keyName: keyLabel(name, mode),
      keyEvents: cadenceEvents(tonicMidi, mode),
      canAdd: entries => entries.length < answer.length,
      isComplete: entries => entries.length === answer.length,
      marks: entries => answer.map((semitone, i) => entries[i] === semitone),
      statItems: marks => answer.map((semitone, i) => ({
        id: statId(semitone), label: `${semitoneLabel(semitone, mode)} (${mode})`, correct: marks[i]
      })),
      eventsFor: (semitones, slow) =>
        sequence(semitones.map((n, i) => tonicMidi + n + (shifts[i] || 0)), slow ? 1.3 : 0.75),
      draw: (element, entries, marks) => drawSlots(element, answer.length,
        entries.map((n, i) => (marks ? labelAt(n, i) : semitoneLabel(n, mode))), marks),
      solution: () => spelled.map(d => degreeLabel(d, mode, naming)).join(" – ")
    };
  }
};

/* ---------- Melodic dictation ---------- */

const METER_FIELD = {
  id: "meter", type: "select", legend: "Rhythm", label: "Time signature", default: "4/4",
  options: Object.keys(METERS).map(id => ({ id, label: id }))
};
const BARS_FIELD = {
  id: "bars", type: "select", legend: "Rhythm", label: "Length", default: "2",
  options: ["1", "2", "4"].map(id => ({ id, label: id === "1" ? "1 bar" : `${id} bars` }))
};
const TEMPO_FIELD = { id: "tempo", type: "range", legend: "Rhythm", label: "Tempo", min: 40, max: 140, step: 5, default: 80 };

const LEAP_OPTIONS = [["1", "2nd (steps only)"], ["2", "3rd"], ["3", "4th"], ["4", "5th"], ["5", "6th"], ["7", "Octave"]]
  .map(([id, label]) => ({ id, label }));

const melodyDrill = {
  id: "melody",
  name: "Melodic dictation",
  prompt: "Write the melody you hear. The rhythm and first note are given.",
  fields: [
    MODE_FIELD, NEW_KEY_FIELD,
    { id: "maxLeap", type: "select", legend: "Melody", label: "Largest leap", default: "2", options: LEAP_OPTIONS },
    { id: "chromatic", type: "toggle", legend: "Melody", label: "Include chromatic notes", default: false },
    METER_FIELD, BARS_FIELD, TEMPO_FIELD,
    { id: "rhythms", type: "checks", legend: "Rhythm", default: ["long", "quarter", "eighth"],
      options: RHYTHM_GROUPS.filter(g => ["long", "quarter", "eighth", "dotted"].includes(g.id)) }
  ],
  items: () => [{ id: "any" }],
  minimum: 1,
  build(s) {
    const mode = pickMode(s);
    const { tonic, name } = pickTonic(this.id, mode, s, 60, 67);
    const tonicMidi = midiOf(tonic);
    const low = tonicMidi - 5;
    const high = tonicMidi + 12;
    const cells = cellsFor(s.meter, s.rhythms);
    const rhythmBars = Array.from({ length: Number(s.bars) }, () => randomBar(s.meter, cells).flatMap(c => c.notes));
    const melody = generateMelody({ tonic, mode, low, high, maxLeap: Number(s.maxLeap), rhythmBars, chromatic: s.chromatic });
    const notes = melodyNotes(melody);
    const answer = notes.map(n => n.midi);
    const perTick = tickLength(s.tempo, s.meter);

    const pitchFor = (midi, i) => {
      if (midi === answer[i]) return notes[i].pitch;
      const degree = spellSemitone(mod(midi - tonicMidi, 12), mode, true);
      return degreePitch(tonic, degree, Math.floor((midi - tonicMidi) / 12));
    };
    // unwritten notes sit on the middle line, spelled to need no accidental
    const middleLine = scaleNotesInRange(tonic, mode, 69, 73).find(n => n.pitch.step === parsePitch("B4").step).pitch;
    const scoreOf = (entries, marks, labels) => {
      let i = -1;
      return {
        clef: "treble", keyName: name, mode, meter: s.meter,
        bars: melody.bars.map(bar => bar.map(note => {
          i++;
          const waiting = entries[i] === undefined;
          return {
            ...note,
            pitch: waiting ? middleLine : pitchFor(entries[i], i),
            color: waiting ? NOTE_COLORS.waiting : marks && (marks[i] ? NOTE_COLORS.correct : NOTE_COLORS.wrong),
            label: labels ? degreeLabel(note.degree, mode, naming) : undefined
          };
        }))
      };
    };
    return {
      kind: "entry", input: "piano", answer, mode, given: answer.slice(0, 1), low, high,
      keyName: keyLabel(name, mode),
      keyEvents: cadenceEvents(tonicMidi, mode),
      canAdd: entries => entries.length < answer.length,
      isComplete: entries => entries.length === answer.length,
      marks: entries => answer.map((midi, i) => entries[i] === midi),
      statItems: marks => notes.slice(1).map((n, i) => ({
        id: `${mode}:${n.degree}`, label: `${degreeLabel(n.degree, mode, naming)} (${mode})`, correct: marks[i + 1]
      })),
      eventsFor(midis, slow) {
        let i = -1;
        const bars = melody.bars.map(bar => bar.map(note => ({ ...note, midi: midis[++i] })));
        return melodyEvents(bars, perTick * (slow ? 1.8 : 1)).filter(e => e.midis[0] !== undefined);
      },
      draw: (element, entries, marks) => drawScore(element, scoreOf(entries, marks)),
      drawSolution: element => drawScore(element, scoreOf(answer, null, true))
    };
  }
};

/* ---------- Rhythmic dictation ---------- */

const rhythmDrill = {
  id: "rhythm",
  name: "Rhythmic dictation",
  prompt: "Build the rhythm you hear, one pattern at a time.",
  fields: [
    METER_FIELD, BARS_FIELD, TEMPO_FIELD,
    { id: "metronome", type: "toggle", legend: "Rhythm", label: "Keep the metronome going", default: true },
    { id: "groups", type: "checks", legend: "Patterns", default: ["long", "quarter", "eighth"], options: RHYTHM_GROUPS }
  ],
  items: s => s.groups.map(id => ({ id })),
  minimum: 1,
  build(s, pick) {
    const cells = cellsFor(s.meter, s.groups);
    const meter = METERS[s.meter];
    const total = meter.barTicks * Number(s.bars);
    const weights = new Map(cells.map(c => [c.id, pick.weightOf(c.id)]));
    let bars;
    do {
      bars = Array.from({ length: Number(s.bars) }, () => randomBar(s.meter, cells, c => weights.get(c.id)));
    } while (isSilent(bars.flat()));
    const answer = bars.flat().map(c => c.id);

    // every cell with where it starts
    const placed = ids => {
      let start = 0;
      return ids.map(id => {
        const cell = cellById(id);
        const item = { cell, start };
        start += cell.ticks;
        return item;
      });
    };
    const filled = ids => ids.reduce((sum, id) => sum + cellById(id).ticks, 0);
    const answerAt = new Map(placed(answer).map(p => [p.start, p.cell.id]));
    const entryMarks = entries => placed(entries).map(p => answerAt.get(p.start) === p.cell.id);
    const perTick = tickLength(s.tempo, s.meter);

    const barsOf = (ids, colorAt) => {
      const result = Array.from({ length: Number(s.bars) }, () => []);
      placed(ids).forEach(({ cell, start }, i) => {
        result[Math.floor(start / meter.barTicks)].push(...cell.notes.map(n => ({
          ...n, pitch: parsePitch("B4"), midi: 67, color: colorAt?.(i)
        })));
      });
      return result;
    };
    const scoreOf = (ids, colorAt) => ({ clef: "treble", mode: "major", meter: s.meter, bars: barsOf(ids, colorAt) });

    return {
      kind: "entry", input: "palette", answer, given: [],
      palette: cells.map(cell => ({ id: cell.id, cell, label: cell.notes.map(n => (n.rest ? "rest" : n.dur)).join(" ") })),
      canAdd: (entries, id) => {
        const position = filled(entries);
        return position < total && (id === undefined || cellFits(cellById(id), position % meter.barTicks, s.meter));
      },
      isComplete: entries => filled(entries) === total,
      marks: entries => (entries.length ? entryMarks(entries) : [false]),
      statItems(_, entries) {
        const entered = new Map(placed(entries).map(p => [p.start, p.cell.id]));
        return placed(answer).map(({ cell, start }) => ({ id: cell.id, cell, label: cell.id, correct: entered.get(start) === cell.id }));
      },
      eventsFor(ids, slow) {
        const speed = perTick * (slow ? 1.6 : 1);
        const countIn = clickEvents(meter.barTicks, speed, s.meter);
        const clicks = s.metronome ? clickEvents(total, speed, s.meter) : [];
        return [...countIn, ...shiftEvents([...clicks, ...melodyEvents(barsOf(ids), speed)], meter.barTicks * speed)];
      },
      draw(element, entries, marks) {
        drawScore(element, scoreOf(entries, marks && (i => (marks[i] ? NOTE_COLORS.correct : NOTE_COLORS.wrong))));
      },
      drawSolution: element => drawScore(element, scoreOf(answer))
    };
  }
};

/* ---------- All drills ---------- */

const DRILLS = [intervalsDrill, scalesDrill, chordsDrill, inversionsDrill, progressionsDrill, degreesDrill, melodyDrill, rhythmDrill];

function drawSlots(element, count, labels, marks) {
  element.innerHTML = "";
  const row = document.createElement("div");
  row.className = "slots";
  for (let i = 0; i < count; i++) {
    const slot = document.createElement("span");
    slot.className = "slot";
    if (marks) slot.classList.add(marks[i] ? "slot-correct" : "slot-wrong");
    else if (i === labels.length) slot.classList.add("slot-next");
    slot.textContent = labels[i] ?? "";
    row.append(slot);
  }
  element.append(row);
}
