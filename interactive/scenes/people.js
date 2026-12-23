// Scene 06, people. Behind the photographs the particles draw the people the
// caption names as a small constellation: one centre, the five undergraduates of
// the research team, three faculty mentors, two collaborators in London, and the
// boat team as a cluster. Light travels along the links between them.
// The photographs can be picked up and moved with a mouse or pen; touch is left
// alone so that swiping over a photograph still scrolls the page.

// The constellation is drawn larger than the stage box on purpose: it sits
// behind the photographs and shows around them.
const SCALE = 1.55;

function buildGraph() {
  const nodes = [{ at: [0, 0, 0], size: 0.085, glow: 1.5, tint: 1 }];
  const links = [];
  const join = (a, b, lift) => links.push({ a, b, lift });

  const mentors = [];
  for (let k = 0; k < 3; k += 1) {
    const angle = 0.5 + (k * Math.PI * 2) / 3;
    mentors.push(nodes.length);
    nodes.push({ at: [Math.cos(angle) * 0.72, 0.46, Math.sin(angle) * 0.72], size: 0.06, glow: 1.1, tint: 0 });
    join(0, nodes.length - 1, 0.12);
  }
  for (let k = 0; k < 5; k += 1) {
    const angle = 0.2 + (k * Math.PI * 2) / 5;
    const index = nodes.length;
    nodes.push({ at: [Math.cos(angle) * 0.48, -0.06 + 0.08 * Math.sin(k * 2.1), Math.sin(angle) * 0.48], size: 0.045, glow: 0.9, tint: 0 });
    join(0, index, 0.05);
    join(index, mentors[k % 3], 0.1);
  }
  for (const at of [[0.86, -0.28, -0.3], [0.7, -0.46, 0.36]]) {
    nodes.push({ at, size: 0.05, glow: 1, tint: 0 });
    join(0, nodes.length - 1, 0.16);
  }
  const hub = nodes.length;
  nodes.push({ at: [-0.72, -0.34, 0.12], size: 0.04, glow: 0.8, tint: 0 });
  join(0, hub, 0.14);
  for (let k = 0; k < 9; k += 1) {
    const angle = (k * Math.PI * 2) / 9;
    const reach = 0.16 + 0.1 * ((k * 7) % 3) / 2;
    nodes.push({
      at: [-0.72 + Math.cos(angle) * reach, -0.34 + 0.12 * Math.sin(k * 1.7), 0.12 + Math.sin(angle) * reach],
      size: 0.026,
      glow: 0.6,
      tint: 0,
    });
    join(hub, nodes.length - 1, 0.03);
  }
  nodes.forEach(node => {
    node.at = node.at.map(value => value * SCALE);
    node.size *= SCALE * 0.9;
  });
  links.forEach(edge => {
    edge.lift *= SCALE;
  });
  return { nodes, links };
}

