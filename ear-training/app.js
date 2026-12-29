/* =========================
   Ear Training
   ========================= */

const SETTINGS_KEY = "earTraining.settings.v1";
const STATS_KEY = "earTraining.stats.v1";

const SESSION_FIELDS = [
  { id: "weakSpots", type: "toggle", legend: "Session", label: "Repeat my weak spots more", default: true },
  { id: "autoNext", type: "toggle", legend: "Session", label: "Move on when I'm right", default: true }
];

const saved = loadStored(SETTINGS_KEY, {});
const stats = loadStored(STATS_KEY, {}); // { drill: { item: [right, total] } }
const session = readSettings(SESSION_FIELDS, saved.session);
const drillSettings = Object.fromEntries(
  DRILLS.map(drill => [drill.id, readSettings(drill.fields, saved.drills?.[drill.id])]));

const state = {
  drill: DRILLS.find(d => `#${d.id}` === location.hash) || DRILLS.find(d => d.id === saved.drill) || DRILLS[0],
  question: null,
  phase: "waiting", // "waiting" to be heard, "asking" or "answered"
  entries: [],
  guess: null,
  score: 0,
  total: 0,
  streak: 0,
  nextTimer: null
};

/* =========================
   DOM References
   ========================= */

const $ = id => document.getElementById(id);
const tabs = $("drill-tabs");
const answerArea = $("answer-area");
const feedback = $("feedback");
const afterButtons = $("after-buttons");
const soundStatus = $("sound-status");

/* =========================
   Sound
   ========================= */

async function play(events) {
  clearTimeout(state.nextTimer);
  if (!Sound.samples) soundStatus.textContent = "Loading piano…";
  try {
    return await playEvents(events, () => { soundStatus.textContent = ""; });
  } catch {
    soundStatus.textContent = "The sound couldn't load. Check your connection and press Play again.";
    return false;
  }
}

// The key comes before the first hearing, but not before replays
async function playQuestion(slow = false) {
  const question = state.question;
  if (!question) return;
  const events = question.eventsFor(question.answer, slow);
  const isFirst = state.phase === "waiting";
  const withKey = isFirst && question.keyEvents;
  const playing = play(withKey
    ? [...question.keyEvents, ...shiftEvents(events, eventsEnd(question.keyEvents) + 0.5)]
    : events);
  if (isFirst) {
    state.phase = "asking";
    renderAnswerArea();
    $("play-button").textContent = "Replay";
  }
  await playing;
}

/* =========================
   Questions
   ========================= */

// Items answered wrongly come up more often
function weightOf(itemId) {
  if (!session.weakSpots) return 1;
  const [right, total] = stats[state.drill.id]?.[itemId] || [0, 0];
  return total < 3 ? 1.5 : 1 + 3 * (1 - right / total);
}

function pickItem(items) {
  return pickWeighted(items, item => weightOf(item.id));
}
pickItem.weightOf = weightOf;

function newQuestion(autoplay) {
  clearTimeout(state.nextTimer);
  stopSound();
  const { drill } = state;
  const settings = drillSettings[drill.id];
  const enough = drill.items(settings).length >= (drill.minimum ?? 2);

  state.question = enough ? drill.build(settings, pickItem) : null;
  state.phase = "waiting";
  state.entries = [...(state.question?.given || [])];
  state.guess = null;

  $("prompt").textContent = state.question ? drill.prompt : "Choose more options in the settings to start.";
  $("key-name").textContent = state.question?.keyName || "";
  $("play-button").textContent = "Play";
  ["play-button", "slow-button"].forEach(id => { $(id).disabled = !state.question; });
  $("key-button").hidden = !state.question?.keyEvents;
  feedback.innerHTML = "";
  afterButtons.hidden = true;
  renderAnswerArea();
  if (autoplay && state.question) playQuestion();
}

function recordStats(items) {
  const drillStats = (stats[state.drill.id] ||= {});
  items.forEach(({ id, correct }) => {
    const [right, total] = drillStats[id] || [0, 0];
    drillStats[id] = [right + (correct ? 1 : 0), total + 1];
  });
  store(STATS_KEY, stats);
  renderProgress();
}

function finishQuestion(correct, statItems) {
  state.phase = "answered";
  state.total++;
  if (correct) state.score++;
  state.streak = correct ? state.streak + 1 : 0;
  recordStats(statItems);
  renderScore();
  renderAnswerArea();
  renderFeedback(correct);
  afterButtons.hidden = false;
  $("hear-guess-button").hidden = correct || !(state.question.kind === "choice" || state.entries.length);

  if (correct && session.autoNext) {
    state.nextTimer = setTimeout(() => newQuestion(true), state.question.kind === "choice" ? 1400 : 2500);
  }
}

/* ---------- Choice questions ---------- */

