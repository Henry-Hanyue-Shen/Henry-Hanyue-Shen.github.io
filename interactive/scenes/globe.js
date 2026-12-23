// Scene 07, places. The Pacific faces the opening camera. Each journey belongs
// to its destination, including the four still to come.
const RAD = Math.PI / 180;
const TAU = 2 * Math.PI;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const EARTH = 0.92;
const CITY = 0.933;
const RING = 0.019;
const STEPS = 1024;
const DISTANCE = 3.68;
const MERIDIAN = 120;

const STOPS = [
  ["Shanghai", 31.23, 121.47, "Home", null],
  ["Pasadena", 34.15, -118.14, "Summer 2023 · Caltech", 0],
  ["Hoboken", 40.74, -74.03, "Since 2025 · Stevens Institute of Technology", 0],
  ["Sanya", 18.25, 109.51, "May 2026 · IEEE OCEANS", 2],
  ["Bellevue", 47.61, -122.20, "July 2026 · ASME FEDSM", 2],
  ["Vancouver", 49.28, -123.12, "November 2026 · ASME IMECE", 2],
  ["Valletta", 35.90, 14.51, "February 2027 · VISAPP, papers accepted", 2],
  ["Exeter", 50.72, -3.53, "April 2027 · EMO, paper accepted", 2],
  ["The Hague", 52.08, 4.31, "June 2027 · OMAE, abstract accepted", 2],
  ["Osaka", 34.69, 135.50, "June 2027 · ISOPE, abstract accepted", 2],
].map(([city, lat, lon, note, from], index) => {
  const angle = (lon - MERIDIAN) * RAD;
  const c = Math.cos(lat * RAD);
  const s = Math.sin(lat * RAD);
  const normal = [c * Math.sin(angle), s, c * Math.cos(angle)];
  const east = [Math.cos(angle), 0, -Math.sin(angle)];
  const north = [-s * Math.sin(angle), c, -s * Math.cos(angle)];
  return { city, note, from, angle, normal, east, north, upcoming: index >= 6 };
});

const GRID = [];
for (let i = 0; i < 12; i += 1) GRID.push({ lon: i * 30 * RAD, length: Math.PI });
for (let i = -2; i <= 2; i += 1) GRID.push({ lat: i * 30 * RAD, length: TAU * Math.cos(i * 30 * RAD) });

// Give each line the same density, rounding cumulative counts to use every slot.
function distribute(lines, start, end, fill) {
  const total = lines.reduce((sum, line) => sum + line.length, 0);
  let sum = 0;
  let first = start;
  for (const line of lines) {
    sum += line.length;
    const next = start + Math.round((end - start) * sum / total);
    fill(line, first, next - first);
    first = next;
  }
}

function journey(stop) {
  const a = STOPS[stop.from].normal;
  const b = stop.normal;
  const length = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
  const sine = Math.sin(length);
  const across = [
    (a[1] * b[2] - a[2] * b[1]) / sine,
    (a[2] * b[0] - a[0] * b[2]) / sine,
    (a[0] * b[1] - a[1] * b[0]) / sine,
  ];
  const lift = 0.074 * Math.sin(length / 2);
  const path = new Float32Array((STEPS + 1) * 3);
  for (let i = 0; i <= STEPS; i += 1) {
    // Spherical interpolation, with the lift vanishing at both cities.
    const u = i / STEPS;
    const scale = (CITY + lift * Math.sin(Math.PI * u)) / sine;
    const left = scale * Math.sin((1 - u) * length);
    const right = scale * Math.sin(u * length);
    for (let k = 0; k < 3; k += 1) path[i * 3 + k] = left * a[k] + right * b[k];
  }
  return { stop, length, path, across };
}

