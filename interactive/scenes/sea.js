// Scene 03, the sea. A field of particles riding a sum of deep-water waves, seen
// from just above the surface. One slider sets the significant wave height.
// State names and height bands follow the WMO sea state code (table 3700).

const STATES = [
  { upTo: 0, name: "Calm, glassy", band: "0 m" },
  { upTo: 0.1, name: "Calm, rippled", band: "0 to 0.1 m" },
  { upTo: 0.5, name: "Smooth", band: "0.1 to 0.5 m" },
  { upTo: 1.25, name: "Slight", band: "0.5 to 1.25 m" },
  { upTo: 2.5, name: "Moderate", band: "1.25 to 2.5 m" },
  { upTo: 4, name: "Rough", band: "2.5 to 4 m" },
  { upTo: 6, name: "Very rough", band: "4 to 6 m" },
];
const MAX_HEIGHT = 6;

// Weights sum to 1. Frequency follows the deep-water rule, omega proportional to sqrt(k).
const WAVES = [
  { k: 1.0, dir: 0.12, weight: 0.42, phase: 0.3 },
  { k: 1.7, dir: -0.34, weight: 0.26, phase: 2.1 },
  { k: 2.9, dir: 0.52, weight: 0.17, phase: 4.4 },
  { k: 4.7, dir: -0.15, weight: 0.1, phase: 1.2 },
  { k: 7.6, dir: 0.8, weight: 0.05, phase: 5.3 },
].map(w => ({ ...w, kx: w.k * Math.sin(w.dir), kz: w.k * Math.cos(w.dir), omega: 1.5 * Math.sqrt(w.k) }));

// Sine from a table: about 400,000 evaluations a frame.
const TABLE = 4096;
const SINE = new Float32Array(TABLE);
for (let i = 0; i < TABLE; i += 1) SINE[i] = Math.sin((i / TABLE) * Math.PI * 2);
const TO_INDEX = TABLE / (Math.PI * 2);

function stateFor(height) {
  for (let i = 0; i < STATES.length; i += 1) {
    if (height <= STATES[i].upTo + 1e-9) return i;
  }
  return STATES.length - 1;
}