function chooseOption(id) {
  const { question } = state;
  if (question?.kind !== "choice" || state.phase === "waiting") return;
  if (state.phase === "answered") {
    play(question.eventsFor(id)); // compare any option afterwards
    return;
  }
  state.guess = id;
  const correct = id === question.answer;
  finishQuestion(correct, [{ id: question.answer, correct }]);
}

/* ---------- Entry questions ---------- */

function addEntry(value) {
  const { question } = state;
  if (question?.kind !== "entry" || state.phase !== "asking" || !question.canAdd(state.entries, value)) return;
  state.entries.push(value);
  if (question.input === "piano") play(block([value], 0.7));
  renderAnswerArea();
}

function undoEntry() {
  const { question } = state;
  if (question?.kind !== "entry" || state.phase !== "asking" || state.entries.length <= question.given.length) return;
  state.entries.pop();
  renderAnswerArea();
}

function checkEntries(giveUp = false) {
  const { question } = state;
  if (question?.kind !== "entry" || state.phase !== "asking") return;
  if (!giveUp && !question.isComplete(state.entries)) return;
  const marks = question.marks(state.entries);
  const correct = question.isComplete(state.entries) && marks.every(Boolean);
  finishQuestion(correct, question.statItems(marks, state.entries));
}

/* =========================
   Rendering
   ========================= */

function makeButton(text, className, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  button.addEventListener("click", onClick);
  return button;
}

function makeOption({ id, label, cell }, index, onClick) {
  const button = makeButton(cell ? "" : label, "option", () => onClick(id));
  if (cell) {
    button.classList.add("option-cell");
    button.setAttribute("aria-label", label);
    drawCell(button, cell);
  }
  if (index < 9) {
    const key = document.createElement("span");
    key.className = "option-key";
    key.setAttribute("aria-hidden", "true");
    key.textContent = index + 1;
    button.append(key);
  }
  return button;
}

function renderChoice(question) {
  const options = document.createElement("div");
  options.className = "options";
  question.options.forEach((option, index) => {
    const button = makeOption(option, index, chooseOption);
    button.disabled = state.phase === "waiting";
    if (state.phase === "answered") {
      if (option.id === question.answer) button.classList.add("is-correct");
      else if (option.id === state.guess) button.classList.add("is-wrong");
    }
    options.append(button);
  });
  answerArea.append(options);
}

function renderPiano(question) {
  const isBlack = midi => [1, 3, 6, 8, 10].includes(mod(midi, 12));
  let low = question.low;
  let high = question.high;
  if (isBlack(low)) low--;
  if (isBlack(high)) high++;

  const piano = document.createElement("div");
  piano.className = "piano";
  const midis = Array.from({ length: high - low + 1 }, (_, i) => low + i);
  const whiteCount = midis.filter(m => !isBlack(m)).length;
  let whites = 0;
  const blacks = [];
  midis.forEach(midi => {
    const name = pitchName(spellRoot(midi, ["1"]), true);
    const key = makeButton("", isBlack(midi) ? "black" : "white", () => addEntry(midi));
    key.setAttribute("aria-label", name);
    key.disabled = state.phase !== "asking";
    if (isBlack(midi)) {
      const width = 62 / whiteCount;
      key.style.width = `${width}%`;
      key.style.left = `${(whites / whiteCount) * 100 - width / 2}%`;
      blacks.push(key);
    } else {
      whites++;
      if (mod(midi, 12) === 0) key.textContent = name;
      piano.append(key);
    }
  });
  piano.append(...blacks);
  answerArea.append(piano);
}

function renderEntry(question) {
  const answered = state.phase === "answered";
  const display = document.createElement("div");
  const isScore = Boolean(question.drawSolution);
  if (isScore) display.className = "notation";
  answerArea.append(display);
  question.draw(display, state.entries, answered ? question.marks(state.entries) : null);
  if (answered) return;

  if (question.input === "piano") {
    renderPiano(question);
  } else {
    const palette = document.createElement("div");
    palette.className = "options compact";
    question.palette.forEach((option, index) => {
      const button = makeOption(option, index, addEntry);
      button.disabled = state.phase === "waiting" || !question.canAdd(state.entries, option.id);
      palette.append(button);
    });
    answerArea.append(palette);
  }

  const row = document.createElement("div");
  row.className = "button-row";
  const undo = makeButton("Undo", "btn btn-outline-primary", undoEntry);
  const giveUp = makeButton("Show answer", "btn btn-outline-primary", () => checkEntries(true));
  const check = makeButton("Check", "btn btn-primary", () => checkEntries());
  undo.disabled = state.phase === "waiting" || state.entries.length <= question.given.length;
  giveUp.disabled = state.phase === "waiting";
  check.disabled = state.phase === "waiting" || !question.isComplete(state.entries);
  row.append(undo, giveUp, check);
  answerArea.append(row);
}

