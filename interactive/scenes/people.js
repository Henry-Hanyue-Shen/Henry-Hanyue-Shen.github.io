// Scene 06, people. Behind the photographs the particles draw the people the
// caption names as a small constellation: one centre, three faculty mentors, the
// five undergraduates of the research team, two collaborators in London, and the
// boat team as a cluster. Light travels along the links between them.
//
// Scrolling through the scene brings the groups in one after another. Pointing at
// a light names it; a click on one sends a signal from it through everyone else.
// The photographs can be picked up and moved with a mouse or pen; touch is left
// alone so that swiping over a photograph still scrolls the page.

// The constellation is drawn larger than the stage box on purpose: it sits
// behind the photographs and shows around them.
const SCALE = 1.55;

const ROLES = ["Me", "Faculty mentor", "Undergraduate researcher", "Collaborator in London", "Stevens Electric Boatworks"];
// How far through the scene each group starts to appear, and how long it takes.
const ARRIVES = [0, 0.05, 0.24, 0.44, 0.62];
const ARRIVAL = 0.16;
const SIGNAL_SPEED = 1.15; // world units a second
const REACH = 36; // how close, in CSS pixels, the pointer must come to a light

function buildGraph() {
  const nodes = [{ at: [0, 0, 0], size: 0.085, glow: 1.5, tint: 1, group: 0 }];
  const links = [];
  const join = (a, b, lift, group) => links.push({ a, b, lift, group });

  const mentors = [];
  for (let k = 0; k < 3; k += 1) {
    const angle = 0.5 + (k * Math.PI * 2) / 3;
    mentors.push(nodes.length);
    nodes.push({ at: [Math.cos(angle) * 0.72, 0.46, Math.sin(angle) * 0.72], size: 0.06, glow: 1.1, tint: 0, group: 1 });
    join(0, nodes.length - 1, 0.12, 1);
  }
  for (let k = 0; k < 5; k += 1) {
    const angle = 0.2 + (k * Math.PI * 2) / 5;
    const index = nodes.length;
    nodes.push({
      at: [Math.cos(angle) * 0.48, -0.06 + 0.08 * Math.sin(k * 2.1), Math.sin(angle) * 0.48],
      size: 0.045,
      glow: 0.9,
      tint: 0,
      group: 2,
    });
    join(0, index, 0.05, 2);
    join(index, mentors[k % 3], 0.1, 2);
  }
  for (const at of [[0.86, -0.28, -0.3], [0.7, -0.46, 0.36]]) {
    nodes.push({ at, size: 0.05, glow: 1, tint: 0, group: 3 });
    join(0, nodes.length - 1, 0.16, 3);
  }
  const hub = nodes.length;
  nodes.push({ at: [-0.72, -0.34, 0.12], size: 0.04, glow: 0.8, tint: 0, group: 4 });
  join(0, hub, 0.14, 4);
  for (let k = 0; k < 9; k += 1) {
    const angle = (k * Math.PI * 2) / 9;
    const reach = 0.16 + 0.1 * ((k * 7) % 3) / 2;
    nodes.push({
      at: [-0.72 + Math.cos(angle) * reach, -0.34 + 0.12 * Math.sin(k * 1.7), 0.12 + Math.sin(angle) * reach],
      size: 0.026,
      glow: 0.6,
      tint: 0,
      group: 4,
    });
    join(hub, nodes.length - 1, 0.03, 4);
  }
  nodes.forEach(node => {
    node.at = node.at.map(value => value * SCALE);
    node.size *= SCALE * 0.9;
  });
  links.forEach(edge => {
    edge.lift *= SCALE;
    const a = nodes[edge.a].at;
    const b = nodes[edge.b].at;
    edge.length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  });
  return { nodes, links };
}

