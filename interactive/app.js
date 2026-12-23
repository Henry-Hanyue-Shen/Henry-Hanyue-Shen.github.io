// Interactive introduction: one particle space behind the page, one shape per scene.
//
// The page is one long take. Each <section class="scene"> holds a .pin that stays in
// the window while the page scrolls on through the scene (its "hold"), and that
// scroll drives the scene's own story. Between two holds the particles travel from
// one shape to the next and a single line of text bridges the two. Playing the
// introduction is a steady scroll, so playing and scrolling are the same film.
//
// Each scene is given its shape by scenes/<data-scene>.js, which exports default
// function create(env) and returns a formation:
//
//   camera   { eye, target, fov, focus?, blur? }   may be changed every frame
//   fill     true for a landscape that should not be fitted to the stage box
//   centreX, centreY   with fill: where the view centre sits in the window, as
//            fractions of its width and height (default 0.5); may be functions of
//            (width, height)
//   size     optional particle size multiplier, default 1
//   palette  optional { base: [r, g, b], accent: [r, g, b] }
//   gain     optional brightness, default 0.5
//   update(data, t, dt)   write [x, y, z, energy, tint] per particle; return true if
//                         anything changed (the engine then sends it to the GPU)
//   progress(p)           optional. p in [0, 1]: how far the page has scrolled
//                         through the scene. Called every frame the scene is on
//                         screen until the visitor takes hold of it. What the scene
//                         shows must depend on p alone; it must not call interact().
//   drag(dx, dy)          optional, the visitor dragged on the stage (CSS pixels;
//                         touch gives horizontal drags only)
//   tap(x, y)             optional, the visitor clicked or tapped the stage without
//                         dragging; window coordinates in CSS pixels
//   start(), stop()       optional, the scene came on or went off screen
//
// env given to create():
//   count, stage, reduced, playing
//   interact()            the visitor has taken hold: pauses playback, and progress
//                         is not called again until the scene has left the screen
//   taken                 true while that is so
//   project(x, y, z)      world point to { x, y, visible } in window CSS pixels
//   ray(x, y)             the reverse: { origin, direction } through a window point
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

const HOLD = 0.1; // window heights of hold for every second of a scene's length
const PASSAGE = 3; // seconds from one scene to the next when the introduction plays
const NARROW = 960; // below this width the caption lies over the stage

// How the particles travel from each scene to the one after it. flow: a drift they
// share in mid-flight. sweep: [x, y, z, amount], a front that crosses the shape (a
// direction of length 2 when only one of the two shapes has any extent along it), the
// particles at the low end of that direction leaving first. twist: a turn about the
// vertical axis, in radians. burst: outward (or, negative, inward) from the centre.
// stagger: how spread out the departures are; the larger, the more of both shapes
// stands at any one moment.
const PASSAGES = {
  hello: { flow: [0, -0.34, 0.2], sweep: [0, 2, 0, 0.8], twist: 0, burst: 0, swirl: 0.16, stagger: 1.7 }, // pours down like sand
  music: { flow: [0.6, 0.24, 0], sweep: [1, 0, 0, 0.8], twist: 0, burst: 0, swirl: 0.2, stagger: 1.7 }, // blown away by the wind
  flight: { flow: [0.3, -0.36, 0], sweep: [1, 0, 0, 0.6], twist: 0, burst: 0, swirl: 0.2, stagger: 1.5 }, // comes down to the water
  sea: { flow: [0, 0.5, 0], sweep: [1, 0, 0, 0.3], twist: 0.8, burst: 0, swirl: 0.14, stagger: 1.5 }, // rises and sets into a solid
  mathematics: { flow: [0, 0.1, 0], sweep: [0, 1, 0, 0.5], twist: 2.2, burst: 0, swirl: 0.1, stagger: 1.2 }, // twists into a band
  wrong: { flow: [0, 0, 0], sweep: [0, 0, 0, 0], twist: 0.4, burst: 0.6, swirl: 0.16, stagger: 1.2 }, // breaks into points
  people: { flow: [0, 0, 0], sweep: [0, 0, 0, 0], twist: 1.4, burst: -0.3, swirl: 0.14, stagger: 1.2 }, // gathers onto a sphere
  places: { flow: [0, -0.16, 0], sweep: [0, 1, 0, 0.5], twist: -2.6, burst: 0, swirl: 0.14, stagger: 1.4 }, // unwinds into a spiral
};
const PLAIN = { flow: [0, 0, 0], sweep: [0, 0, 0, 0], twist: 0, burst: 0, swirl: 0.55, stagger: 0.5 };