function makeGlobe(n) {
  const order = new Uint32Array(n);
  const base = new Float32Array(n * 5);
  for (let i = 0; i < n; i += 1) {
    const j = Math.floor(Math.random() * (i + 1));
    order[i] = order[j];
    order[j] = i * 5;
  }

  function point(i, y, lon, radius, energy) {
    const at = order[i];
    const width = radius * Math.sqrt(1 - y * y);
    base[at] = width * Math.sin(lon);
    base[at + 1] = radius * y;
    base[at + 2] = width * Math.cos(lon);
    base[at + 3] = energy;
  }

  const shell = Math.round(n * 0.6);
  const cities = Math.round(n * 0.85);
  const perCity = Math.round(n * 0.0014);
  const streams = cities + STOPS.length * perCity;
  for (let i = 0; i < shell; i += 1) {
    const y = 1 - 2 * (i + 0.5) / shell;
    point(i, y, i * GOLDEN, EARTH + (Math.random() - 0.5) * 0.007, 0.2 + 0.18 * Math.random());
  }
  distribute(GRID, shell, cities, (line, first, count) => {
    for (let i = 0; i < count; i += 1) {
      const u = (i + 0.5) / count;
      const lat = line.lat ?? Math.PI * (u - 0.5);
      point(first + i, Math.sin(lat), line.lon ?? TAU * u, EARTH, 0.49 + 0.13 * Math.random());
    }
  });

  // Opposite pairs keep the centre of even a tiny disc at the given coordinates.
  STOPS.forEach((stop, index) => {
    for (let i = 0; i < perCity; i += 1) {
      const at = order[cities + index * perCity + i];
      const pair = i >> 1;
      const r = stop.upcoming ? RING : 0.012 * Math.sqrt((2 * pair + 1) / perCity);
      const angle = stop.upcoming ? TAU * i / perCity : pair * GOLDEN + (i % 2) * Math.PI;
      const radius = !stop.upcoming && 2 * pair + 1 === perCity ? 0 : r;
      const east = radius * Math.cos(angle);
      const north = radius * Math.sin(angle);
      for (let k = 0; k < 3; k += 1) {
        base[at + k] = CITY * stop.normal[k] + east * stop.east[k] + north * stop.north[k];
      }
      base[at + 3] = stop.upcoming ? 0.84 : 1.15 - 30 * radius;
    }
  });

  const routes = STOPS.slice(1).map(journey);
  const seeds = new Float32Array((n - streams) * 3);
  distribute(routes, streams, n, (route, first, count) => {
    const dashed = route.stop.upcoming;
    // Leave the middle of a hollow marker clear. Each moving dash gets a bright tip.
    route.span = route.length - (dashed ? RING / CITY : 0);
    route.phase = Math.random();
    route.first = first;
    route.end = first + count;
    const groups = Math.round(route.span / (dashed ? 0.105 : 0.36));
    for (let i = 0; i < count; i += 1) {
      const at = (first + i - streams) * 3;
      const phase = (i + Math.random()) * groups / count;
      const v = phase - Math.floor(phase);
      seeds[at] = (Math.floor(phase) + v * (dashed ? 0.54 : 1)) / groups;
      // Spread across the great-circle plane, keeping the crest inside the unit sphere.
      seeds[at + 1] = (0.002 + 0.009 * Math.random() * (1 - v)) * (Math.random() - 0.5);
      seeds[at + 2] = dashed ? 0.39 + 0.25 * v : 0.5 + 0.48 * v ** 8;
    }
  });

  function highlight(data, stop) {
    for (let i = cities; i < streams; i += 1) {
      const at = order[i];
      const selected = STOPS[Math.floor((i - cities) / perCity)] === stop;
      data[at + 3] = base[at + 3] * (selected ? 1.5 : 1);
      data[at + 4] = selected ? 1 : 0;
    }
  }

  function flowRoute(data, route, time, stop) {
    const path = route.path;
    const across = route.across;
    const shift = (route.phase + time * 0.105 / route.span) % 1;
    const limit = STEPS * route.span / route.length;
    const selected = route.stop === stop;
    for (let i = route.first; i < route.end; i += 1) {
      const at = order[i];
      const seed = (i - streams) * 3;
      const offset = seeds[seed + 1];
      const phase = seeds[seed] + shift;
      const u = (phase >= 1 ? phase - 1 : phase) * limit;
      const p = (u | 0) * 3;
      const f = u - (u | 0);
      data[at] = path[p] + f * (path[p + 3] - path[p]) + offset * across[0];
      data[at + 1] = path[p + 1] + f * (path[p + 4] - path[p + 1]) + offset * across[1];
      data[at + 2] = path[p + 2] + f * (path[p + 5] - path[p + 2]) + offset * across[2];
      // Fade into the hub so the seven departures don't wash out Hoboken.
      const fade = Math.min(1, u * route.length / (STEPS * 0.06));
      data[at + 3] = seeds[seed + 2] * (selected ? 1.72 : 1) * (0.2 + 0.8 * fade);
      data[at + 4] = selected ? 1 : 0;
    }
  }

  function flow(data, time, stop) {
    for (let i = 0; i < routes.length; i += 1) flowRoute(data, routes[i], time, stop);
  }

  // Prepare the first frame before scrolling brings the globe into view.
  flow(base, 0, STOPS[0]);
  return { base, highlight, flow };
}