function renderAnswerArea() {
  answerArea.innerHTML = "";
  if (!state.question) return;
  if (state.question.kind === "choice") renderChoice(state.question);
  else renderEntry(state.question);
}

function addText(text, className = "") {
  const paragraph = document.createElement("p");
  paragraph.className = className;
  paragraph.textContent = text;
  feedback.append(paragraph);
}

function addNotation(draw) {
  const element = document.createElement("div");
  element.className = "notation";
  feedback.append(element);
  draw(element);
}

function renderFeedback(correct) {
  const { question } = state;
  feedback.innerHTML = "";
  addText(correct ? "Correct" : "Not quite", `verdict ${correct ? "verdict-correct" : "verdict-wrong"}`);

  if (question.kind === "choice") {
    const labelOf = id => question.options.find(o => o.id === id).label;
    addText(`${labelOf(question.answer)}: ${question.describe(question.answer)}`);
    if (!correct) addText(`You picked ${labelOf(state.guess)}: ${question.describe(state.guess)}`);
    addNotation(element => drawScore(element, question.scoreFor(question.answer)));
    if (!correct) addText("Press any option to hear it from the same note.", "key-name");
  } else if (question.drawSolution) {
    if (!correct) addText("Correct answer:");
    addNotation(element => question.drawSolution(element));
  } else {
    addText(question.solution());
  }
  if (state.drill.note) addText(state.drill.note, "key-name");
}

function renderScore() {
  $("score").textContent = `${state.score} / ${state.total}`;
  $("streak").textContent = state.streak;
}

function itemLabel(drill, id) {
  if (drill.id === "intervals") return INTERVALS.find(i => i.id === id)?.label;
  if (drill.id === "scales") return SCALES.find(i => i.id === id)?.label;
  if (drill.id === "chords") return CHORDS.find(i => i.id === id)?.label;
  if (drill.id === "progressions") return numeralLabel(id);
  const [first, second] = id.split(":");
  if (drill.id === "inversions") return `${CHORDS.find(i => i.id === first)?.label}, ${INVERSION_NAMES[second]}`;
  if (drill.id === "degrees") return `${semitoneLabel(Number(second), first)} (${first})`;
  return `${degreeLabel(second, first, naming)} (${first})`;
}

function renderProgress() {
  const container = $("progress");
  container.innerHTML = "";
  const rows = Object.entries(stats[state.drill.id] || {})
    .sort(([, a], [, b]) => a[0] / a[1] - b[0] / b[1]);
  if (!rows.length) {
    container.textContent = "Nothing yet. Your accuracy for each item will appear here, weakest first.";
    return;
  }

  rows.forEach(([id, [right, total]]) => {
    const percent = Math.round((right / total) * 100);
    const row = document.createElement("div");
    row.className = "progress-row";
    const name = document.createElement("span");
    const cell = state.drill.id === "rhythm" && cellById(id);
    if (cell) {
      name.className = "progress-cell";
      drawCell(name, cell);
    } else {
      name.textContent = itemLabel(state.drill, id);
    }
    const track = document.createElement("div");
    track.className = "progress-bar-track";
    const fill = document.createElement("div");
    fill.className = "progress-bar-fill";
    fill.style.width = `${percent}%`;
    track.append(fill);
    const count = document.createElement("span");
    count.className = "progress-count";
    count.textContent = `${percent}% (${right}/${total})`;
    row.append(name, track, count);
    container.append(row);
  });

  container.append(makeButton("Clear this drill's progress", "btn btn-sm btn-outline-primary mt-2", () => {
    if (!confirm(`Clear your ${state.drill.name.toLowerCase()} progress?`)) return;
    delete stats[state.drill.id];
    store(STATS_KEY, stats);
    renderProgress();
  }));
}

/* ---------- Solfège chart ---------- */

function renderSolfegeChart() {
  const container = $("solfege-chart");
  container.innerHTML = `
    <p>Press a note to hear it after do${naming.minorSystem === "la" ? " (or la, in minor)" : ""}. Outlined notes are in the scale. Notes outside
    the scale are named by where they're heading: raised on the way up, lowered on the way down.</p>`;

  const playDegree = degree => play([
    { time: 0, duration: 0.6, midis: [60] },
    { time: 0.65, duration: 1, midis: [60 + degreeSemitones(degree)] }
  ]);

  ["major", "minor"].forEach(mode => {
    const heading = document.createElement("h3");
    heading.className = "h6 mt-3";
    heading.textContent = mode === "major" ? "Major" : `Minor (${naming.minorSystem}-based)`;
    const scroll = document.createElement("div");
    scroll.className = "chart-scroll";
    const table = document.createElement("table");
    table.className = "solfege-table";

    [["Going up", true], ["Going down", false]].forEach(([label, up]) => {
      const row = table.insertRow();
      const header = document.createElement("th");
      header.scope = "row";
      header.textContent = label;
      row.append(header);
      for (let semitone = 0; semitone < 12; semitone++) {
        const degree = spellSemitone(semitone, mode, up);
        const button = makeButton("", SCALE_DEGREES[mode].includes(degree) ? "in-scale" : "", () => playDegree(degree));
        button.append(syllable(degree, mode, naming.minorSystem), document.createElement("br"), pretty(degree));
        row.insertCell().append(button);
      }
    });
    scroll.append(table);

    const tones = SCALE_DEGREES[mode].map(d => 60 + degreeSemitones(d));
    const scale = [...tones, 72];
    const listen = makeButton(`Hear the ${mode} scale`, "btn btn-sm btn-outline-primary mt-2", () =>
      play(sequence([...scale, ...[...scale].reverse().slice(1)], 0.45)));
    container.append(heading, scroll, listen);
  });
}

