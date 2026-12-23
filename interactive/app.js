// Interactive introduction: one particle space behind the page, one shape per scene.
//
// Each <section class="scene" data-scene="name"> is given its shape by
// scenes/name.js, which exports default function create(env) and returns a formation:
//
//   camera   { eye, target, fov, focus?, blur? }   may be changed every frame
//   fill     true for a landscape that should not be fitted to the stage box
//   centreX, centreY   with fill: where the view centre sits in the window when the
//            section is at the top, as fractions of its width and height
//            (default 0.5); may be functions of (width, height)
//   belowCaption       with fill, on narrow screens: keep the view centre at least
//            this fraction of the window height below the top of the stage box
//   size     optional particle size multiplier, default 1
//   palette  optional { base: [r, g, b], accent: [r, g, b] }
//   gain     optional brightness, default 0.5
//   update(data, t, dt)   write [x, y, z, energy, tint] per particle; return true if
//                         anything changed (the engine then sends it to the GPU)
//   drag(dx, dy)          optional, the visitor dragged on the stage (CSS pixels)
//   start(), stop()       optional, the scene came on or went off screen
//   demo()                optional, the introduction is playing by itself and has
//                         just arrived here: move for a few seconds without input
//
// The subject should fit a sphere of radius 1 around camera.target.

const VERSION = new URL(import.meta.url).search;
const { createEngine } = await import(`./engine.js${VERSION}`);