export default function create(env) {
  const n = env.count;
  const camera = { eye: [0, 0.75, 3.2], target: [0, 0.05, 0], fov: 34, blur: 1.1 };
  const { nodes, links } = buildGraph();

  // Per particle: which link it travels, or for a particle of a node, -1 minus the
  // node's index; where it started on the link, how fast it goes, and a small
  // offset that gives the stream some width.
  const link = new Int16Array(n);
  const start = new Float32Array(n);
  const speed = new Float32Array(n);
  const offset = new Float32Array(n * 3);
  const still = new Float32Array(n * 5);
  const NODE_SHARE = 0.27;
  const sizes = nodes.reduce((sum, node) => sum + node.size, 0);

  for (let i = 0; i < n; i += 1) {
    if (Math.random() < NODE_SHARE) {
      // A soft shell around a node; larger nodes get more particles.
      let pick = Math.random() * sizes;
      let index = 0;
      for (let k = 0; k < nodes.length; k += 1) {
        pick -= nodes[k].size;
        if (pick <= 0) {
          index = k;
          break;
        }
      }
      const node = nodes[index];
      const z = Math.random() * 2 - 1;
      const angle = Math.random() * Math.PI * 2;
      const ring = Math.sqrt(1 - z * z);
      const radius = node.size * (0.55 + 0.45 * Math.cbrt(Math.random()));
      link[i] = -1 - index;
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

  // ---------- Groups arriving, and the signal ----------

  const level = ROLES.map(() => 1);
  const levelTarget = ROLES.map(() => 1);
  const far = new Float32Array(nodes.length); // distance of each node from the signal's source
  let signalAt = -1e9;
  let signalEnd = 0;
  let now = 0;

  function showAll() {
    for (let g = 0; g < levelTarget.length; g += 1) levelTarget[g] = 1;
  }

  // Distance along the links from one node to every other (the graph is tiny).
  function sendFrom(source) {
    far.fill(Infinity);
    far[source] = 0;
    let longest = 0;
    for (let pass = 0; pass < nodes.length; pass += 1) {
      let changed = false;
      for (const edge of links) {
        if (far[edge.a] + edge.length < far[edge.b]) {
          far[edge.b] = far[edge.a] + edge.length;
          changed = true;
        }
        if (far[edge.b] + edge.length < far[edge.a]) {
          far[edge.a] = far[edge.b] + edge.length;
          changed = true;
        }
      }
      if (!changed) break;
    }
    for (let k = 0; k < far.length; k += 1) longest = Math.max(longest, far[k]);
    signalAt = now;
    signalEnd = longest / SIGNAL_SPEED + 0.8;
  }

  // ---------- Naming a light ----------

  const tag = document.createElement("span");
  tag.className = "people-tag";
  tag.hidden = true;
  env.stage.append(tag);
  let named = -1; // the node whose name is showing
  let hovered = -1;
  let tapped = -1;
  let tappedUntil = 0;

  function nodeNear(x, y) {
    let best = -1;
    let bestGap = REACH;
    for (let k = 0; k < nodes.length; k += 1) {
      if (level[nodes[k].group] < 0.5) continue;
      const at = nodes[k].at;
      const p = env.project(at[0], at[1], at[2]);
      if (!p.visible) continue;
      const gap = Math.hypot(p.x - x, p.y - y);
      if (gap < bestGap) {
        bestGap = gap;
        best = k;
      }
    }
    return best;
  }

  function placeTag() {
    const want = tapped >= 0 && now < tappedUntil ? tapped : hovered;
    if (want < 0) {
      if (named >= 0) tag.hidden = true;
      named = -1;
      return;
    }
    if (want !== named) {
      named = want;
      tag.textContent = ROLES[nodes[want].group];
      tag.hidden = false;
    }
    const at = nodes[want].at;
    const p = env.project(at[0], at[1], at[2]);
    const box = env.stage.getBoundingClientRect();
    tag.style.transform = `translate(${(p.x - box.left).toFixed(1)}px, ${(p.y - box.top).toFixed(1)}px)`;
  }

  env.stage.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse") return;
    hovered = event.target.closest(".print") ? -1 : nodeNear(event.clientX, event.clientY);
    env.stage.style.cursor = hovered >= 0 ? "pointer" : "";
  });
  env.stage.addEventListener("pointerleave", () => {
    hovered = -1;
    env.stage.style.cursor = "";
  });

  // ---------- The photographs ----------

  const prints = [...env.stage.querySelectorAll(".print")];
  const offsets = new Map(prints.map(print => [print, { x: 0, y: 0 }]));
  // Scrolling through the scene eases the photographs apart a little.
  const DRIFT = [[-26, -18], [26, 18]];
  let lastProgress = -1;

  function place(print) {
    const at = offsets.get(print);
    print.style.setProperty("--x", `${at.x}px`);
    print.style.setProperty("--y", `${at.y}px`);
  }

  function raise(print) {
    prints.forEach(other => other.classList.toggle("is-top", other === print));
  }

  prints.forEach(print => {
    print.classList.add("is-draggable");
    let grab = null;
    print.addEventListener("pointerdown", event => {
      if (event.pointerType === "touch" || event.button !== 0) return;
      env.interact();
      showAll();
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
  let settled = false;

  function update(data, t, dt) {
    now = t;
    if (!env.reduced) turn += dt * 0.09;
    camera.eye[0] = Math.sin(turn) * 3.2;
    camera.eye[2] = Math.cos(turn) * 3.2;
    placeTag();

    let moving = false;
    for (let g = 0; g < level.length; g += 1) {
      const gap = levelTarget[g] - level[g];
      if (gap === 0) continue;
      level[g] = env.reduced || Math.abs(gap) < 0.002 ? levelTarget[g] : level[g] + gap * (1 - Math.exp(-dt * 4));
      moving = true;
    }
    const age = t - signalAt;
    const signalling = age < signalEnd;
    if (env.reduced && !first && !moving && !signalling && settled) return false;
    settled = !moving && !signalling;

    for (let i = 0; i < n; i += 1) {
      const o = i * 5;
      const which = link[i];
      if (which < 0) {
        const index = -1 - which;
        if (first) {
          data[o] = still[o];
          data[o + 1] = still[o + 1];
          data[o + 2] = still[o + 2];
        }
        let glow = 0;
        if (signalling) {
          const q = (age - far[index] / SIGNAL_SPEED) / 0.34;
          if (q > -1 && q < 1) glow = (1 - q * q) * (1 - q * q);
        }
        data[o + 3] = still[o + 3] * level[nodes[index].group] * (1 + 1.5 * glow);
        data[o + 4] = Math.max(still[o + 4], glow);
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
      let energy = 0.16 + (pulse < 0.14 ? 0.8 * (1 - pulse / 0.14) : 0);
      let tint = 0;
      if (signalling) {
        // The signal reaches a point on a link from whichever end is nearer its source.
        const fromA = far[edge.a] + s * edge.length;
        const fromB = far[edge.b] + (1 - s) * edge.length;
        const q = (age - (fromA < fromB ? fromA : fromB) / SIGNAL_SPEED) / 0.2;
        if (q > -1 && q < 1) {
          tint = (1 - q * q) * (1 - q * q);
          energy += 1.5 * tint;
        }
      }
      data[o + 3] = energy * level[edge.group];
      data[o + 4] = tint;
    }
    first = false;
    return true;
  }

  return {
    camera,
    gain: 0.6,
    update,
    progress(p) {
      if (p === lastProgress) return;
      lastProgress = p;
      for (let g = 1; g < levelTarget.length; g += 1) {
        const x = Math.max(0, Math.min(1, (p - ARRIVES[g]) / ARRIVAL));
        levelTarget[g] = x * x * (3 - 2 * x);
      }
      const eased = p * p * (3 - 2 * p);
      prints.forEach((print, k) => {
        const drift = DRIFT[k % DRIFT.length];
        const at = offsets.get(print);
        at.x = drift[0] * eased;
        at.y = drift[1] * eased;
        place(print);
      });
    },
    drag(dx) {
      turn -= dx * 0.006;
    },
    // A click on a light names it and sends a signal from it through the others.
    tap(x, y) {
      const index = nodeNear(x, y);
      if (index < 0) return;
      env.interact();
      showAll();
      tapped = index;
      tappedUntil = now + 2.8;
      if (!env.reduced) sendFrom(index);
    },
    start() {
      first = true;
      lastProgress = -1;
    },
    stop() {
      signalAt = -1e9;
      hovered = -1;
      tapped = -1;
      env.stage.style.cursor = "";
    },
  };
}