const scenes = [...document.querySelectorAll(".scene")].map((el, index) => {
  const line = el.querySelector(".bridge");
  return {
    el,
    index,
    id: el.id,
    module: el.dataset.scene || null,
    title: el.dataset.title || el.id,
    seconds: Number(el.dataset.seconds) || 10,
    pin: el.querySelector(".pin"),
    stage: el.querySelector(".stage"),
    bridge: line ? line.textContent.trim() : "",
    // On a narrow screen the words come first and then give way to the stage.
    phased: !el.classList.contains("layout-close"),
    formation: null,
    cloud: null,
    env: null,
    live: false,
    taken: false,
    top: 0, // where the section starts on the page
    hold: 0, // how far the page scrolls while the scene is pinned
    y0: 0, // scroll position at which the pin takes hold
    y1: 0, // and at which it lets go
    t0: 0, // when the scene starts in the film, in seconds
    things: 1, // 0 while the words are up on a narrow screen, 1 once the stage has taken over
    reading: { x: 0, y: 0, zoom: 1 }, // where the subject sits in the pin in either state
    staged: { x: 0, y: 0, zoom: 1 },
  };
});

const total = scenes.reduce((sum, s) => sum + s.seconds, 0);
const state = { playing: false, time: 0, active: 0, finished: false };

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
  if (scene.env) return scene.env;
  scene.env = {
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
    // True once the visitor has taken hold of the scene, until it leaves the screen.
    get taken() {
      return scene.taken;
    },
    // Call when the visitor starts handling the scene.
    interact() {
      scene.taken = true;
      if (state.playing) pause("Paused. Press play to carry on.");
    },
    project: (x, y, z) => engine.project(x, y, z),
    ray: (x, y) => engine.ray(x, y),
  };
  return scene.env;
}

function loadScene(scene) {
  if (!scene.module || !engine) return Promise.resolve();
  return import(`./scenes/${scene.module}.js${VERSION}`)
    .then(mod => {
      scene.cloud = engine.createCloud();
      scene.formation = mod.default(envFor(scene));
      if (scene.formation.drag) scene.stage.classList.add("can-drag");
      measure();
    })
    .catch(error => {
      console.error(`[intro] scene "${scene.module}" did not load`, error);
      scene.el.classList.add("is-broken");
    });
}

// ---------- Layout: where the pins hold, and where each subject sits ----------

const measured = { vw: 0, vh: 0, base: 0 };
const isNarrow = () => window.innerWidth < NARROW;

