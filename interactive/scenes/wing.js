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
const INLET_HEIGHT = 2.7;
const PUFF_LIFE = 4;
const PUFF_PLANES = 5;
const PUFF_RADIUS = 0.055;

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
    bound: 0,
  };
}

// w = (zeta - centre) exp(-i alpha) / R = u + iv, d = |w|^2.
// Streamfunction / R = v (1 - 1/d) + k log d. Solve first at the turn u = 0.
function trace(row, offset, field) {
  const { centre, cos, sin, k, h } = field;
  const seed = centre + offset;
  row.bound = Math.abs(offset) < INLET_HEIGHT / ROWS ? 2.5 : 12;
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
  const field = { centre, cos, sin, k, h };
  for (let i = 0; i < ROWS; i += 1) {
    trace(rows[i], INLET_HEIGHT * ((i + 0.5) / ROWS - 0.5), field);
  }
  return field;
}

// Undo the section's pitch and Joukowski map. Only the root outside the
// generating circle is in the flow. Inside the wing both roots are inside.
function inletOffset(x, y, field) {
  const { centre, cos, sin, k } = field;
  const mx = QX + CHORD * (x * cos - y * sin);
  const my = QY + CHORD * (x * sin + y * cos);
  const a = mx * mx - my * my - 4;
  const b = 2 * mx * my;
  const length = Math.hypot(a, b);
  const re = Math.sqrt((length + a) / 2);
  const im = (b < 0 ? -1 : 1) * Math.sqrt((length - a) / 2);
  for (let sign = -1; sign <= 1; sign += 2) {
    const dx = ((mx + sign * re) / 2 - CX) / R;
    const dy = ((my + sign * im) / 2 - CY) / R;
    const d = dx * dx + dy * dy;
    if (d <= 1 + 1e-9) continue;
    const v = dy * cos - dx * sin;
    const level = v * (1 - 1 / d) + k * Math.log(d);

    // Match the streamfunction at the inlet, including its moving centre.
    let seed = v;
    for (let i = 0; i < 5; i += 1) {
      const r2 = INLET * INLET + seed * seed;
      const f = 1 - 1 / r2;
      seed -= (seed * f + k * Math.log(r2) - level) / (f + 2 * seed * (seed / r2 + k) / r2);
    }
    if (d <= INLET * INLET + seed * seed && Math.abs(seed - centre) <= INLET_HEIGHT / 2) return seed - centre;
  }
  return null;
}

function sample(table, q) {
  const i = q | 0;
  return table[i] + (q - i) * (table[i + 1] - table[i]);
}

