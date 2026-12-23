// Scene 02, flight. Each spanwise slice shares the same Joukowski flow.
// Lengths in the circle plane are in units of R, and the free stream has speed 1.

const DEG = Math.PI / 180;
const CX = -0.095;
const CY = 0.074;
const R = Math.hypot(1 - CX, CY);
const BETA = Math.atan2(CY, 1 - CX);
const ROOT = 1.05;
const HALF_SPAN = 0.85;
const PLANES = 28;
const ROWS = 14;
const STEPS = 512;
const INLET = 3.2;

function surface(t) {
  const x = CX + R * Math.cos(t);
  const y = CY + R * Math.sin(t);
  const inv = 1 / (x * x + y * y);
  return { x: x * (1 + inv), y: y * (1 - inv) };
}

// The nose is the point farthest from the mapped cusp (2, 0).
function findNose() {
  function distance(t) {
    const p = surface(t);
    return Math.hypot(2 - p.x, p.y);
  }
  let lo = Math.PI / 2;
  let hi = Math.PI * 1.5;
  for (let i = 0; i < 52; i += 1) {
    const third = (hi - lo) / 3;
    if (distance(lo + third) < distance(hi - third)) lo += third;
    else hi -= third;
  }
  return surface((lo + hi) / 2);
}

const NOSE = findNose();
const CHORD = Math.hypot(2 - NOSE.x, NOSE.y);
const TILT = Math.atan2(-NOSE.y, 2 - NOSE.x);
const QX = 0.75 * NOSE.x + 0.5;
const QY = 0.75 * NOSE.y;
const CUSP = { x: 2, y: 0 };

function liftCoefficient(angle) {
  return 8 * Math.PI * R * Math.sin(angle * DEG + TILT + BETA) / CHORD;
}

function section(s) {
  return {
    chord: ROOT * (1 - 0.45 * s * s),
    pivot: -ROOT / 4 + 0.23 * s * s,
    rise: 0.08 * s * s * s * s,
    z: HALF_SPAN * s,
  };
}

function newRow() {
  return {
    x: new Float32Array(STEPS + 1),
    y: new Float32Array(STEPS + 1),
    light: new Float32Array(STEPS + 1),
    rate: new Float32Array(STEPS + 1),
    fastest: 0,
  };
}

// w = (zeta - centre) exp(-i alpha) / R = u + iv, d = |w|^2.
// Streamfunction / R = v (1 - 1/d) + k log d. Solve first at the turn u = 0.
function trace(row, seed, cos, sin, k, h) {
  const inlet = INLET * INLET + seed * seed;
  const level = seed * (1 - 1 / inlet) + k * Math.log(inlet);
  const slope = Math.sign(level) * k;
  let r = 1 + Math.abs(level) / 2;
  for (let i = 0; i < 6; i += 1) {
    r -= (r - 1 / r + 2 * slope * Math.log(r) - Math.abs(level)) / (1 + 1 / (r * r) + 2 * slope / r);
  }

  // The signed coordinate p = sign(u) sqrt(d - r^2) passes smoothly through
  // the turn. Stepping p keeps a tracer on its streamline even as the wing pitches.
  const limit = Math.sqrt(inlet - r * r);
  row.fastest = 0;
  for (let i = 0; i <= STEPS; i += 1) {
    // A cubic grid spends more samples on the bends around the nose and cusp.
    const t = 2 * i / STEPS - 1;
    const p = limit * t * (0.3 + 0.7 * t * t);
    const dp = 2 * limit * (0.3 + 2.1 * t * t) / STEPS;
    const d = r * r + p * p;
    const f = 1 - 1 / d;
    const v = (level - k * Math.log(d)) / f;
    const u = Math.sign(p) * Math.sqrt(Math.max(0, d - v * v));
    const x = CX + R * (u * cos - v * sin);
    const y = CY + R * (u * sin + v * cos);
    const a = x * x + y * y;
    const near = (x - 1) * (x - 1) + y * y;
    const far = (x + 1) * (x + 1) + y * y;
    const mx = x * (1 + 1 / a) - QX;
    const my = y * (1 - 1 / a) - QY;
    row.x[i] = (mx * cos + my * sin) / CHORD;
    row.y[i] = (my * cos - mx * sin) / CHORD;

    // Project dzeta/dt = conj(F') / |J'|^2 onto p. The vortex is tangential,
    // so p dp/dt = u f / |J'|^2. At p = 0 use the limit of u/p.
    const ratio = p === 0 ? Math.sqrt((d + 1 + 2 * k * v) / (d - 1)) : u / p;
    row.rate[i] = ratio * f * a * a / (near * far * dp);
    row.fastest = Math.max(row.fastest, row.rate[i]);

    // |F'/J'|^2 after cancelling their common zero at the trailing edge.
    const speed2 = ((u + h) * (u + h) + (v + k) * (v + k)) * a * a / (R * R * d * d * far);
    const fade = Math.min(1, i / 24, (STEPS - i) / 24);
    row.light[i] = fade * Math.min(1.5, 0.09 + 0.45 * speed2);
  }
}