export default function create(env) {
  const n = env.count;
  const camera = { eye: [0, 0.42, 2.6], target: [0, 0.12, -1.6], fov: 40, focus: 3, blur: 0.22 };

  // The surface is drawn as lines of particles running across the view. The lines
  // are spaced evenly in 1/distance, which spreads them evenly on screen from the
  // foreground to the horizon, and each is as wide as the view at its distance.
  const baseX = new Float32Array(n);
  const baseZ = new Float32Array(n);
  const fade = new Float32Array(n);
  const path = new Float32Array(n);
  const rows = Math.max(40, Math.round(Math.sqrt(n / 6.5)));
  const cols = Math.floor(n / rows);
  // A low sun stands over the horizon; its light lies on the water as a path.
  const SUN = Math.round(n * 0.03);
  const SUN_AT = [5.6, 1.0, -26];
  const sunSide = SUN_AT[0] / (camera.eye[2] - SUN_AT[2]);
  for (let i = SUN; i < n; i += 1) {
    const j = i - SUN;
    const row = Math.min(rows - 1, Math.floor(j / cols));
    const v = (row + 0.5) / rows;
    const u = ((j % cols) + Math.random()) / cols;
    const distance = 1 / (1 / 0.5 + (1 / 18 - 1 / 0.5) * v);
    baseX[i] = (u - 0.5) * 2 * (0.25 + distance * 0.8);
    baseZ[i] = camera.eye[2] - distance;
    fade[i] = 0.5 + 0.5 * Math.min(1, distance / 2.5);
    const off = (baseX[i] - sunSide * distance) / (0.1 + 0.07 * distance);
    path[i] = Math.exp(-off * off) * Math.min(1, distance / 1.5);
  }

  const ui = document.createElement("div");
  ui.className = "scene-ui";
  ui.innerHTML = `
    <div class="control">
      <div class="control-head"><label for="sea-height">Significant wave height</label><output></output></div>
      <input id="sea-height" type="range" min="0" max="${MAX_HEIGHT}" step="0.05" value="1.5">
    </div>
    <div class="readout" aria-hidden="true">
      <span class="readout-label">Sea state</span>
      <span class="readout-value"></span>
      <span class="readout-note"></span>
    </div>`;
  env.stage.append(ui);
  const slider = ui.querySelector("input");
  const output = ui.querySelector("output");
  const valueEl = ui.querySelector(".readout-value");
  const noteEl = ui.querySelector(".readout-note");

  let target = 1.5;
  let height = 1.5;
  let shownState = -1;
  let demoClock = -1;
  let drawn = false;
  let sunDrawn = false;

  function describe() {
    const index = stateFor(target);
    output.textContent = `${target.toFixed(2)} m`;
    slider.setAttribute("aria-valuetext", `${target.toFixed(2)} metres, sea state ${index}, ${STATES[index].name}`);
    if (index === shownState) return;
    shownState = index;
    valueEl.textContent = String(index);
    noteEl.textContent = `${STATES[index].name} · ${STATES[index].band}`;
  }

  function setTarget(value, fromVisitor) {
    target = Math.max(0, Math.min(MAX_HEIGHT, value));
    if (fromVisitor) {
      demoClock = -1;
      env.interact();
    }
    slider.value = String(target);
    describe();
    drawn = false;
  }

  slider.addEventListener("input", () => setTarget(Number(slider.value), true));
  describe();

  function demoHeight(t) {
    if (t < 0.8) return 0.6;
    if (t < 5.5) return 4.8;
    return 1.6;
  }

  function update(data, t, dt) {
    if (demoClock >= 0) {
      demoClock += dt;
      setTarget(demoHeight(demoClock), false);
      if (demoClock > 9) demoClock = -1;
    }
    if (env.reduced) {
      if (drawn) return false;
      height = target;
    } else {
      height += (target - height) * (1 - Math.exp(-dt * 2.2));
    }
    drawn = true;

    const rough = height / MAX_HEIGHT;
    const amplitude = 0.004 + 0.34 * Math.pow(rough, 0.85);
    const crest = 1 - 0.55 * Math.pow(Math.max(0, (height - 1.25) / (MAX_HEIGHT - 1.25)), 0.7);
    const stretch = 1 / (0.75 + 0.9 * rough);
    const glint = 0.25 + 1.5 * Math.pow(rough, 0.6);
    camera.eye[1] = 0.42 + amplitude * 0.95;

    // The five waves are written out by hand below: this loop runs for every
    // particle on every frame.
    const scale = stretch * 2.6 * TO_INDEX;
    const [a, b, c, d, f] = WAVES;
    const ax = a.kx * scale, az = a.kz * scale, ap = (a.phase - a.omega * t) * TO_INDEX;
    const bx = b.kx * scale, bz = b.kz * scale, bp = (b.phase - b.omega * t) * TO_INDEX;
    const cx = c.kx * scale, cz = c.kz * scale, cp = (c.phase - c.omega * t) * TO_INDEX;
    const dx = d.kx * scale, dz = d.kz * scale, dp = (d.phase - d.omega * t) * TO_INDEX;
    const fx = f.kx * scale, fz = f.kz * scale, fp = (f.phase - f.omega * t) * TO_INDEX;
    const aw = a.weight, bw = b.weight, cw = c.weight, dw = d.weight, fw = f.weight;
    const al = aw * a.kz * 0.55, bl = bw * b.kz * 0.55, cl = cw * c.kz * 0.55, dl = dw * d.kz * 0.55, fl = fw * f.kz * 0.55;
    const MASK = TABLE - 1;
    const QUARTER = TABLE / 4;
    const breaking = height > 1.25;

    if (!sunDrawn) {
      for (let i = 0; i < SUN; i += 1) {
        const radius = 0.95 * Math.pow(Math.random(), 0.75);
        const angle = Math.random() * Math.PI * 2;
        const o = i * 5;
        data[o] = SUN_AT[0] + Math.cos(angle) * radius;
        data[o + 1] = SUN_AT[1] + Math.sin(angle) * radius;
        data[o + 2] = SUN_AT[2];
        data[o + 3] = 6 * (1 - 0.6 * radius / 0.95);
        data[o + 4] = 1;
      }
      sunDrawn = true;
    }

    for (let i = SUN; i < n; i += 1) {
      const x = baseX[i];
      const z = baseZ[i];
      const ia = (x * ax + z * az + ap) | 0;
      const ib = (x * bx + z * bz + bp) | 0;
      const ic = (x * cx + z * cz + cp) | 0;
      const id = (x * dx + z * dz + dp) | 0;
      const ie = (x * fx + z * fz + fp) | 0;
      const e = aw * SINE[ia & MASK] + bw * SINE[ib & MASK] + cw * SINE[ic & MASK]
        + dw * SINE[id & MASK] + fw * SINE[ie & MASK];
      const slope = al * SINE[(ia + QUARTER) & MASK] + bl * SINE[(ib + QUARTER) & MASK]
        + cl * SINE[(ic + QUARTER) & MASK] + dl * SINE[(id + QUARTER) & MASK]
        + fl * SINE[(ie + QUARTER) & MASK];
      const o = i * 5;
      data[o] = x;
      data[o + 1] = amplitude * e;
      data[o + 2] = z;
      // Faces that lean toward the viewer catch the light, and past sea state 3
      // the highest crests break white.
      const facing = slope < 0 ? -slope : 0;
      const broken = breaking && e > crest;
      const lit = path[i] * (0.35 + 2.2 * facing);
      data[o + 3] = fade[i] * (broken ? 2.4 : 0.34 + glint * facing * facing) + lit;
      data[o + 4] = broken ? 0 : Math.min(1, path[i] * 1.4);
    }
    return true;
  }

  return {
    camera,
    fill: true,
    centreY: 0.6,
    belowCaption: 0.1,
    palette: { base: [0.72, 0.87, 1.0], accent: [1.0, 0.42, 0.4] },
    gain: 1.5,
    size: 1.15,
    update,
    start() {
      drawn = false;
      sunDrawn = false;
    },
    demo() {
      if (!env.reduced) demoClock = 0;
    },
  };
}