export default function create(env) {
  const globe = makeGlobe(env.count);
  const camera = { eye: [0, 0, 0], target: [0, 0, 0], fov: 32, focus: 3.06, blur: 0.62 };
  const style = document.createElement("style");
  style.textContent = `
    .places-globe { cursor: grab; touch-action: pan-y pinch-zoom; }
    .places-globe:active { cursor: grabbing; }
    .places-globe .scene-ui { min-height: 110px; gap: var(--s-5); cursor: auto; }
    .places-globe .control { flex: none; width: min(40%, 320px); }
    .places-globe .readout { align-self: flex-start; }
    .places-globe .readout-value { font-size: clamp(2rem, 3.2vw, 2.75rem); }
    .places-globe .readout-note { line-height: 1.35; white-space: normal; text-wrap: balance; }
    .places-globe .city-label {
      position: fixed; top: 0; left: 0; pointer-events: none; white-space: nowrap;
      font-size: 14px; color: var(--paper); text-shadow: 0 0 3px var(--ink), 0 0 8px var(--ink);
    }
    .places-globe .city-preview { font-size: 12px; }
    @media (max-width: 720px) {
      .places-globe.stage { min-height: max(50svh, 200px + 28vh); }
      .places-globe .scene-ui { min-height: 176px; gap: var(--s-2); }
      .places-globe .control { width: 100%; }
    }`;
  const ui = document.createElement("div");
  ui.className = "scene-ui";
  ui.innerHTML = `
    <div class="control">
      <div class="control-head"><label for="globe-stop">Stop</label></div>
      <input id="globe-stop" type="range" min="1" max="${STOPS.length}" step="1" value="1">
    </div>
    <div class="readout" aria-hidden="true">
      <span class="readout-label"></span>
      <span class="readout-value"></span>
      <span class="readout-note"></span>
    </div>`;
  const tag = document.createElement("span");
  tag.className = "city-label";
  tag.setAttribute("aria-hidden", "true");
  tag.hidden = true;
  const preview = document.createElement("span");
  preview.className = "city-label city-preview";
  preview.setAttribute("aria-hidden", "true");
  preview.hidden = true;
  env.stage.classList.add("places-globe");
  env.stage.append(style, ui, tag, preview);
  const slider = ui.querySelector("input");
  const label = ui.querySelector(".readout-label");
  const value = ui.querySelector(".readout-value");
  const note = ui.querySelector(".readout-note");

  let current = STOPS[0];
  let angle = current.angle;
  let turn = null;
  let speed = 0;
  let held = false;
  let idle = 0;
  let active = true;
  let mouseX = null;
  let mouseY = null;
  let time = 0;
  let buffer = null;
  let shown = null;

  function select(index) {
    current = STOPS[index];
    slider.value = String(index + 1);
    label.textContent = `Stop ${index + 1} of ${STOPS.length}`;
    value.textContent = tag.textContent = current.city;
    note.textContent = current.note;
    slider.setAttribute("aria-valuetext", `${label.textContent}, ${current.city}, ${current.note}`);
    const delta = current.angle - angle;
    const distance = Math.atan2(Math.sin(delta), Math.cos(delta));
    turn = { start: angle, distance, elapsed: 0 };
    speed = idle = 0;
  }

  function choose(index) {
    env.interact();
    select(index);
  }

  env.stage.addEventListener("gotpointercapture", () => (held = true));
  env.stage.addEventListener("lostpointercapture", () => (held = false));
  env.stage.addEventListener("pointermove", event => {
    if (!active || event.pointerType !== "mouse") return;
    if (event.target && event.target !== env.stage) return clearHover();
    mouseX = event.clientX;
    mouseY = event.clientY;
    hover();
  });
  env.stage.addEventListener("pointerleave", event => {
    if (event.pointerType === "mouse") clearHover();
  });
  slider.addEventListener("input", () => choose(Number(slider.value) - 1));
  select(0);

  function orbit(dt) {
    if (env.reduced) {
      if (turn) angle = current.angle;
      turn = null;
      speed = 0;
    } else if (turn) {
      turn.elapsed += dt;
      const u = Math.min(1, turn.elapsed / 0.82);
      angle = u === 1 ? current.angle : turn.start + turn.distance * u * u * (3 - 2 * u);
      if (u === 1) turn = null;
    } else if (env.taken) {
      idle += dt;
      const drift = !held && idle > 2 ? -0.032 : 0;
      speed += (drift - speed) * (1 - Math.exp(-5 * dt));
      if (!held) angle += speed * dt;
    }
    camera.eye[0] = DISTANCE * Math.cos(20 * RAD) * Math.sin(angle);
    camera.eye[1] = DISTANCE * Math.sin(20 * RAD);
    camera.eye[2] = DISTANCE * Math.cos(20 * RAD) * Math.cos(angle);
  }
  orbit(0);

  function projectStop(stop) {
    const [x, y, z] = stop.normal;
    const eye = camera.eye;
    const facing = x * eye[0] + y * eye[1] + z * eye[2];
    if (facing <= CITY) return null;
    const p = env.project(CITY * x, CITY * y, CITY * z);
    return p.visible ? p : null;
  }

  function pick(x, y) {
    let best = 30 * 30;
    let index = -1;
    for (let i = 0; i < STOPS.length; i += 1) {
      const p = projectStop(STOPS[i]);
      if (!p) continue;
      const distance = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (distance > best) continue;
      best = distance;
      index = i;
    }
    return index;
  }

  function placeLabel(el, p) {
    el.hidden = !p;
    if (!p) return;
    // Swing the names to the left near the right edge, preview above the marker.
    const side = Math.max(-1, Math.min(1, 1 + (env.project(0, 0, 0).x - p.x) / 72));
    const dx = 14 * side;
    const dy = (el === preview ? -1 : 1) * (23 - 11 * side * side);
    el.style.transform = `translate(${p.x + dx}px, ${p.y + dy}px) translate(${50 * (side - 1)}%, -50%)`;
  }

  function clearHover() {
    mouseX = mouseY = null;
    preview.hidden = true;
    env.stage.style.cursor = "";
  }

  function hover() {
    const stop = STOPS[pick(mouseX, mouseY)];
    env.stage.style.cursor = stop ? "pointer" : "";
    if (!stop || stop === current) {
      preview.hidden = true;
      return;
    }
    if (preview.textContent !== stop.city) preview.textContent = stop.city;
    placeLabel(preview, projectStop(stop));
  }

  function placeLabels() {
    if (!active) return;
    placeLabel(tag, projectStop(current));
    if (mouseX !== null) hover();
  }

  function update(data, t, dt) {
    orbit(dt);
    // The engine updates its projection just after the formations return.
    queueMicrotask(placeLabels);
    const fresh = buffer !== data;
    if (fresh) {
      buffer = data;
      data.set(globe.base);
      shown = null;
    }
    const moving = !fresh && !env.reduced && dt > 0;
    if (!moving && shown === current) return false;
    if (shown !== current) globe.highlight(data, current);
    shown = current;
    if (moving) time += dt;
    if (!fresh || time > 0 || current !== STOPS[0]) globe.flow(data, time, current);
    return true;
  }

  return {
    camera,
    gain: 0.68,
    update,
    progress(p) {
      const index = Math.min(STOPS.length - 1, Math.floor(p * STOPS.length));
      if (current !== STOPS[index]) select(index);
    },
    tap(x, y) {
      const index = pick(x, y);
      if (index >= 0) choose(index);
    },
    drag(dx) {
      if (!dx) return;
      env.interact();
      turn = null;
      idle = 0;
      const delta = -dx * 0.005;
      angle += delta;
      speed = env.reduced ? 0 : Math.max(-2, Math.min(2, delta * 40));
    },
    start() {
      active = true;
    },
    stop() {
      active = false;
      clearHover();
      tag.hidden = true;
      held = false;
      turn = null;
      angle = current.angle;
      speed = idle = 0;
    },
  };
}
