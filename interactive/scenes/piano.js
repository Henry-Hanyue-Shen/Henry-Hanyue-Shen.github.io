// Scene 01, music. Sand on a square Chladni plate. Each piano key sounds its note
// and sets the plate moving in one standing wave,
//   f(u, v) = cos(n pi u) cos(m pi v) - cos(m pi u) cos(n pi v),  0 <= u, v <= 1,
// and the sand gathers on the lines where f = 0. Keys are ordered by m^2 + n^2, to
// which the frequency of such a wave is proportional, so higher notes are finer.

const NOTES = [
  { name: "C", semitone: 0, key: "a", mode: [1, 2] },
  { name: "C sharp", semitone: 1, key: "w", black: 1, mode: [1, 3] },
  { name: "D", semitone: 2, key: "s", mode: [2, 3] },
  { name: "D sharp", semitone: 3, key: "e", black: 2, mode: [1, 4] },
  { name: "E", semitone: 4, key: "d", mode: [2, 4] },
  { name: "F", semitone: 5, key: "f", mode: [3, 4] },
  { name: "F sharp", semitone: 6, key: "t", black: 4, mode: [2, 5] },
  { name: "G", semitone: 7, key: "g", mode: [3, 5] },
  { name: "G sharp", semitone: 8, key: "y", black: 5, mode: [4, 5] },
  { name: "A", semitone: 9, key: "h", mode: [2, 7] },
  { name: "A sharp", semitone: 10, key: "u", black: 6, mode: [3, 7] },
  { name: "B", semitone: 11, key: "j", mode: [5, 6] },
  { name: "High C", semitone: 12, key: "k", mode: [4, 7] },
];

const MIDDLE_C = 261.63;
const RING = 1.7; // seconds a note takes to die away
const DEMO = [0, 4, 7, 12, 7, 4, 0];
const DEMO_GAP = 0.6;
const FIRST_FIGURE = 7; // the figure lying on the plate before any key is pressed

const HALF = 0.92; // half the plate's side; u and v are x and z mapped to [0, 1]
const LOW = 0.008; // sand stops just short of the rim
const HIGH = 1 - LOW;
const REST = 2.6; // seconds after a strike by which everything lies still
const SAND = 0;
const SHEET = 1;
const RIM = 2;

// One table per figure. For each s in [0, 1] it holds cos(n pi s), cos(m pi s) and
// their derivatives side by side, so a lookup touches memory once.
const STEPS = 2048;
function tabulate(m, n) {
  const table = new Float32Array((STEPS + 1) * 4);
  for (let i = 0; i <= STEPS; i += 1) {
    const s = (Math.PI * i) / STEPS;
    table[i * 4] = Math.cos(n * s);
    table[i * 4 + 1] = Math.cos(m * s);
    table[i * 4 + 2] = -n * Math.PI * Math.sin(n * s);
    table[i * 4 + 3] = -m * Math.PI * Math.sin(m * s);
  }
  return table;
}

const NOISE_MASK = 2047;
const NOISE = Float32Array.from({ length: NOISE_MASK + 1 }, () => Math.random() * 2 - 1);

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const smooth = (lo, hi, value) => {
  const s = clamp((value - lo) / (hi - lo), 0, 1);
  return s * s * (3 - 2 * s);
};

// Length of the nodal lines on the unit square, from sign changes along a grid
// (Crofton: length = pi / 4 times crossings times the spacing).
function nodalLength(table) {
  const grid = 128;
  const at = i => Math.round(((i + 0.37) / grid) * STEPS) * 4;
  const f = (i, j) => table[at(i)] * table[at(j) + 1] - table[at(i) + 1] * table[at(j)];
  let crossings = 0;
  for (let i = 0; i < grid - 1; i += 1) {
    for (let j = 0; j < grid - 1; j += 1) {
      const positive = f(i, j) > 0;
      if (positive !== f(i + 1, j) > 0) crossings += 1;
      if (positive !== f(i, j + 1) > 0) crossings += 1;
    }
  }
  return (Math.PI / 4) * crossings / grid;
}

