/* =========================
   Sound
   Plays lists of events: { time, duration, midis, volume?, click?, onStart? }
   with times in seconds. Starting a new list stops the previous one.
   ========================= */

const SAMPLE_NAMES = ["A1", "C2", "D#2", "F#2", "A2", "C3", "D#3", "F#3", "A3", "C4", "D#4", "F#4", "A4", "C5", "D#5", "F#5", "A5", "C6", "D#6"];

// found relative to this script, so the site can be served from any folder
const SAMPLES_URL = new URL("samples/", document.currentScript.src);

const Sound = {
  context: null,
  samples: null,
  loading: null,
  playback: 0,
  active: [],
  timers: []
};

function loadSamples() {
  if (!Sound.loading) {
    Sound.loading = Promise.all(SAMPLE_NAMES.map(async name => {
      const response = await fetch(new URL(`${name.replace("#", "s")}.mp3`, SAMPLES_URL));
      if (!response.ok) throw new Error(`${response.url} returned ${response.status}`);
      const buffer = await Sound.context.decodeAudioData(await response.arrayBuffer());
      return { midi: midiOf(parsePitch(name)), buffer };
    })).then(samples => {
      Sound.samples = samples;
    }).catch(error => {
      Sound.loading = null; // allow another try
      throw error;
    });
  }
  return Sound.loading;
}

function soundErrorMessage(error) {
  console.error(error);
  if (location.protocol === "file:") {
    return "Browsers block the piano sounds when this page is opened as a file. Start a local server (see the README) and open http://localhost:8000 instead.";
  }
  return `The sound couldn't load (${error.message}). Try pressing Play again.`;
}

function stopSound() {
  Sound.playback++;
  Sound.timers.forEach(clearTimeout);
  Sound.timers = [];
  const now = Sound.context?.currentTime ?? 0;
  Sound.active.forEach(({ source, gain }) => {
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, 0.02);
    try { source.stop(now + 0.15); } catch { /* already finished */ }
  });
  Sound.active = [];
}

function startNote(midi, start, duration, volume) {
  const sample = Sound.samples.reduce((best, s) =>
    Math.abs(s.midi - midi) < Math.abs(best.midi - midi) ? s : best);
  const source = Sound.context.createBufferSource();
  const gain = Sound.context.createGain();
  source.buffer = sample.buffer;
  source.playbackRate.value = 2 ** ((midi - sample.midi) / 12);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.setTargetAtTime(0, start + duration, 0.08);
  source.connect(gain).connect(Sound.output);
  source.start(start);
  source.stop(start + duration + 0.6);
  Sound.active.push({ source, gain });
}

function startClick(start, accented) {
  const source = Sound.context.createOscillator();
  const gain = Sound.context.createGain();
  source.frequency.value = accented ? 1600 : 1100;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(accented ? 0.3 : 0.18, start + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.05);
  source.connect(gain).connect(Sound.output);
  source.start(start);
  source.stop(start + 0.06);
  Sound.active.push({ source, gain });
}

// Must first be called from a click or key press, or browsers block the sound.
// Resolves true when finished, false if something else interrupted it.
async function playEvents(events, onLoaded) {
  stopSound();
  const playback = Sound.playback;

  if (!Sound.context) {
    Sound.context = new (window.AudioContext || window.webkitAudioContext)();
    Sound.output = Sound.context.createDynamicsCompressor();
    Sound.output.connect(Sound.context.destination);
  }
  if (Sound.context.state !== "running") await Sound.context.resume();
  await loadSamples();
  onLoaded?.();
  if (playback !== Sound.playback) return false;

  const begin = Sound.context.currentTime + 0.08;
  let end = 0;
  events.forEach(event => {
    const { time, duration = 0.1, midis = [] } = event;
    const volume = (event.volume ?? 0.9) / Math.sqrt(Math.max(1, midis.length));
    midis.forEach(midi => startNote(midi, begin + time, duration, volume));
    if (event.click) startClick(begin + time, event.click === "accent");
    if (event.onStart) Sound.timers.push(setTimeout(event.onStart, (time + 0.08) * 1000));
    end = Math.max(end, time + duration);
  });

  return new Promise(resolve => {
    const check = () => {
      if (playback !== Sound.playback) resolve(false);
      else if (Sound.context.currentTime >= begin + end) resolve(true);
      else setTimeout(check, 50);
    };
    check();
  });
}

/* ---------- Building event lists ---------- */

const shiftEvents = (events, by) => events.map(e => ({ ...e, time: e.time + by }));
const eventsEnd = events => Math.max(0, ...events.map(e => e.time + (e.duration ?? 0)));

function sequence(midis, noteLength) {
  return midis.map((midi, i) => ({ time: i * noteLength, duration: noteLength * 0.95, midis: [midi] }));
}

function block(midis, duration) {
  return [{ time: 0, duration, midis }];
}

// I–IV–V–I (or the minor version) to establish a key
function cadenceEvents(tonicMidi, mode) {
  const root = 48 + mod(tonicMidi, 12);
  const third = mode === "minor" ? 3 : 4;
  const sixth = mode === "minor" ? 8 : 9;
  const chords = [
    [-12, 0, third, 7],
    [-7, 0, 5, sixth],
    [-5, -1, 2, 7],
    [-12, 0, third, 7]
  ];
  return chords.map((chord, i) => ({
    time: i * 0.55,
    duration: i === 3 ? 0.9 : 0.5,
    midis: chord.map(n => root + n),
    volume: 0.75
  }));
}