export default function create(env) {
  const n = env.count;
  const camera = { eye: [0, 0.75, 3.2], target: [0, 0.05, 0], fov: 34, blur: 1.1 };
  const { nodes, links } = buildGraph();

  // Per particle: which link it travels (or -1 for a node), where it started on
  // it, how fast it goes, and a small offset that gives the stream some width.
  const link = new Int16Array(n);
  const start = new Float32Array(n);
  const speed = new Float32Array(n);
  const offset = new Float32Array(n * 3);
  const still = new Float32Array(n * 5);
  const NODE_SHARE = 0.27;

  for (let i = 0; i < n; i += 1) {
    if (Math.random() < NODE_SHARE) {
      // A soft shell around a node; larger nodes get more particles.
      let pick = Math.random() * nodes.reduce((sum, node) => sum + node.size, 0);
      let node = nodes[0];
      for (const candidate of nodes) {
        pick -= candidate.size;
        if (pick <= 0) {
          node = candidate;
          break;
        }
      }
      const z = Math.random() * 2 - 1;
      const angle = Math.random() * Math.PI * 2;
      const ring = Math.sqrt(1 - z * z);
      const radius = node.size * (0.55 + 0.45 * Math.cbrt(Math.random()));
      link[i] = -1;
      still[i * 5] = node.at[0] + ring * Math.cos(angle) * radius;
      still[i * 5 + 1] = node.at[1] + z * radius;
      still[i * 5 + 2] = node.at[2] + ring * Math.sin(angle) * radius;
      still[i * 5 + 3] = node.glow * (0.5 + 0.5 * Math.random());
      still[i * 5 + 4] = node.tint;
    } else {
      link[i] = Math.floor(Math.random() * links.length);
      start[i] = Math.random();
      speed[i] = 0.05 + 0.05 * Math.random();
      for (let k = 0; k < 3; k += 1) offset[i * 3 + k] = (Math.random() + Math.random() - 1) * 0.016;
    }
  }

  // ---------- The photographs ----------

  const prints = [...env.stage.querySelectorAll(".print")];
  const offsets = new Map(prints.map(print => [print, { x: 0, y: 0 }]));
  let timers = [];

  function place(print) {
    const at = offsets.get(print);
    print.style.setProperty("--x", `${at.x}px`);
    print.style.setProperty("--y", `${at.y}px`);
  }

  function raise(print) {
    prints.forEach(other => other.classList.toggle("is-top", other === print));
  }

  function cancelDemo() {
    timers.forEach(id => window.clearTimeout(id));
    timers = [];
    prints.forEach(print => {
      print.style.transition = "";
    });
  }

  prints.forEach(print => {
    print.classList.add("is-draggable");
    let grab = null;
    print.addEventListener("pointerdown", event => {
      if (event.pointerType === "touch" || event.button !== 0) return;
      cancelDemo();
      env.interact();
      const at = offsets.get(print);
      grab = { x: event.clientX - at.x, y: event.clientY - at.y };
      print.setPointerCapture(event.pointerId);
      print.classList.add("is-held");
      raise(print);
    });
    print.addEventListener("pointermove", event => {
      if (!grab) return;
      const at = offsets.get(print);
      at.x = event.clientX - grab.x;
      at.y = event.clientY - grab.y;
      place(print);
    });
    const drop = () => {
      grab = null;
      print.classList.remove("is-held");
    };
    print.addEventListener("pointerup", drop);
    print.addEventListener("pointercancel", drop);
  });

  let turn = 0.4;
  let first = true;

  function update(data, t, dt) {
    if (!env.reduced) turn += dt * 0.09;
    camera.eye[0] = Math.sin(turn) * 3.2;
    camera.eye[2] = Math.cos(turn) * 3.2;
    if (env.reduced && !first) return false;
    for (let i = 0; i < n; i += 1) {
      const o = i * 5;
      const which = link[i];
      if (which < 0) {
        if (!first) continue;
        data[o] = still[o];
        data[o + 1] = still[o + 1];
        data[o + 2] = still[o + 2];
        data[o + 3] = still[o + 3];
        data[o + 4] = still[o + 4];
        continue;
      }
      const edge = links[which];
      const a = nodes[edge.a].at;
      const b = nodes[edge.b].at;
      let s = start[i] + speed[i] * t;
      s -= Math.floor(s);
      const bow = 4 * s * (1 - s) * edge.lift;
      data[o] = a[0] + (b[0] - a[0]) * s + offset[i * 3];
      data[o + 1] = a[1] + (b[1] - a[1]) * s + bow + offset[i * 3 + 1];
      data[o + 2] = a[2] + (b[2] - a[2]) * s + offset[i * 3 + 2];
      // Each link carries a few brighter pulses along a faint thread.
      let pulse = s * 3 - t * 0.25 + which * 0.37;
      pulse -= Math.floor(pulse);
      data[o + 3] = 0.16 + (pulse < 0.14 ? 0.8 * (1 - pulse / 0.14) : 0);
      data[o + 4] = 0;
    }
    first = false;
    return true;
  }

  return {
    camera,
    gain: 0.6,
    update,
    drag(dx) {
      turn -= dx * 0.006;
    },
    start() {
      first = true;
    },
    stop() {
      cancelDemo();
    },
    // Playing by itself, the scene nudges the top photograph aside and back.
    demo() {
      if (env.reduced || prints.length < 2) return;
      cancelDemo();
      const print = prints[1];
      const at = offsets.get(print);
      const home = { x: at.x, y: at.y };
      print.style.transition = "transform .9s cubic-bezier(.22, .61, .36, 1)";
      raise(print);
      timers.push(
        window.setTimeout(() => {
          at.x = home.x - 46;
          at.y = home.y - 34;
          place(print);
        }, 1500)
      );
      timers.push(
        window.setTimeout(() => {
          at.x = home.x;
          at.y = home.y;
          place(print);
        }, 4200)
      );
      timers.push(window.setTimeout(cancelDemo, 5400));
    },
  };
}