function advance(rate, q, elapsed, subdivisions, substep) {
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
  return q;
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
      const { rate, x, y, light: power, fastest, bound } = rows[j];
      for (let plane = 0; plane < PLANES; plane += 1) {
        const { chord, pivot, rise, z } = slices[plane];
        const end = Math.floor(flow * (j * PLANES + plane + 1) / (ROWS * PLANES));
        // Constant world wind speed. Bound each midpoint step near the cusp.
        const elapsed = 0.36 * dt * CHORD / (R * chord);
        const subdivisions = Math.ceil(elapsed * fastest / bound);
        const substep = elapsed / (subdivisions || 1);
        for (let i = start; i < end; i += 1) {
          let q = advance(rate, position[i], elapsed, subdivisions, substep);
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

  // Borrow every fortieth tracer, rotating through the sheet. Keep its usual
  // position moving underneath so even rapid taps leave no holes in a row.
  const stride = Math.min(flow, 40);
  const puffSize = stride ? Math.floor(flow / stride) : 0;
  const puffs = Array.from({ length: Math.min(4, stride) }, () => ({
    age: PUFF_LIFE,
    position: new Float64Array(puffSize),
    centres: Array.from({ length: PUFF_PLANES }, newRow),
    tracks: [],
  }));
  let slot = 0;

  function addTrack(puff, hit, row, offset) {
    if (!row) return;
    if (offset !== undefined) trace(row, offset, field);
    let best = Infinity;
    let at = 0;
    for (let i = 0; i <= STEPS; i += 1) {
      const distance = (row.x[i] - hit.x) ** 2 + (row.y[i] - hit.y) ** 2;
      if (distance < best) {
        best = distance;
        at = i;
      }
    }
    if (best > PUFF_RADIUS ** 2 && offset === undefined) return;
    const next = at === STEPS ? at - 1 : at + 1;
    const spacing = Math.hypot(row.x[next] - row.x[at], row.y[next] - row.y[at]);
    const spread = Math.min(18, PUFF_RADIUS / spacing);
    puff.tracks.push({ row, offset, at, spread, slice: slices[hit.plane] });
  }

  function tap(x, y) {
    const { origin, direction } = env.ray(x, y);
    if (!stride || Math.abs(direction[2]) < 1e-8) return;
    const hits = [];
    let best = -1;
    for (let plane = 0; plane < PLANES; plane += 1) {
      const { chord, pivot, rise, z } = slices[plane];
      const t = (z - origin[2]) / direction[2];
      if (t <= 0) continue;
      const u = (origin[0] + direction[0] * t - pivot) / chord;
      const v = (origin[1] + direction[1] * t - rise) / chord;
      const offset = inletOffset(u, v, field);
      if (offset === null) continue;
      hits.push({ plane, x: u, y: v, offset });
      if (best < 0 || Math.abs(z) < Math.abs(slices[best].z)) best = plane;
    }
    if (best < 0) return;

    const puff = puffs[slot % puffs.length];
    puff.tracks.length = 0;
    let planes = 0;
    for (const hit of hits) {
      if (Math.abs(hit.plane - best) > (PUFF_PLANES - 1) / 2) continue;
      // One new streamline through the hit, flanked by existing sheet rows.
      // Stay clear of the singular dividing streamline as the angle changes.
      const offset = (hit.offset < 0 ? -1 : 1) * Math.max(0.04, Math.abs(hit.offset));
      addTrack(puff, hit, puff.centres[planes], offset);
      planes += 1;
      const below = Math.floor((hit.offset / INLET_HEIGHT + 0.5) * ROWS - 0.5);
      addTrack(puff, hit, rows[below]);
      addTrack(puff, hit, rows[below + 1]);
    }
    for (let i = 0; i < puffSize; i += 1) {
      const track = puff.tracks[i % puff.tracks.length];
      const q = track.at + (Math.random() - Math.random()) * track.spread;
      puff.position[i] = Math.max(0, Math.min(STEPS - 1e-6, q));
    }
    puff.slot = slot;
    puff.age = 0;
    slot = (slot + 1) % stride;
    drawn = null;
    env.interact();
  }

  function drawSmoke(data, dt, step, pitched) {
    for (const puff of puffs) {
      if (puff.age >= PUFF_LIFE) continue;
      puff.age += dt;
      if (puff.age >= PUFF_LIFE) continue;
      const fade = 1 - puff.age / PUFF_LIFE;
      const count = puff.tracks.length;
      let live = false;
      for (let j = 0; j < count; j += 1) {
        const { row, slice, offset } = puff.tracks[j];
        if (pitched && offset !== undefined) trace(row, offset, field);
        const { chord, pivot, rise, z } = slice;
        const elapsed = 0.36 * step * CHORD / (R * chord);
        const subdivisions = Math.ceil(elapsed * row.fastest / row.bound);
        const substep = elapsed / (subdivisions || 1);
        for (let i = j; i < puffSize; i += count) {
          if (puff.position[i] >= STEPS) continue;
          const q = advance(row.rate, puff.position[i], elapsed, subdivisions, substep);
          puff.position[i] = q;
          if (q >= STEPS) continue;
          live = true;
          const index = i * stride + puff.slot;
          const o = order[index];
          data[o] = pivot + chord * sample(row.x, q);
          data[o + 1] = rise + chord * sample(row.y, q);
          data[o + 2] = z;
          data[o + 3] = light[index] * (sample(row.light, q) + fade);
          data[o + 4] = fade;
        }
      }
      if (!live) puff.age = PUFF_LIFE;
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
  let shown;
  let angle = 5;
  let yaw = -0.74;
  let drawn = null;
  let field = buildFlow(rows, angle * DEG + TILT);
  seedFlow();

  function setTarget(value) {
    if (value === target) return;
    target = Math.max(-6, Math.min(16, value));
    // Retain sub-step drag and scroll motion, but show the slider's tenths.
    const next = Math.round(target * 10) / 10;
    if (next === shown) return;
    shown = next;
    const lift = liftCoefficient(shown).toFixed(2);
    slider.value = String(shown);
    slider.setAttribute("aria-valuetext", `${shown.toFixed(1)} degrees, lift coefficient ${lift}, ideal flow, no stall`);
    output.textContent = `${shown.toFixed(1)}°`;
    valueEl.textContent = lift;
  }

  slider.addEventListener("input", () => {
    env.interact();
    setTarget(Number(slider.value));
  });
  setTarget(5);

  function update(data, t, dt) {
    const reduced = env.reduced;
    const turn = yaw + (reduced ? 0 : 0.075 * Math.sin(t * 0.31));
    camera.eye[0] = 3.12 * Math.sin(turn);
    camera.eye[2] = 3.12 * Math.cos(turn);
    const previous = angle;
    angle = reduced ? target : angle + (target - angle) * (1 - Math.exp(-dt * 10));
    if (Math.abs(angle - target) < 0.001) angle = target;
    if (drawn !== data || previous !== angle) {
      const alpha = angle * DEG + TILT;
      if (previous !== angle) field = buildFlow(rows, alpha);
      drawWing(data, alpha, liftCoefficient(angle));
    } else if (reduced || !dt) return false;
    const elapsed = reduced ? 0 : dt;
    const step = Math.min(elapsed, 0.05);
    drawFlow(data, step);
    drawSmoke(data, elapsed, step, previous !== angle);
    drawn = data;
    return true;
  }

  return {
    camera,
    palette: { base: [0.88, 0.94, 1.0], accent: [1.0, 0.22, 0.37] },
    gain: 0.86,
    update,
    progress(p) {
      setTarget(-2 + 14 * p * p * (3 - 2 * p));
    },
    tap,
    drag(dx, dy = 0) {
      const turn = Math.max(-1.9, Math.min(1.9, yaw - dx * 0.005));
      const previous = target;
      setTarget(target - dy * 0.08);
      if (turn === yaw && target === previous) return;
      yaw = turn;
      env.interact();
    },
    stop() {
      yaw = -0.74;
      for (const puff of puffs) puff.age = PUFF_LIFE;
      drawn = null;
    },
  };
}