function measure() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // Holds keep their length while a phone's address bar comes and goes.
  if (vw !== measured.vw || Math.abs(vh - measured.base) > 160) measured.base = vh;
  measured.vw = vw;
  if (vh !== measured.vh) {
    measured.vh = vh;
    document.documentElement.style.setProperty("--win", `${vh}px`);
  }
  scenes.forEach(scene => {
    const hold = Math.round(scene.seconds * HOLD * measured.base);
    if (hold === scene.hold) return;
    scene.hold = hold;
    scene.el.style.setProperty("--hold", `${hold}px`);
  });

  const scroll = window.scrollY;
  const narrow = isNarrow();
  let t = 0;
  scenes.forEach(scene => {
    scene.t0 = t;
    t += scene.seconds;
    scene.top = scene.el.getBoundingClientRect().top + scroll;
    scene.y0 = scene.top;
    scene.y1 = scene.top + scene.hold;

    const pin = scene.pin.getBoundingClientRect();
    const box = scene.stage.getBoundingClientRect();
    const formation = scene.formation;
    if (formation && formation.fill) {
      const at = value => (typeof value === "function" ? value(vw, vh) : value === undefined ? 0.5 : value);
      scene.reading = scene.staged = { x: vw * at(formation.centreX), y: vh * at(formation.centreY), zoom: 1 };
      return;
    }
    const controls = scene.stage.querySelector(".scene-ui, .keys");
    const reserved = controls ? controls.getBoundingClientRect().height + 40 : 0;
    const free = Math.max(140, Math.min(box.height, vh) - reserved);
    const fit = (from, height) => ({
      x: box.left + box.width / 2,
      y: box.top - pin.top + from + height / 2,
      zoom: clamp(Math.min(box.width, height) / vh, 0.28, 1),
    });
    scene.staged = fit(0, free);
    // Under the words, the subject waits lower down and smaller.
    scene.reading = narrow && scene.phased ? fit(free * 0.36, free * 0.64) : scene.staged;
  });
}

// Which two scenes the page is between, how far along, and how far through the
// hold of the first.
function currentView() {
  const y = window.scrollY;
  let i = 0;
  while (i < scenes.length - 1 && y >= scenes[i + 1].y0) i += 1;
  const scene = scenes[i];
  if (i === scenes.length - 1 || y <= scene.y1) {
    return { a: i, b: i, mix: 0, u: 0, p: clamp((y - scene.y0) / Math.max(1, scene.hold), 0, 1) };
  }
  const u = clamp((y - scene.y1) / Math.max(1, scenes[i + 1].y0 - scene.y1), 0, 1);
  return { a: i, b: i + 1, mix: smooth(0.08, 0.92, u), u, p: 1 };
}

// Top of a scene's pin in the window.
function pinTop(scene, y) {
  if (y < scene.y0) return scene.y0 - y;
  if (y > scene.y1) return scene.y1 - y;
  return 0;
}

// ---------- The film: scroll position against time ----------

const holdSeconds = scene => (scene.index === scenes.length - 1 ? scene.seconds : scene.seconds - PASSAGE);

function yAt(time) {
  let i = scenes.length - 1;
  while (i > 0 && time < scenes[i].t0) i -= 1;
  const scene = scenes[i];
  const tau = time - scene.t0;
  const held = holdSeconds(scene);
  if (tau <= held || i === scenes.length - 1) return scene.y0 + scene.hold * clamp(tau / held, 0, 1);
  // Between scenes the scroll speeds up and slows again, leaving the first hold and
  // entering the next at their own speeds (a cubic Hermite step).
  const next = scenes[i + 1];
  const length = next.y0 - scene.y1;
  const x = clamp((tau - held) / PASSAGE, 0, 1);
  const m0 = ((scene.hold / held) * PASSAGE) / length;
  const m1 = ((next.hold / holdSeconds(next)) * PASSAGE) / length;
  const x2 = x * x;
  const x3 = x2 * x;
  return scene.y1 + length * ((x3 - 2 * x2 + x) * m0 + (3 * x2 - 2 * x3) + (x3 - x2) * m1);
}