/* =========================
   Settings and drills
   ========================= */

function saveSettings() {
  store(SETTINGS_KEY, { drill: state.drill.id, session, drills: drillSettings });
}

function renderTabs() {
  tabs.innerHTML = "";
  DRILLS.forEach(drill => {
    const button = makeButton(drill.name, "", () => selectDrill(drill));
    button.setAttribute("aria-current", String(drill === state.drill));
    tabs.append(button);
  });
}

function resetScore() {
  state.score = 0;
  state.total = 0;
  state.streak = 0;
  renderScore();
}

function selectDrill(drill) {
  state.drill = drill;
  history.replaceState(null, "", `#${drill.id}`);
  renderTabs();
  buildSettings($("drill-settings"), drill.fields, drillSettings[drill.id], () => {
    saveSettings();
    newQuestion(false);
  });
  saveSettings();
  resetScore();
  renderProgress();
  newQuestion(false);
}

function redrawQuestion() {
  renderAnswerArea();
  if (state.phase === "answered") {
    const { question } = state;
    renderFeedback(question.kind === "choice"
      ? state.guess === question.answer
      : question.isComplete(state.entries) && question.marks(state.entries).every(Boolean));
  }
}

/* =========================
   Event Handlers
   ========================= */

function hearGuess() {
  const { question } = state;
  play(question.eventsFor(question.kind === "choice" ? state.guess : state.entries));
}

$("play-button").addEventListener("click", () => playQuestion());
$("slow-button").addEventListener("click", () => playQuestion(true));
$("key-button").addEventListener("click", () => play(state.question.keyEvents));
$("hear-guess-button").addEventListener("click", hearGuess);
$("hear-answer-button").addEventListener("click", () => playQuestion());
$("next-button").addEventListener("click", () => newQuestion(true));
$("reset-button").addEventListener("click", resetScore);

// so Space plays the next sound instead of pressing the last clicked button again
document.addEventListener("click", event => {
  if (event.detail > 0) event.target.closest?.("button")?.blur();
});

document.addEventListener("keydown", event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || !state.question) return;
  if (event.target.closest("input, select, textarea")) return;
  const onControl = event.target.closest("button, a, summary");
  const { question, phase } = state;
  const number = Number(event.key);

  if (event.key === " " && !onControl) {
    event.preventDefault();
    if (phase === "answered") newQuestion(true);
    else playQuestion();
  } else if (event.key === "Enter" && !onControl) {
    if (phase === "answered") newQuestion(true);
    else checkEntries();
  } else if (event.key.toLowerCase() === "r") {
    playQuestion();
  } else if (event.key.toLowerCase() === "s") {
    playQuestion(true);
  } else if (event.key === "Backspace") {
    event.preventDefault();
    undoEntry();
  } else if (number >= 1 && number <= 9) {
    if (question.kind === "choice" && question.options[number - 1]) chooseOption(question.options[number - 1].id);
    else if (question.input === "palette" && question.palette[number - 1]) addEntry(question.palette[number - 1].id);
  }
});

let resizeTimer = null;
let lastWidth = window.innerWidth;
window.addEventListener("resize", () => {
  if (window.innerWidth === lastWidth) return; // phone toolbars change only the height
  lastWidth = window.innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(redrawQuestion, 150);
});

/* =========================
   Initialisation
   ========================= */

buildSettings($("session-settings"), [...SESSION_FIELDS, ...NAMING_FIELDS],
  new Proxy({}, {
    get: (_, id) => (id in session ? session[id] : naming[id]),
    set(_, id, value) {
      (id in session ? session : naming)[id] = value;
      return true;
    }
  }), id => {
    if (id in session) {
      saveSettings();
      return;
    }
    store(NAMING_KEY, naming);
    renderSolfegeChart();
    renderProgress();
    redrawQuestion();
  });
renderSolfegeChart();
selectDrill(state.drill);