function buildFlow(rows, alpha) {
  const cos = Math.cos(alpha);
  const sin = Math.sin(alpha);
  const k = Math.sin(alpha + BETA);
  const h = Math.cos(alpha + BETA);
  // Even inlet heights, half a spacing either side of the dividing streamline.
  let centre = 0;
  for (let i = 0; i < 7; i += 1) {
    const d = INLET * INLET + centre * centre;
    centre = -k * Math.log(d) / (1 - 1 / d);
  }
  for (let i = 0; i < ROWS; i += 1) {
    trace(rows[i], centre + 2.7 * ((i + 0.5) / ROWS - 0.5), cos, sin, k, h);
  }
}

function sample(table, q) {
  const i = q | 0;
  return table[i] + (q - i) * (table[i + 1] - table[i]);
}

export default function create(env) {
  const n = env.count;
  const camera = { eye: [-2.1, 0.95, 2.3], target: [0, 0, 0], fov: 34, blur: 0.76 };
  const wing = Math.round(0.2 * n);
  const arrow = Math.round(0.006 * n);
  const flow = n - wing - arrow;
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i += 1) {
    const j = Math.floor(Math.random() * (i + 1));
    order[i] = order[j];
    order[j] = i * 5;
  }

  const skin = new Float32Array(wing * 6);
  for (let i = 0; i < wing; i += 1) {
    const pick = Math.random();
    const tip = pick < 0.07;
    const edge = pick >= 0.07 && pick < 0.21;
    const s = tip ? (i % 2 ? 1 : -1) : 2 * Math.random() - 1;
    const slice = section(s);
    const t = 2 * Math.PI * Math.random();
    const point = edge ? (i % 2 ? NOSE : CUSP) : surface(t - BETA);
    skin[i * 6] = (point.x - QX) * slice.chord / CHORD;
    skin[i * 6 + 1] = (point.y - QY) * slice.chord / CHORD;
    skin[i * 6 + 2] = slice.z;
    skin[i * 6 + 3] = tip || edge ? 1.24 : 0.75 + 0.23 * Math.sin(t) + 0.15 * Math.random();
    skin[i * 6 + 4] = slice.pivot;
    skin[i * 6 + 5] = slice.rise;
  }

  const cone = new Float32Array(arrow * 3);
  const shaftCount = Math.floor(0.62 * arrow);
  for (let i = 0; i < arrow; i += 1) {
    const t = Math.random() * 2 * Math.PI;
    const radius = Math.sqrt(Math.random());
    const shaft = i < shaftCount;
    const u = shaft ? i / shaftCount : Math.sqrt((i - shaftCount) / (arrow - shaftCount));
    cone[i * 3] = radius * Math.cos(t);
    cone[i * 3 + 1] = u;
    cone[i * 3 + 2] = radius * Math.sin(t);
  }

  function drawWing(data, alpha, lift) {
    const cos = Math.cos(alpha);
    const sin = Math.sin(alpha);
    for (let i = 0; i < wing; i += 1) {
      const o = order[flow + i];
      const x = skin[i * 6];
      const y = skin[i * 6 + 1];
      data[o] = skin[i * 6 + 4] + x * cos + y * sin;
      data[o + 1] = skin[i * 6 + 5] + y * cos - x * sin;
      data[o + 2] = skin[i * 6 + 2];
      data[o + 3] = skin[i * 6 + 3];
      data[o + 4] = 0;
    }

    const length = 0.31 * Math.abs(lift);
    const head = Math.min(0.09, 0.48 * length);
    const glow = Math.min(1.6, 2.6 * Math.sqrt(length));
    for (let i = 0; i < arrow; i += 1) {
      const o = order[flow + wing + i];
      const shaft = i < shaftCount;
      const u = cone[i * 3 + 1];
      const radius = shaft ? 0.005 : 0.51 * head * u;
      data[o] = -ROOT / 4 + radius * cone[i * 3];
      data[o + 1] = Math.sign(lift) * (shaft ? u * (length - head) : length - head * u);
      data[o + 2] = radius * cone[i * 3 + 2];
      data[o + 3] = glow;
      data[o + 4] = 1;
    }
  }

  const rows = Array.from({ length: ROWS }, newRow);
  const slices = Array.from({ length: PLANES }, (_, i) => section((2 * i + 1) / PLANES - 1));
  // Keep the fractional index below STEPS. Float32 can round it up at the outlet.
  const position = new Float64Array(flow);
  const light = new Float32Array(flow);

  // Integrate reciprocal velocity once to distribute the first frame in travel time.
  function seedFlow() {
    const time = new Float64Array(STEPS + 1);
    let start = 0;
    for (let j = 0; j < ROWS; j += 1) {
      const rate = rows[j].rate;
      for (let i = 1; i <= STEPS; i += 1) {
        time[i] = time[i - 1] + 0.5 / rate[i - 1] + 0.5 / rate[i];
      }
      for (let plane = 0; plane < PLANES; plane += 1) {
        const end = Math.floor(flow * (j * PLANES + plane + 1) / (ROWS * PLANES));
        let at = 0;
        for (let i = start; i < end; i += 1) {
          const t = (i - start + Math.random()) * time[STEPS] / (end - start);
          while (time[at + 1] < t) at += 1;
          position[i] = at + (t - time[at]) / (time[at + 1] - time[at]);
          light[i] = (plane % 5 === 1 ? 1.1 : 0.55) * (0.7 + 0.6 * Math.random());
        }
        start = end;
      }
    }
  }

  function drawFlow(data, dt) {
    let start = 0;
    for (let j = 0; j < ROWS; j += 1) {
      const { rate, x, y, light: power, fastest } = rows[j];
      const bound = Math.abs(j + 0.5 - ROWS / 2) < 1 ? 2.5 : 12;
      for (let plane = 0; plane < PLANES; plane += 1) {
        const { chord, pivot, rise, z } = slices[plane];
        const end = Math.floor(flow * (j * PLANES + plane + 1) / (ROWS * PLANES));
        // Constant world wind speed. Bound each midpoint step near the cusp.
        const elapsed = 0.36 * dt * CHORD / (R * chord);
        const subdivisions = Math.ceil(elapsed * fastest / bound);
        const substep = elapsed / (subdivisions || 1);
        for (let i = start; i < end; i += 1) {
          let q = position[i];
          const v = sample(rate, q);
          if (subdivisions > 1 && Math.abs(q - STEPS / 2) < STEPS / 4) {
            q += substep * sample(rate, q + 0.5 * substep * v);
            for (let k = 1; k < subdivisions; k += 1) {
              const mid = q + 0.5 * substep * sample(rate, q);
              q += substep * sample(rate, mid);
            }
          } else {
            const mid = q + 0.5 * elapsed * v;
            q += elapsed * sample(rate, mid >= STEPS ? mid - STEPS : mid);
          }
          if (q >= STEPS) q -= STEPS;
          position[i] = q;
          const o = order[i];
          const a = q | 0;
          const f = q - a;
          data[o] = pivot + chord * (x[a] + (x[a + 1] - x[a]) * f);
          data[o + 1] = rise + chord * (y[a] + (y[a + 1] - y[a]) * f);
          data[o + 2] = z;
          data[o + 3] = light[i] * (power[a] + (power[a + 1] - power[a]) * f);
          data[o + 4] = 0;
        }
        start = end;
      }
    }
  }

  env.stage.classList.add("wing-stage");
  const ui = document.createElement("div");
  ui.className = "scene-ui";
  ui.innerHTML = `
    <style>.wing-stage { touch-action: pan-y pinch-zoom; }</style>
    <div class="control">
      <div class="control-head"><label for="wing-angle">Angle of attack</label><output></output></div>
      <input id="wing-angle" type="range" min="-6" max="16" step="0.1" value="5">
    </div>
    <div class="readout" aria-hidden="true">
      <span class="readout-label">Lift coefficient</span>
      <span class="readout-value"></span>
      <span class="readout-note">ideal flow, no stall</span>
    </div>`;
  env.stage.append(ui);
  const slider = ui.querySelector("input");
  const output = ui.querySelector("output");
  const valueEl = ui.querySelector(".readout-value");
  let target;
  let angle = 5;
  let yaw = -0.74;
  let demoClock = -1;
  let drawn = null;
  buildFlow(rows, angle * DEG + TILT);
  seedFlow();

  function setTarget(value) {
    const next = Math.max(-6, Math.min(16, Math.round(value * 10) / 10));
    if (next === target) return;
    target = next;
    const lift = liftCoefficient(target).toFixed(2);
    slider.value = String(target);
    slider.setAttribute("aria-valuetext", `${target.toFixed(1)} degrees, lift coefficient ${lift}, ideal flow, no stall`);
    output.textContent = `${target.toFixed(1)}°`;
    valueEl.textContent = lift;
  }

  function interrupt() {
    demoClock = -1;
    env.interact();
  }

  env.stage.addEventListener("pointerdown", interrupt);
  slider.addEventListener("keydown", interrupt);
  slider.addEventListener("input", () => {
    interrupt();
    setTarget(Number(slider.value));
  });
  setTarget(5);

  function update(data, t, dt) {
    const reduced = env.reduced;
    if (reduced || !env.playing) demoClock = -1;
    if (demoClock >= 0) {
      demoClock += dt;
      const up = Math.min(1, Math.max(0, (demoClock - 0.6) / 3.2));
      const back = Math.min(1, Math.max(0, (demoClock - 4.1) / 2.6));
      setTarget(2 + 5 * (1 - Math.cos(Math.PI * up)) - 3.5 * (1 - Math.cos(Math.PI * back)));
      if (demoClock >= 6.7) demoClock = -1;
    }
    const turn = yaw + (reduced ? 0 : 0.075 * Math.sin(t * 0.31));
    camera.eye[0] = 3.12 * Math.sin(turn);
    camera.eye[2] = 3.12 * Math.cos(turn);
    const previous = angle;
    angle = reduced ? target : angle + (target - angle) * (1 - Math.exp(-dt * 10));
    if (Math.abs(angle - target) < 0.001) angle = target;
    if (drawn !== data || previous !== angle) {
      const alpha = angle * DEG + TILT;
      if (previous !== angle) buildFlow(rows, alpha);
      drawWing(data, alpha, liftCoefficient(angle));
    } else if (reduced || !dt) return false;
    drawFlow(data, reduced ? 0 : Math.min(dt, 0.05));
    drawn = data;
    return true;
  }

  return {
    camera,
    palette: { base: [0.88, 0.94, 1.0], accent: [1.0, 0.22, 0.37] },
    gain: 0.86,
    update,
    drag(dx) {
      interrupt();
      yaw = Math.max(-1.9, Math.min(1.9, yaw - dx * 0.005));
    },
    stop() {
      demoClock = -1;
    },
    demo() {
      if (env.reduced) return;
      demoClock = 0;
      setTarget(2);
    },
  };
}