// Short figures get wider, dimmer lines, so all thirteen look equally bright.
const FIGURES = NOTES.map(note => {
  const table = tabulate(...note.mode);
  const length = nodalLength(table);
  const width = clamp(0.07 / length, 0.0065, 0.013);
  return { table, length, width, glow: 0.8 * clamp((width * length) / 0.07, 0.4, 1) };
});

export default function create(env) {
  const count = env.count;
  const DISTANCE = 3.9;
  const LIFT = 0.64; // sine of the camera's height angle
  const flat = Math.sqrt(1 - LIFT * LIFT) * DISTANCE;
  const camera = { eye: [0, LIFT * DISTANCE, flat], target: [0, 0, 0], fov: 34, blur: 0.9 };

  const role = new Uint8Array(count);
  const homeU = new Float32Array(count);
  const homeV = new Float32Array(count);
  const u = new Float32Array(count);
  const v = new Float32Array(count);
  const y = new Float32Array(count);
  const side = new Float32Array(count); // where across a line's width a grain rests
  const shine = new Float32Array(count);

  // Most particles are sand. A few draw the plate itself: a faint weave that shows
  // it vibrating, and its rim. Sand starts from evenly spread home positions (a
  // low-discrepancy sequence), and returns there when shaken, so that every line of
  // the next figure receives its share.
  const WEAVE = 23;
  for (let i = 0; i < count; i += 1) {
    const slot = i % 25;
    role[i] = slot === 0 ? RIM : slot < 4 ? SHEET : SAND;
    shine[i] = 0.7 + 0.6 * Math.random();
    side[i] = Math.random() + Math.random() + Math.random() - 1.5;
    if (Math.random() < 0.08) side[i] *= 3;
    let a = (0.5 + i * 0.7548776662) % 1;
    let b = (0.5 + i * 0.5698402910) % 1;
    if (role[i] === SHEET) {
      const line = (Math.floor(Math.random() * WEAVE) + 0.5) / WEAVE;
      if (Math.random() < 0.5) a = line;
      else b = line;
    } else if (role[i] === RIM) {
      const inset = 0.006 * Math.random() * Math.random();
      const edge = Math.floor(Math.random() * 4);
      if (edge < 2) a = edge === 0 ? inset : 1 - inset;
      else b = edge === 2 ? inset : 1 - inset;
    }
    homeU[i] = u[i] = LOW + a * (HIGH - LOW);
    homeV[i] = v[i] = LOW + b * (HIGH - LOW);
  }

  let figure = FIGURES[FIRST_FIGURE];
  let age = REST; // seconds since the last strike
  let offset = 0; // where this strike reads the noise table
  let omega = 0;
  let dirty = true;
  let turn = 0;
  let turnTarget = 0;
  let demoClock = -1;
  let demoIndex = 0;
  let listening = false;
  let audio = null;
  let output = null;

  // ---------- Sand ----------

  // One frame of motion. f / |grad f| estimates the distance to the nearest nodal
  // line, so each grain walks down the gradient by part of that distance. It cannot
  // get stuck on the way: laplacian f = -const * f, so |f| has no minimum but zero.
  //   pull   0 to 1, how far grains return toward their (shaken) home positions
  //   step   0 to 1, how much of the remaining distance to a line is covered
  //   reach  longest move allowed
  function advance(data, { pull, step, reach, tremor, hop, sway, follow, sheetGlow }) {
    const { table, width } = figure;
    const light = figure.glow;
    const frame = (Math.random() * NOISE_MASK) | 0;

    for (let i = 0; i < count; i += 1) {
      let a = u[i];
      let b = v[i];
      const ia = ((a * STEPS + 0.5) | 0) * 4;
      const ib = ((b * STEPS + 0.5) | 0) * 4;
      const cna = table[ia];
      const cma = table[ia + 1];
      const cnb = table[ib];
      const cmb = table[ib + 1];
      const f = cna * cmb - cma * cnb;
      const size = Math.abs(f);
      const kind = role[i];
      let height = sway * f;
      let energy;

      if (kind === SAND) {
        const ga = table[ia + 2] * cmb - table[ia + 3] * cnb;
        const gb = cna * table[ib + 3] - cma * table[ib + 2];
        const inverse = 1 / (Math.sqrt(ga * ga + gb * gb) + 1e-4);
        const left = f * inverse - side[i] * width;
        const move = Math.max(-reach, Math.min(reach, left * step)) * inverse;
        a -= move * ga;
        b -= move * gb;
        if (pull > 0) {
          a += (homeU[i] + 0.03 * NOISE[(i + offset) & NOISE_MASK] - a) * pull;
          b += (homeV[i] + 0.03 * NOISE[(i + offset + 1001) & NOISE_MASK] - b) * pull;
        }
        if (tremor > 0) {
          a += tremor * size * NOISE[(i * 3 + frame) & NOISE_MASK];
          b += tremor * size * NOISE[(i * 5 + frame) & NOISE_MASK];
        }
        a = Math.max(LOW, Math.min(HIGH, a));
        b = Math.max(LOW, Math.min(HIGH, b));
        u[i] = a;
        v[i] = b;
        if (hop > 0) height += hop * size * (0.55 + 0.45 * NOISE[(i * 7 + offset) & NOISE_MASK]);
        energy = light * shine[i] * Math.max(0.35, 1 - 13 * Math.abs(left));
      } else {
        energy = kind === RIM ? 0.6 * shine[i] : shine[i] * (0.16 + sheetGlow * size);
      }

      height = y[i] + (height - y[i]) * follow;
      y[i] = height;
      if (data) {
        const o = i * 5;
        data[o] = (2 * a - 1) * HALF;
        data[o + 1] = height;
        data[o + 2] = (2 * b - 1) * HALF;
        data[o + 3] = energy;
        data[o + 4] = 0;
      }
    }
  }

  const still = { pull: 0, step: 0, reach: 0, tremor: 0, hop: 0, sway: 0, follow: 1, sheetGlow: 0 };

  // Straight to the finished figure, for the first view and for reduced motion.
  function layFigure() {
    u.set(homeU);
    v.set(homeV);
    for (let k = 0; k < 24; k += 1) advance(null, { ...still, step: 0.85, reach: 0.06 });
    age = REST;
    dirty = true;
  }

  function shake(data, dt) {
    age += dt;
    const flow = smooth(0.1, 0.34, age);
    const swell = 1 - Math.exp(-age * 12);
    const ringing = swell * Math.exp(-age * 2.2) * (1 - smooth(1.5, 2.2, age));
    const lift = clamp(age / 0.42, 0, 1);
    advance(data, {
      pull: age < 0.28 ? 1 - Math.exp(-dt * 17 * (1 - smooth(0.08, 0.28, age))) : 0,
      step: 1 - Math.exp(-dt * 11 * flow),
      reach: dt * flow * clamp(6 / figure.length, 0.7, 1.8),
      tremor: age < 0.6 ? 0.03 * Math.sqrt(dt) * Math.exp(-age * 5) : 0,
      hop: 0.18 * lift * (1 - lift),
      sway: 0.05 * ringing * Math.cos(omega * age),
      follow: 1 - Math.exp(-dt * 28),
      sheetGlow: 0.3 * ringing,
    });
  }

  function strike(index, { silent = false } = {}) {
    const button = buttons[index];
    button.classList.add("is-down");
    window.setTimeout(() => button.classList.remove("is-down"), 180);
    if (!silent) sound(NOTES[index].semitone);
    figure = FIGURES[index];
    if (env.reduced) {
      layFigure();
      return;
    }
    age = 0;
    offset = (Math.random() * NOISE_MASK) | 0;
    omega = 11 + 0.6 * index;
  }

  // ---------- Keyboard ----------

  const keys = document.createElement("div");
  keys.className = "keys";
  keys.setAttribute("role", "group");
  keys.setAttribute("aria-label", "Piano keys, one octave from middle C");
  const buttons = NOTES.map((note, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = note.black ? "key key-black" : "key";
    if (note.black) button.style.setProperty("--at", note.black);
    button.setAttribute("aria-label", note.name);
    button.textContent = note.key.toUpperCase();
    button.addEventListener("pointerdown", event => {
      event.preventDefault();
      play(index);
    });
    // Keyboard and assistive activation arrive as click with no pointer detail.
    button.addEventListener("click", event => {
      if (event.detail === 0) play(index);
    });
    return button;
  });
  // White keys first so the black keys sit on top of them.
  keys.append(...buttons.filter((_, i) => !NOTES[i].black), ...buttons.filter((_, i) => NOTES[i].black));
  env.stage.append(keys);

  function play(index) {
    demoClock = -1;
    env.interact();
    strike(index);
  }

  function onKeydown(event) {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = event.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const index = NOTES.findIndex(note => note.key === event.key.toLowerCase());
    if (index >= 0) play(index);
  }

  // ---------- Sound ----------

  function ensureAudio() {
    if (audio) {
      if (audio.state === "suspended") audio.resume();
      return;
    }
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    audio = new Context();
    const squash = audio.createDynamicsCompressor();
    output = audio.createGain();
    output.gain.value = 0.5;
    output.connect(squash);
    squash.connect(audio.destination);
  }

  function sound(semitone) {
    ensureAudio();
    if (!audio) return;
    const frequency = MIDDLE_C * Math.pow(2, semitone / 12);
    const start = audio.currentTime;
    const envelope = audio.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(0.32, start + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + RING);
    const soften = audio.createBiquadFilter();
    soften.type = "lowpass";
    soften.frequency.setValueAtTime(3200, start);
    soften.frequency.exponentialRampToValueAtTime(900, start + RING);
    envelope.connect(soften);
    soften.connect(output);
    [
      { type: "triangle", ratio: 1, level: 1 },
      { type: "sine", ratio: 2, level: 0.28 },
      { type: "sine", ratio: 3, level: 0.1 },
    ].forEach(partial => {
      const osc = audio.createOscillator();
      const level = audio.createGain();
      osc.type = partial.type;
      osc.frequency.value = frequency * partial.ratio;
      level.gain.value = partial.level;
      osc.connect(level);
      level.connect(envelope);
      osc.start(start);
      osc.stop(start + RING + 0.05);
    });
  }

  // ---------- Formation ----------

  function stepDemo(dt) {
    if (demoClock < 0) return;
    demoClock += dt;
    if (demoClock < 0.6 + demoIndex * DEMO_GAP) return;
    strike(NOTES.findIndex(note => note.semitone === DEMO[demoIndex]), { silent: true });
    demoIndex += 1;
    if (demoIndex >= DEMO.length) demoClock = -1;
  }

  function update(data, t, dt) {
    stepDemo(dt);
    turn += (turnTarget - turn) * (1 - Math.exp(-dt * 4));
    turnTarget *= Math.exp(-dt * 0.5);
    const angle = turn + (env.reduced ? 0 : 0.3 * Math.sin(t * 0.22));
    camera.eye[0] = Math.sin(angle) * flat;
    camera.eye[2] = Math.cos(angle) * flat;

    if (age < REST) {
      shake(data, dt);
      dirty = age >= REST; // one last frame lays the plate exactly flat
      return true;
    }
    if (!dirty) return false;
    advance(data, still);
    dirty = false;
    return true;
  }

  layFigure();

  return {
    camera,
    gain: 0.5,
    update,
    drag(dx) {
      turnTarget = clamp(turnTarget - dx * 0.006, -1.1, 1.1);
    },
    start() {
      dirty = true;
      if (listening) return;
      window.addEventListener("keydown", onKeydown);
      listening = true;
    },
    stop() {
      demoClock = -1;
      window.removeEventListener("keydown", onKeydown);
      listening = false;
    },
    demo() {
      if (env.reduced) return;
      demoClock = 0;
      demoIndex = 0;
    },
  };
}