function timeAt(y) {
  let lo = 0;
  let hi = total;
  for (let k = 0; k < 26; k += 1) {
    const mid = (lo + hi) / 2;
    if (yAt(mid) < y) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// ---------- Pointer ----------

const pointer = { x: 0, y: 0, force: 0, target: 0, lookX: 0, lookY: 0, moved: 9, well: 0, wellTarget: 0, turn: 0 };
const ripples = new Float32Array(16);
const rings = [0, 1, 2, 3].map(() => ({ age: 9, strength: 0 }));
const RING_LIFE = 1.9;
let nextRing = 0;

function ring(clientX, clientY, strength) {
  if (reduceQuery.matches) return;
  const k = nextRing;
  nextRing = (nextRing + 1) % rings.length;
  ripples[k * 4] = (clientX / window.innerWidth) * 2 - 1;
  ripples[k * 4 + 1] = 1 - (clientY / window.innerHeight) * 2;
  rings[k].age = 0;
  rings[k].strength = strength;
}

function stepPointer(dt) {
  pointer.force += (pointer.target - pointer.force) * (1 - Math.exp(-dt * 6));
  pointer.moved += dt;
  if (pointer.moved > 1.6) pointer.target = 0;
  pointer.lookX += (pointer.x - pointer.lookX) * (1 - Math.exp(-dt * 2.5));
  pointer.lookY += (pointer.y - pointer.lookY) * (1 - Math.exp(-dt * 2.5));
  const rate = pointer.wellTarget > pointer.well ? 2.6 : 7;
  pointer.well += (pointer.wellTarget - pointer.well) * (1 - Math.exp(-dt * rate));
  if (pointer.wellTarget > 0) pointer.turn = Math.min(7, pointer.turn + dt * 3.2);
  else if (pointer.well < 0.01) pointer.turn = 0;
  rings.forEach((r, k) => {
    r.age += dt;
    const left = Math.max(0, 1 - r.age / RING_LIFE);
    ripples[k * 4 + 2] = 0.03 + 1.15 * r.age;
    ripples[k * 4 + 3] = r.strength * left * left;
  });
}

// ---------- Drawing ----------

const mixed = { eye: [0, 0, 3.4], target: [0, 0, 0], base: [1, 1, 1], accent: [1, 0, 0] };
const flow = [0, 0, 0];
const sweep = [0, 0, 0, 0];
let clock = 0;

function setLive(scene, live) {
  if (scene.live === live || !scene.formation) return;
  scene.live = live;
  if (live && scene.formation.start) scene.formation.start();
  if (!live) {
    scene.taken = false;
    if (scene.formation.stop) scene.formation.stop();
  }
}

function refresh(scene, p, dt) {
  if (!scene.formation) return blank;
  setLive(scene, true);
  if (scene.formation.progress && !scene.taken) scene.formation.progress(p);
  if (scene.formation.update(scene.cloud.data, clock, dt) || scene.cloud.dirty) engine.upload(scene.cloud);
  return scene.cloud;
}

// How far the stage has taken over from the words (always 1 on a wide screen).
function setThings(view) {
  const narrow = isNarrow();
  scenes.forEach(scene => {
    let p = 0;
    if (scene.index < view.a) p = 1;
    else if (scene.index === view.a) p = view.p;
    scene.things = narrow && scene.phased ? smooth(0.26, 0.48, p) : 1;
  });
}

function drawSpace(view, dt) {
  const a = scenes[view.a];
  const b = scenes[view.b];
  scenes.forEach(scene => {
    if (scene !== a && scene !== b) setLive(scene, false);
  });
  const cloudA = refresh(a, view.p, dt);
  const cloudB = b === a ? cloudA : refresh(b, 0, dt);

  const e = view.mix;
  const still = reduceQuery.matches;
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
  const brightness = scene => ((scene.formation && scene.formation.gain) || 0.5) * lerp(0.45, 1, scene.things);
  const gain = lerp(brightness(a), brightness(b), e);

  // The pointer leans the camera a little.
  const dx = mixed.eye[0] - mixed.target[0];
  const dz = mixed.eye[2] - mixed.target[2];
  const yaw = still ? 0 : -pointer.lookX * 0.07;
  mixed.eye[0] = mixed.target[0] + dx * Math.cos(yaw) + dz * Math.sin(yaw);
  mixed.eye[2] = mixed.target[2] - dx * Math.sin(yaw) + dz * Math.cos(yaw);
  if (!still) mixed.eye[1] += pointer.lookY * 0.12;

  // The subject follows its box in the pin, so it moves with the text.
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const y = window.scrollY;
  const spot = scene => {
    const k = scene.things;
    return [
      lerp(scene.reading.x, scene.staged.x, k),
      pinTop(scene, y) + lerp(scene.reading.y, scene.staged.y, k),
      lerp(scene.reading.zoom, scene.staged.zoom, k),
    ];
  };
  const spotA = spot(a);
  const spotB = b === a ? spotA : spot(b);
  const cx = lerp(spotA[0], spotB[0], e);
  const cy = lerp(spotA[1], spotB[1], e);

  const passage = still ? PLAIN : PASSAGES[a.id] || PLAIN;
  for (let k = 0; k < 3; k += 1) {
    flow[k] = passage.flow[k];
    sweep[k] = passage.sweep[k];
  }
  sweep[3] = passage.sweep[3];

  engine.render({
    a: cloudA,
    b: cloudB,
    mix: e,
    eye: mixed.eye,
    target: mixed.target,
    fov: lerp(camA.fov, camB.fov, e),
    focus,
    blur: lerp(camA.blur === undefined ? 1 : camA.blur, camB.blur === undefined ? 1 : camB.blur, e),
    zoom: lerp(spotA[2], spotB[2], e),
    shift: [clamp((cx - vw / 2) / (vw / 2), -1.5, 1.5), clamp(-(cy - vh / 2) / (vh / 2), -1.6, 1.6)],
    base: mixed.base,
    accent: mixed.accent,
    gain,
    size: lerp((a.formation && a.formation.size) || 1, (b.formation && b.formation.size) || 1, e),
    time: clock,
    swirl: still ? 0 : passage.swirl,
    stagger: passage.stagger,
    flow,
    sweep,
    twist: passage.twist,
    burst: passage.burst,
    centreA: camA.target,
    centreB: camB.target,
    pointer: [pointer.x, pointer.y, pointer.force * 0.07 * (1 - pointer.well), still ? 0 : pointer.force * 0.9],
    well: [still ? 0 : pointer.well, pointer.turn],
    ripples,
  });
}

// Captions and controls fade as their pin moves off, and on a narrow screen the
// words give way to the stage part of the way through the hold.
function fadeCaptions() {
  const vh = window.innerHeight;
  const y = window.scrollY;
  scenes.forEach(scene => {
    const away = Math.abs(pinTop(scene, y)) / vh;
    const show = away > 0.6 ? 0 : smooth(0.5, 0.12, away);
    const words = Math.round(show * (scene.phased ? 1 - scene.things * (isNarrow() ? 1 : 0) : 1) * 100) / 100;
    const things = Math.round(show * scene.things * 100) / 100;
    if (words !== scene.words) {
      scene.words = words;
      scene.el.style.setProperty("--words", String(words));
    }
    if (things !== scene.shownThings) {
      scene.shownThings = things;
      scene.el.style.setProperty("--things", String(things));
    }
    scene.el.classList.toggle("is-away", show < 0.4);
    scene.el.classList.toggle("is-reading", scene.things < 0.5);
  });
}

// One line between two scenes, at its clearest halfway.
let bridgeLine = null;
let bridgeFor = -1;
let bridgeShown = -1;

function fadeBridge(view) {
  const show = view.a === view.b ? 0 : Math.round(smooth(0.2, 0.42, view.u) * (1 - smooth(0.58, 0.8, view.u)) * 100) / 100;
  if (show > 0 && bridgeFor !== view.a) {
    bridgeFor = view.a;
    bridgeLine.textContent = scenes[view.a].bridge;
  }
  if (show === bridgeShown) return;
  bridgeShown = show;
  bridgeLine.style.opacity = String(show);
  bridgeLine.style.transform = `translateY(${((0.5 - view.u) * 28).toFixed(1)}px)`;
}

// ---------- Playback ----------

function setActive(index) {
  state.active = index;
  chapterButtons.forEach((button, i) => {
    if (i === index) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  });
}

let travel = null;
let expected = 0; // where playback last put the page; anything else is the visitor scrolling

function stopTravel() {
  travel = null;
  document.documentElement.classList.remove("is-travelling");
}

// Move to the start of a scene with one eased scroll.
function goTo(index, { instant = false } = {}) {
  const target = scenes[clamp(index, 0, scenes.length - 1)];
  const from = window.scrollY;
  const to = Math.min(target.y0, document.documentElement.scrollHeight - window.innerHeight);
  if (instant || reduceQuery.matches || Math.abs(to - from) < 2) {
    stopTravel();
    window.scrollTo(0, to);
    expected = window.scrollY;
    return;
  }
  const screens = Math.abs(to - from) / window.innerHeight;
  travel = { from, to, t: 0, duration: clamp(1.2 + 0.28 * screens, 1.6, 3.4) };
  document.documentElement.classList.add("is-travelling");
}

function stepTravel(dt) {
  if (!travel) return;
  travel.t += dt;
  const u = clamp(travel.t / travel.duration, 0, 1);
  const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  window.scrollTo(0, lerp(travel.from, travel.to, eased));
  expected = window.scrollY;
  if (u >= 1) stopTravel();
}

function stepPlayback(dt) {
  const y = window.scrollY;
  if (!state.playing || travel) {
    state.time = timeAt(y);
    return;
  }
  if (Math.abs(y - expected) > 8) {
    pause("Paused. Press play to carry on.");
    state.time = timeAt(y);
    return;
  }
  state.time = Math.min(total, state.time + dt);
  if (reduceQuery.matches) {
    // Without motion the film is a set of stills: each scene halfway through its hold.
    let i = scenes.length - 1;
    while (i > 0 && state.time < scenes[i].t0) i -= 1;
    window.scrollTo(0, scenes[i].y0 + scenes[i].hold * 0.5);
  } else {
    window.scrollTo(0, yAt(state.time));
  }
  expected = window.scrollY;
  if (state.time >= total) {
    state.finished = true;
    pause();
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

  bridgeLine = document.createElement("p");
  bridgeLine.className = "bridge-line";
  bridgeLine.setAttribute("aria-hidden", "true");
  document.body.append(bridgeLine);
}

function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

// The bar follows the page whether it is playing or being scrolled.
let shownTime = -1;

function renderProgress() {
  if (Math.abs(state.time - shownTime) < 0.03) return;
  shownTime = state.time;
  scenes.forEach((scene, i) => {
    const p = clamp((state.time - scene.t0) / scene.seconds, 0, 1);
    chapterButtons[i].style.setProperty("--p", p.toFixed(4));
  });
  clockLabel.textContent = `${formatTime(state.time)} / ${formatTime(total)}`;
}

function say(message) {
  clearTimeout(noteTimer);
  note.textContent = message;
  note.classList.add("is-on");
  noteTimer = setTimeout(() => note.classList.remove("is-on"), 2600);
}

function play() {
  if (state.playing) return;
  if (state.finished || timeAt(window.scrollY) > total - 0.4) goTo(0, { instant: true });
  state.finished = false;
  stopTravel();
  state.time = timeAt(window.scrollY);
  expected = window.scrollY;
  state.playing = true;
  playButton.setAttribute("aria-pressed", "true");
  playButton.setAttribute("aria-label", "Pause the introduction");
  note.classList.remove("is-on");
}

function pause(message) {
  if (!state.playing) return;
  state.playing = false;
  playButton.setAttribute("aria-pressed", "false");
  playButton.setAttribute("aria-label", "Play the introduction");
  if (message) say(message);
}

// ---------- Wiring ----------

const CONTROLS = "button, input, a, label, select, textarea, .print, .card, .keys, .scene-ui, .player, .topbar";

function wire() {
  buildPlayer();

  window.addEventListener("pointermove", event => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = 1 - (event.clientY / window.innerHeight) * 2;
    pointer.target = 1;
    pointer.moved = 0;
  });
  document.documentElement.addEventListener("pointerleave", () => {
    pointer.target = 0;
  });

  // A press anywhere acts on the particles: a click sends a ring through them and
  // holding gathers them. On the stage of the scene in view, a drag belongs to that
  // scene and a click is also handed to it. Touch keeps vertical swipes for scrolling.
  let press = null;
  const onStage = (scene, x, y) => {
    if (!scene.formation || scene.el.classList.contains("is-away") || scene.things < 0.5) return false;
    const box = scene.stage.getBoundingClientRect();
    return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  };
  const release = () => {
    if (press && press.drag) press.scene.stage.classList.remove("is-grabbed");
    press = null;
    pointer.wellTarget = 0;
  };

  window.addEventListener("pointerdown", event => {
    if (event.button !== 0 || event.target.closest(CONTROLS)) return;
    release();
    const scene = scenes[state.active];
    const touch = event.pointerType === "touch";
    press = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      far: 0,
      at: performance.now(),
      touch,
      scene: !event.target.closest(".caption") && onStage(scene, event.clientX, event.clientY) ? scene : null,
      drag: false,
      well: !touch && !event.target.closest(".caption"),
    };
  });
  window.addEventListener("pointermove", event => {
    if (!press || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!press.drag) {
      press.far = Math.max(press.far, Math.hypot(dx, dy));
      if (press.far < 4) return;
      const formation = press.scene && press.scene.formation;
      if (!formation || !formation.drag || (press.touch && Math.abs(dx) <= Math.abs(dy))) return;
      press.drag = true;
      pointer.wellTarget = 0;
      press.scene.stage.classList.add("is-grabbed");
      try {
        press.scene.stage.setPointerCapture(event.pointerId);
      } catch (error) {
        // The pointer has already gone; the drag simply ends with it.
      }
      if (state.playing) pause("Paused. Press play to carry on.");
    }
    press.scene.formation.drag(dx, press.touch ? 0 : dy);
    press.x = event.clientX;
    press.y = event.clientY;
  });
  window.addEventListener("pointerup", event => {
    if (!press || event.pointerId !== press.id) return;
    const held = (performance.now() - press.at) / 1000;
    if (!press.drag && press.far < 8) {
      ring(event.clientX, event.clientY, 1 + 1.4 * pointer.well);
      const formation = press.scene && press.scene.formation;
      if (formation && formation.tap && held < 0.6) formation.tap(event.clientX, event.clientY);
    }
    release();
  });
  window.addEventListener("pointercancel", release);

  // Wheel, touch and keys belong to the visitor: they end an eased scroll, and a
  // scroll of their own pauses playback (stepPlayback notices the page has moved).
  window.addEventListener("wheel", stopTravel, { passive: true });
  window.addEventListener("touchstart", stopTravel, { passive: true });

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
      // Back to the start of this scene, or from there to the one before.
      const here = scenes[state.active];
      goTo(window.scrollY > here.y0 + 0.15 * here.hold ? state.active : state.active - 1);
    }
  });

  window.addEventListener("resize", measure);
  new ResizeObserver(measure).observe(document.querySelector("#film"));

  // The well grows only while the press is held still.
  const stepPress = () => {
    if (!press || press.drag || !press.well) return;
    if (press.far < 8 && performance.now() - press.at > 220) pointer.wellTarget = 1;
    else if (press.far >= 8) pointer.wellTarget = 0;
  };

  // Add ?stats to the address to record what a frame costs in window.__introStats,
  // and to reach the page's own state from the console as window.__intro.
  const stats = new URLSearchParams(window.location.search).has("stats") ? { frames: 0, cpu: 0, gpu: 0 } : null;
  if (stats) {
    window.__introStats = stats;
    window.__intro = { scenes, state, pointer, yAt, timeAt, goTo, play, pause, currentView, ring };
  }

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
    stepPress();
    stepPointer(dt);
    const view = currentView();
    setThings(view);
    if (engine && stats) {
      const before = performance.now();
      drawSpace(view, dt);
      const drawn = performance.now();
      engine.finish();
      stats.frames += 1;
      stats.cpu += (drawn - before - stats.cpu) / Math.min(stats.frames, 30);
      stats.gpu += (performance.now() - drawn - stats.gpu) / Math.min(stats.frames, 30);
    } else if (engine) drawSpace(view, dt);
    const active = view.u < 0.5 ? view.a : view.b;
    if (active !== state.active) setActive(active);
    fadeCaptions();
    fadeBridge(view);
    renderProgress();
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