const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (lo, hi, value) => {
  const t = clamp((value - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

const scenes = [...document.querySelectorAll(".scene")].map((el, index) => ({
  el,
  index,
  id: el.id,
  module: el.dataset.scene || null,
  title: el.dataset.title || el.id,
  seconds: Number(el.dataset.seconds) || 10,
  stage: el.querySelector(".stage"),
  formation: null,
  cloud: null,
  live: false,
  top: 0,
  centre: [0, 0],
  zoom: 1,
}));

const total = scenes.reduce((sum, s) => sum + s.seconds, 0);
const state = { playing: false, t: 0, active: 0, finished: false, travelling: false };

// ---------- Particle space ----------

const canvas = document.querySelector(".space");
const small = Math.min(window.innerWidth, window.innerHeight) < 700 || (navigator.hardwareConcurrency || 4) <= 4;
let engine = null;
try {
  engine = createEngine(canvas, small ? 36000 : 84000);
} catch (error) {
  console.error("[intro] the particle space did not start", error);
}
if (!engine) document.documentElement.classList.add("no-space");

const DEFAULT_CAMERA = { eye: [0, 0, 3.4], target: [0, 0, 0], fov: 36 };
const DEFAULT_PALETTE = { base: [1.0, 0.955, 0.89], accent: [1.0, 0.3, 0.42] };
const blank = engine ? engine.createCloud() : null;
if (engine) engine.upload(blank);

function envFor(scene) {
  return {
    count: engine.count,
    stage: scene.stage,
    // True when the visitor asked for reduced motion: hold still, move only on input.
    get reduced() {
      return reduceQuery.matches;
    },
    // True while the introduction is playing by itself.
    get playing() {
      return state.playing;
    },
    // Call when the visitor starts handling the scene. Pauses playback.
    interact() {
      if (state.playing) pause("Paused. Press play to carry on.");
    },
    // World point to CSS pixels in the window: { x, y, visible }.
    project: (x, y, z) => engine.project(x, y, z),
  };
}

function loadScene(scene) {
  if (!scene.module || !engine) return Promise.resolve();
  return import(`./scenes/${scene.module}.js${VERSION}`)
    .then(mod => {
      scene.cloud = engine.createCloud();
      scene.formation = mod.default(envFor(scene));
      measure();
    })
    .catch(error => {
      console.error(`[intro] scene "${scene.module}" did not load`, error);
      scene.el.classList.add("is-broken");
    });
}

// Where each stage box sits on the page, and how much of the window it fills.
function measure() {
  const vh = window.innerHeight;
  scenes.forEach(scene => {
    const rect = scene.el.getBoundingClientRect();
    scene.top = rect.top + window.scrollY;
    if (!scene.stage) {
      scene.centre = [window.innerWidth / 2, scene.top + vh / 2];
      scene.zoom = 1;
      return;
    }
    const box = scene.stage.getBoundingClientRect();
    const controls = scene.stage.querySelector(".scene-ui, .keys");
    const reserved = controls ? controls.getBoundingClientRect().height + 40 : 0;
    const free = Math.max(140, Math.min(box.height, vh) - reserved);
    const fill = Boolean(scene.formation && scene.formation.fill);
    if (fill) {
      const vw = window.innerWidth;
      const at = value => (typeof value === "function" ? value(vw, vh) : value === undefined ? 0.5 : value);
      let down = vh * at(scene.formation.centreY);
      if (vw < 960 && scene.formation.belowCaption !== undefined) {
        down = Math.max(down, box.top - rect.top + vh * scene.formation.belowCaption);
      }
      scene.centre = [vw * at(scene.formation.centreX), scene.top + down];
      scene.zoom = 1;
      return;
    }
    scene.centre = [box.left + box.width / 2, box.top + window.scrollY + free / 2];
    scene.zoom = clamp(Math.min(box.width, free) / vh, 0.28, 1);
  });
}

// Which two scenes the page is between, and how far along.
function currentView() {
  const y = window.scrollY;
  let i = 0;
  while (i < scenes.length - 1 && y >= scenes[i + 1].top) i += 1;
  if (i === scenes.length - 1) return { a: i, b: i, mix: 0, u: 0 };
  const u = clamp((y - scenes[i].top) / (scenes[i + 1].top - scenes[i].top), 0, 1);
  return { a: i, b: i + 1, mix: smooth(0.1, 0.9, u), u };
}

const pointer = { x: 0, y: 0, force: 0, target: 0, lookX: 0, lookY: 0, moved: 0 };
const mixed = { eye: [0, 0, 3.4], target: [0, 0, 0], base: [1, 1, 1], accent: [1, 0, 0] };
let clock = 0;

function setLive(scene, live) {
  if (scene.live === live || !scene.formation) return;
  scene.live = live;
  if (live && scene.formation.start) scene.formation.start();
  if (!live && scene.formation.stop) scene.formation.stop();
}

function refresh(scene, dt) {
  if (!scene.formation) return blank;
  setLive(scene, true);
  if (scene.formation.update(scene.cloud.data, clock, dt) || scene.cloud.dirty) engine.upload(scene.cloud);
  return scene.cloud;
}

function drawSpace(dt) {
  const view = currentView();
  const a = scenes[view.a];
  const b = scenes[view.b];
  scenes.forEach(scene => {
    if (scene !== a && scene !== b) setLive(scene, false);
  });
  const cloudA = refresh(a, dt);
  const cloudB = b === a ? cloudA : refresh(b, dt);

  const e = view.mix;
  const camA = (a.formation && a.formation.camera) || DEFAULT_CAMERA;
  const camB = (b.formation && b.formation.camera) || DEFAULT_CAMERA;
  const palA = (a.formation && a.formation.palette) || DEFAULT_PALETTE;
  const palB = (b.formation && b.formation.palette) || DEFAULT_PALETTE;
  for (let k = 0; k < 3; k += 1) {
    mixed.eye[k] = lerp(camA.eye[k], camB.eye[k], e);
    mixed.target[k] = lerp(camA.target[k], camB.target[k], e);
    mixed.base[k] = lerp(palA.base[k], palB.base[k], e);
    mixed.accent[k] = lerp(palA.accent[k], palB.accent[k], e);
  }
  const reach = d => Math.hypot(d.eye[0] - d.target[0], d.eye[1] - d.target[1], d.eye[2] - d.target[2]);
  const focus = lerp(camA.focus || reach(camA), camB.focus || reach(camB), e);
  const gain = lerp((a.formation && a.formation.gain) || 0.5, (b.formation && b.formation.gain) || 0.5, e);

  // The pointer leans the camera a little, and pushes particles while it moves.
  pointer.force += (pointer.target - pointer.force) * (1 - Math.exp(-dt * 6));
  pointer.moved += dt;
  if (pointer.moved > 1.6) pointer.target = 0;
  pointer.lookX += (pointer.x - pointer.lookX) * (1 - Math.exp(-dt * 2.5));
  pointer.lookY += (pointer.y - pointer.lookY) * (1 - Math.exp(-dt * 2.5));
  const dx = mixed.eye[0] - mixed.target[0];
  const dz = mixed.eye[2] - mixed.target[2];
  const yaw = reduceQuery.matches ? 0 : -pointer.lookX * 0.07;
  mixed.eye[0] = mixed.target[0] + dx * Math.cos(yaw) + dz * Math.sin(yaw);
  mixed.eye[2] = mixed.target[2] - dx * Math.sin(yaw) + dz * Math.cos(yaw);
  if (!reduceQuery.matches) mixed.eye[1] += pointer.lookY * 0.12;

  // The subject follows its box on the page, so it scrolls with the text.
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const y = window.scrollY;
  const cx = lerp(a.centre[0], b.centre[0], e);
  const cy = lerp(a.centre[1], b.centre[1], e) - y;

  engine.render({
    a: cloudA,
    b: cloudB,
    mix: e,
    eye: mixed.eye,
    target: mixed.target,
    fov: lerp(camA.fov, camB.fov, e),
    focus,
    blur: lerp(camA.blur === undefined ? 1 : camA.blur, camB.blur === undefined ? 1 : camB.blur, e),
    zoom: lerp(a.zoom, b.zoom, e),
    shift: [clamp((cx - vw / 2) / (vw / 2), -1.5, 1.5), clamp(-(cy - vh / 2) / (vh / 2), -1.6, 1.6)],
    pointer: [pointer.x, pointer.y, pointer.force * 0.06],
    base: mixed.base,
    accent: mixed.accent,
    swirl: reduceQuery.matches ? 0 : 0.55,
    gain,
    size: lerp((a.formation && a.formation.size) || 1, (b.formation && b.formation.size) || 1, e),
    time: clock,
  });

  const active = view.u < 0.5 ? view.a : view.b;
  if (active !== state.active) setActive(active);
}

// Captions and controls fade as their scene scrolls away.
function fadeCaptions() {
  const vh = window.innerHeight;
  const y = window.scrollY;
  scenes.forEach(scene => {
    const away = Math.abs(scene.top - y) / vh;
    if (away > 1.2) {
      if (scene.shown !== 0) {
        scene.shown = 0;
        scene.el.style.setProperty("--show", "0");
      }
      return;
    }
    const show = Math.round(smooth(0.72, 0.18, away) * 100) / 100;
    if (show === scene.shown) return;
    scene.shown = show;
    scene.el.style.setProperty("--show", String(show));
    scene.el.classList.toggle("is-away", show < 0.4);
  });
}

// ---------- Scenes and playback ----------

function setActive(index) {
  state.active = index;
  state.t = 0;
  const scene = scenes[index];
  chapterButtons.forEach((button, i) => {
    if (i === index) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  });
  if (state.playing && scene.formation && scene.formation.demo) scene.formation.demo();
  renderProgress();
}

let travel = null;

// Scroll with one eased movement, so a change of scene plays like a cut in a film.
function goTo(index, { instant = false } = {}) {
  const target = scenes[clamp(index, 0, scenes.length - 1)];
  const from = window.scrollY;
  const to = Math.min(target.top, document.documentElement.scrollHeight - window.innerHeight);
  if (instant || reduceQuery.matches || Math.abs(to - from) < 2) {
    travel = null;
    state.travelling = false;
    window.scrollTo(0, to);
    return;
  }
  const screens = Math.abs(to - from) / window.innerHeight;
  travel = { from, to, t: 0, duration: clamp(1.5 + 0.7 * screens, 2.2, 4.5) };
  state.travelling = true;
  document.documentElement.classList.add("is-travelling");
}

function stepTravel(dt) {
  if (!travel) return;
  travel.t += dt;
  const u = clamp(travel.t / travel.duration, 0, 1);
  const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  window.scrollTo(0, lerp(travel.from, travel.to, eased));
  if (u >= 1) {
    travel = null;
    state.travelling = false;
    state.t = 0;
    document.documentElement.classList.remove("is-travelling");
  }
}

const player = document.querySelector(".player");
const chapterButtons = [];
let playButton;
let clockLabel;
let note;
let noteTimer = 0;

function buildPlayer() {
  playButton = document.createElement("button");
  playButton.type = "button";
  playButton.className = "play";
  playButton.setAttribute("aria-pressed", "false");
  playButton.setAttribute("aria-label", "Play the introduction");
  playButton.innerHTML =
    '<svg class="icon-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z"/></svg>' +
    '<svg class="icon-pause" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"/></svg>';
  playButton.addEventListener("click", () => (state.playing ? pause() : play()));

  const list = document.createElement("ol");
  list.className = "chapters";
  scenes.forEach(scene => {
    const item = document.createElement("li");
    item.style.setProperty("--w", scene.seconds);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chapter";
    button.innerHTML = '<span class="bar"><span class="fill"></span></span><span class="label"></span>';
    button.querySelector(".label").textContent = scene.title;
    button.setAttribute("aria-label", `Go to ${scene.title}`);
    button.addEventListener("click", () => goTo(scene.index));
    item.append(button);
    list.append(item);
    chapterButtons.push(button);
  });

  clockLabel = document.createElement("span");
  clockLabel.className = "clock";
  clockLabel.setAttribute("aria-hidden", "true");

  note = document.createElement("span");
  note.className = "player-note";
  note.setAttribute("role", "status");

  player.append(playButton, list, clockLabel, note);
  player.hidden = false;
}

function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function renderProgress() {
  let elapsed = 0;
  scenes.forEach((scene, i) => {
    let p = 0;
    if (i < state.active) p = 1;
    else if (i === state.active) p = Math.min(1, state.t / scene.seconds);
    chapterButtons[i].style.setProperty("--p", p.toFixed(4));
    elapsed += p * scene.seconds;
  });
  clockLabel.textContent = `${formatTime(elapsed)} / ${formatTime(total)}`;
}

function say(message) {
  clearTimeout(noteTimer);
  note.textContent = message;
  note.classList.add("is-on");
  noteTimer = setTimeout(() => note.classList.remove("is-on"), 2600);
}

function stepPlayback(dt) {
  if (!state.playing || state.travelling) return;
  const scene = scenes[state.active];
  state.t += dt;
  if (state.t >= scene.seconds) {
    state.t = scene.seconds;
    if (state.active === scenes.length - 1) {
      state.finished = true;
      pause();
    } else {
      goTo(state.active + 1);
    }
  }
  renderProgress();
}

function play() {
  if (state.playing) return;
  if (state.finished || (state.active === scenes.length - 1 && state.t >= scenes[state.active].seconds)) {
    state.finished = false;
    goTo(0, { instant: true });
    state.t = 0;
  }
  state.playing = true;
  playButton.setAttribute("aria-pressed", "true");
  playButton.setAttribute("aria-label", "Pause the introduction");
  note.classList.remove("is-on");
  const scene = scenes[state.active];
  if (scene.formation && scene.formation.demo) scene.formation.demo();
}

function pause(message) {
  if (!state.playing) return;
  state.playing = false;
  playButton.setAttribute("aria-pressed", "false");
  playButton.setAttribute("aria-label", "Play the introduction");
  renderProgress();
  if (message) say(message);
}

// ---------- Wiring ----------

function wire() {
  buildPlayer();

  window.addEventListener("pointermove", event => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = 1 - (event.clientY / window.innerHeight) * 2;
    pointer.target = 1;
    pointer.moved = 0;
  });
  window.addEventListener("pointerleave", () => {
    pointer.target = 0;
  });

  // A drag on a stage belongs to that scene. Touch keeps vertical swipes for scrolling.
  scenes.forEach(scene => {
    if (!scene.stage) return;
    let grab = null;
    scene.stage.addEventListener("pointerdown", event => {
      if (event.target.closest("button, input, a, label, .print")) return;
      if (!scene.formation || !scene.formation.drag || event.button !== 0) return;
      grab = { id: event.pointerId, x: event.clientX, y: event.clientY, touch: event.pointerType === "touch", on: false };
    });
    scene.stage.addEventListener("pointermove", event => {
      if (!grab || event.pointerId !== grab.id) return;
      const dx = event.clientX - grab.x;
      const dy = event.clientY - grab.y;
      if (!grab.on) {
        if (grab.touch && Math.abs(dx) <= Math.abs(dy)) return;
        if (Math.hypot(dx, dy) < 3) return;
        grab.on = true;
        scene.stage.setPointerCapture(event.pointerId);
        envFor(scene).interact();
      }
      scene.formation.drag(dx, grab.touch ? 0 : dy);
      grab.x = event.clientX;
      grab.y = event.clientY;
    });
    const release = event => {
      if (grab && event.pointerId === grab.id) grab = null;
    };
    scene.stage.addEventListener("pointerup", release);
    scene.stage.addEventListener("pointercancel", release);
  });

  // A wheel, touch or key press during an eased scroll hands control back to the visitor.
  const interrupt = () => {
    if (!travel) return;
    travel = null;
    state.travelling = false;
    document.documentElement.classList.remove("is-travelling");
  };
  window.addEventListener("wheel", interrupt, { passive: true });
  window.addEventListener("touchstart", interrupt, { passive: true });

  document.addEventListener("click", event => {
    const replay = event.target.closest('[data-action="replay"]');
    if (!replay) return;
    pause();
    state.finished = false;
    goTo(0, { instant: true });
    window.setTimeout(play, 80);
  });

  window.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = event.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || event.target.isContentEditable) return;
    if (event.key === " " && tag !== "BUTTON" && tag !== "A") {
      event.preventDefault();
      if (state.playing) pause();
      else play();
    } else if (event.key === "ArrowRight") {
      goTo(state.active + 1);
    } else if (event.key === "ArrowLeft") {
      goTo(state.active - 1);
    }
  });

  window.addEventListener("resize", measure);
  new ResizeObserver(measure).observe(document.querySelector("#film"));

  // Add ?stats to the address to record what a frame costs in window.__introStats.
  const stats = new URLSearchParams(window.location.search).has("stats") ? { frames: 0, cpu: 0, gpu: 0 } : null;
  if (stats) window.__introStats = stats;

  let last = performance.now();
  const frame = now => {
    // Playback and eased scrolling keep real time even when frames are slow;
    // the particles themselves never take a step longer than a twentieth of a second.
    const real = Math.min(1.5, Math.max(0, (now - last) / 1000));
    const dt = Math.min(0.05, real);
    last = now;
    if (!reduceQuery.matches) clock += dt;
    stepTravel(real);
    stepPlayback(real);
    if (engine && stats) {
      const before = performance.now();
      drawSpace(dt);
      const drawn = performance.now();
      engine.finish();
      stats.frames += 1;
      stats.cpu += (drawn - before - stats.cpu) / Math.min(stats.frames, 30);
      stats.gpu += (performance.now() - drawn - stats.gpu) / Math.min(stats.frames, 30);
    } else if (engine) drawSpace(dt);
    else {
      const view = currentView();
      const active = view.u < 0.5 ? view.a : view.b;
      if (active !== state.active) setActive(active);
    }
    fadeCaptions();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

wire();
measure();
chapterButtons[0].setAttribute("aria-current", "true");
renderProgress();
window.__introReady = true;
await Promise.all(scenes.map(loadScene));
measure();
