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
const SEQUENCE = [0, 4, 7, 12, 7, 4, 0, 7, 0];
const FIRST_FIGURE = 7; // the figure lying on the plate before any key is pressed

const HALF = 0.92; // half the plate's side; u and v are x and z mapped to [0, 1]
const LOW = 0.008; // sand stops just short of the rim
const HIGH = 1 - LOW;
const REST = 2.6; // seconds after a strike by which everything lies still
const CHORD_SETTLE = 1; // seconds until the two-mode figure stops moving across the plate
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
function nodalLength(table, second) {
  const grid = 128;
  const at = i => Math.round(((i + 0.37) / grid) * STEPS) * 4;
  const wave = (t, a, b) => t[a] * t[b + 1] - t[a + 1] * t[b];
  const f = (i, j) => wave(table, at(i), at(j)) + (second ? wave(second, at(i), at(j)) : 0);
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

// Short figures get wider, dimmer lines, so all the figures look equally bright.
function makeFigure(table, second = null) {
  const length = nodalLength(table, second);
  const width = clamp(0.07 / length, 0.0065, 0.013);
  return { table, second, length, width, glow: 0.8 * clamp((width * length) / 0.07, 0.4, 1) };
}
const FIGURES = NOTES.map(note => makeFigure(tabulate(...note.mode)));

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
  const jolts = new Float64Array(5 * (NOISE_MASK + 1));
  const chordWave = new Float32Array(count);
  const chordLight = new Float32Array(count);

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
  let passage = -1;
  let scrollAngle = 0;
  const chords = new Map();
  const resting = new Map();
  const held = new Map();
  const flashes = new Array(NOTES.length);
  let listening = false;
  let audio = null;
  let output = null;

  // ---------- Sand ----------

  // The same 2048 noise samples repeat across the plate. Scale them once per frame.
  function prepareJolts(tremor, hop) {
    const frame = passage < 0 ? (Math.random() * NOISE_MASK) | 0 : (age * 1000) | 0;
    for (let i = 0; i <= NOISE_MASK; i += 1) {
      const k = i * 5;
      jolts[k] = 0.03 * NOISE[(i + offset) & NOISE_MASK];
      jolts[k + 1] = 0.03 * NOISE[(i + offset + 1001) & NOISE_MASK];
      jolts[k + 2] = tremor * NOISE[(i * 3 + frame) & NOISE_MASK];
      jolts[k + 3] = tremor * NOISE[(i * 5 + frame) & NOISE_MASK];
      jolts[k + 4] = hop * (0.55 + 0.45 * NOISE[(i * 7 + offset) & NOISE_MASK]);
    }
  }

  // One frame of motion. f / |grad f| estimates the distance to the nearest nodal
  // line, so each grain walks down the gradient by part of that distance. For a
  // chord add both fields and both gradients before taking the distance.
  //   pull   0 to 1, how far grains return toward their (shaken) home positions
  //   step   0 to 1, how much of the remaining distance to a line is covered
  //   reach  longest move allowed
  function advance(data, { pull, step, reach, tremor, hop, sway, follow, sheetGlow }) {
    const { table, second, width, glow } = figure;
    const shaking = pull > 0 || tremor > 0 || hop > 0;
    if (shaking) prepareJolts(tremor, hop);
    // Unlike one eigenmode, a sum can trap grains at nonzero local minima
    // of |f|. Fade those out as the chord settles.
    const settled = second ? smooth(0.5, CHORD_SETTLE, age) : 0;
    const floor = 0.35 * (1 - settled);
    const falloff = 13 + 37 * settled;

    for (let i = 0; i < count; i += 1) {
      let a = u[i];
      let b = v[i];
      const ia = ((a * STEPS + 0.5) | 0) * 4;
      const ib = ((b * STEPS + 0.5) | 0) * 4;
      const cna = table[ia];
      const cma = table[ia + 1];
      const cnb = table[ib];
      const cmb = table[ib + 1];
      let f = cna * cmb - cma * cnb;
      if (second) f += second[ia] * second[ib + 1] - second[ia + 1] * second[ib];
      const size = Math.abs(f);
      const kind = role[i];
      let height = sway * f;
      let energy;

      if (kind === SAND) {
        let ga = table[ia + 2] * cmb - table[ia + 3] * cnb;
        let gb = cna * table[ib + 3] - cma * table[ib + 2];
        if (second) {
          ga += second[ia + 2] * second[ib + 1] - second[ia + 3] * second[ib];
          gb += second[ia] * second[ib + 3] - second[ia + 1] * second[ib + 2];
        }
        const inverse = 1 / (Math.sqrt(ga * ga + gb * gb) + 1e-4);
        const left = f * inverse - side[i] * width;
        const move = Math.max(-reach, Math.min(reach, left * step)) * inverse;
        a -= move * ga;
        b -= move * gb;
        if (shaking) {
          const k = (i & NOISE_MASK) * 5;
          a += (homeU[i] + jolts[k] - a) * pull;
          b += (homeV[i] + jolts[k + 1] - b) * pull;
          a += size * jolts[k + 2];
          b += size * jolts[k + 3];
          height += size * jolts[k + 4];
        }
        a = Math.max(LOW, Math.min(HIGH, a));
        b = Math.max(LOW, Math.min(HIGH, b));
        u[i] = a;
        v[i] = b;
        energy = glow * shine[i] * Math.max(floor, 1 - falloff * Math.abs(left));
      } else {
        energy = kind === RIM ? 0.6 * shine[i] : shine[i] * (0.16 + sheetGlow * size);
      }

      height = y[i] + (height - y[i]) * follow;
      y[i] = height;
      if (data) {
        if (settled === 1) {
          chordWave[i] = f;
          chordLight[i] = energy;
        }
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
    const cached = resting.get(figure);
    if (cached) {
      u.set(cached.u);
      v.set(cached.v);
      y.fill(0);
    } else {
      u.set(homeU);
      v.set(homeV);
      const settle = { ...still, step: 0.85, reach: 0.06 };
      for (let k = 0; k < 24; k += 1) advance(null, settle);
      // Four slots cover the scroll sequence without storing a cloud per chord.
      if (env.reduced) {
        if (resting.size === 4) resting.delete(resting.keys().next().value);
        resting.set(figure, { u: u.slice(), v: v.slice() });
      }
    }
    age = REST;
    dirty = true;
  }

  // Once the chord's lines have settled, only the vertical vibration and
  // the light on the sheet remain. Reuse the field sampled on those lines.
  function ringChord(data, sway, follow, sheetGlow) {
    for (let i = 0; i < count; i += 1) {
      const o = i * 5;
      const f = chordWave[i];
      y[i] += (sway * f - y[i]) * follow;
      data[o] = (2 * u[i] - 1) * HALF;
      data[o + 1] = y[i];
      data[o + 2] = (2 * v[i] - 1) * HALF;
      data[o + 3] = role[i] === SHEET ? shine[i] * (0.16 + sheetGlow * Math.abs(f)) : chordLight[i];
      data[o + 4] = 0;
    }
  }

  function shake(data, dt) {
    // Finish the return home once per scroll strike. The new lines then
    // receive the same grains whether we arrived from above or below.
    const reset = passage >= 0 && age < 0.2 && age + dt >= 0.2;
    const settled = figure.second && age >= CHORD_SETTLE;
    age += dt;
    const flow = smooth(0.1, 0.34, age);
    const swell = 1 - Math.exp(-age * 12);
    const ringing = swell * Math.exp(-age * 2.2) * (1 - smooth(1.5, 2.2, age));
    const sway = 0.05 * ringing * Math.cos(omega * age);
    const follow = 1 - Math.exp(-dt * 28);
    if (settled) {
      ringChord(data, sway, follow, 0.3 * ringing);
      return;
    }
    const lift = clamp(age / 0.42, 0, 1);
    advance(data, {
      pull: reset ? 1 : 1 - Math.exp(-dt * 17 * (1 - smooth(0.08, 0.28, age))),
      step: figure.second && age >= CHORD_SETTLE ? 0 : 1 - Math.exp(-dt * 11 * flow),
      reach: dt * flow * clamp(6 / figure.length, 0.7, 1.8),
      tremor: !reset && age < 0.6 ? 0.03 * Math.sqrt(dt) * Math.exp(-age * 5) : 0,
      hop: 0.18 * lift * (1 - lift),
      sway,
      follow,
      sheetGlow: 0.3 * ringing,
    });
  }

  function figureFor(index, other) {
    if (other < 0) return FIGURES[index];
    const lo = Math.min(index, other);
    const hi = Math.max(index, other);
    const id = lo * NOTES.length + hi;
    if (!chords.has(id)) chords.set(id, makeFigure(FIGURES[lo].table, FIGURES[hi].table));
    return chords.get(id);
  }

  function vibrate(next, index) {
    figure = next;
    if (env.reduced) {
      layFigure();
      return;
    }
    age = 0;
    offset = passage < 0 ? (Math.random() * NOISE_MASK) | 0 : passage * 251;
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
      button.setPointerCapture(event.pointerId);
      play(index, event.pointerId);
    });
    const lift = event => release(event.pointerId);
    button.addEventListener("pointerup", lift);
    button.addEventListener("pointercancel", lift);
    button.addEventListener("lostpointercapture", lift);
    // Keyboard and assistive activation arrive as click with no pointer detail.
    button.addEventListener("click", event => {
      if (event.detail === 0) play(index);
    });
    return button;
  });
  // White keys first so the black keys sit on top of them.
  keys.append(...buttons.filter((_, i) => !NOTES[i].black), ...buttons.filter((_, i) => NOTES[i].black));
  env.stage.append(keys);

  function unlight(index) {
    window.clearTimeout(flashes[index]);
    buttons[index].classList.remove("is-down");
  }

  function flash(index) {
    window.clearTimeout(flashes[index]);
    buttons[index].classList.add("is-down");
    flashes[index] = window.setTimeout(() => unlight(index), 180);
  }

  function otherKey(index) {
    let other = -1;
    for (const key of held.values()) {
      if (key !== index) other = key;
    }
    return other;
  }

  function play(index, source) {
    env.interact();
    if (passage >= 0) unlight(SEQUENCE[passage]);
    passage = -1;
    if (source !== undefined) held.set(source, index);
    flash(index);
    sound(NOTES[index].semitone);
    vibrate(figureFor(index, source === undefined ? -1 : otherKey(index)), index);
  }

  function release(source) {
    if (!held.delete(source) || !held.size) return;
    const index = otherKey(-1);
    const next = figureFor(index, otherKey(index));
    if (next === figure) return;
    env.interact();
    vibrate(next, index);
  }

  function resetKeys() {
    held.clear();
    buttons.forEach((_, i) => unlight(i));
  }

  function onKeydown(event) {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = event.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const index = NOTES.findIndex(note => note.key === event.key.toLowerCase());
    if (index >= 0) play(index, event.key.toLowerCase());
  }

  function onKeyup(event) {
    release(event.key.toLowerCase());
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

  function progress(p) {
    scrollAngle = 0.3 * Math.sin(0.22 * 11 * p);
    const next = Math.min(SEQUENCE.length - 1, Math.floor(p * SEQUENCE.length));
    if (next === passage) {
      if (env.reduced && age < REST) layFigure();
      return;
    }
    if (passage >= 0) unlight(SEQUENCE[passage]);
    passage = next;
    const index = SEQUENCE[passage];
    flash(index);
    vibrate(FIGURES[index], index);
  }

  function update(data, t, dt) {
    if (env.reduced) {
      turn = turnTarget;
    } else {
      turn += (turnTarget - turn) * (1 - Math.exp(-dt * 4));
      turnTarget *= Math.exp(-dt * 0.5);
    }
    const angle = turn + (env.reduced ? 0 : scrollAngle);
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
    progress,
    tap(x, y) {
      const box = env.stage.getBoundingClientRect();
      if (!box.width) return;
      play(clamp(Math.floor(((x - box.left) / box.width) * NOTES.length), 0, NOTES.length - 1));
    },
    drag(dx) {
      const next = clamp(turnTarget - dx * 0.006, -1.1, 1.1);
      if (turnTarget === next) return;
      env.interact();
      turnTarget = next;
    },
    start() {
      dirty = true;
      if (listening) return;
      window.addEventListener("keydown", onKeydown);
      window.addEventListener("keyup", onKeyup);
      window.addEventListener("blur", resetKeys);
      listening = true;
    },
    stop() {
      passage = -1;
      turn = turnTarget = 0;
      resetKeys();
      window.removeEventListener("keydown", onKeydown);
      window.removeEventListener("keyup", onKeyup);
      window.removeEventListener("blur", resetKeys);
      listening = false;
    },
  };
}
