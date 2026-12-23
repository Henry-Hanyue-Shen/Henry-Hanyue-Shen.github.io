// Scene 04, mathematics. The minimizing cube-apex body in dimension 3,
//   P_A = conv([-1,1]^3 with +-(1+A, 1, 1)),
// turning beside its polar dual (arXiv:2610.11014). Both bodies are drawn in
// particles, and both volumes are measured on the bodies themselves.

const MAX_HEIGHT = 3;
const FLOOR = 32 / 3;
const INITIAL_YAW = -0.62;
const INITIAL_TILT = 0.2;
const TURN = 2.6; // the original 0.2 radians per second over the 13-second passage
const MAX_TILT = 1.1;

// Where each body sits, its largest radius, and its part of the particles.
const PLACES = [
  { x: -0.33, z: 0.04, radius: 0.64, share: 0.65, energy: 0.5 },
  { x: 0.64, z: -0.2, radius: 0.32, share: 0.35, energy: 0.66 },
];
const EDGE_SHARE = 0.6;
const CORNER_SHARE = 0.04;
const EDGE_WIDTH = 0.0045;
const CORNER_WIDTH = 0.007;

// ---------- Geometry ----------

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = a => Math.hypot(a[0], a[1], a[2]);
const normalOf = (points, loop) =>
  cross(sub(points[loop[1]], points[loop[0]]), sub(points[loop[2]], points[loop[1]]));

// Corner 0 is the apex and corner i + 4 is the opposite of corner i. The cube
// corner (1, 1, 1) lies on the edge from the apex to (-1, 1, 1), so it is not listed.
function solidPoints(A) {
  const half = [[1 + A, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1]];
  return [...half, ...half.map(p => p.map(v => -v))];
}

// Faces of P_A, counterclockwise from outside, the same for every A > 0. At A = 0
// faces 2 and 3 are the two halves of one side of the cube.
const HALF_FACES = [[0, 1, 6, 7], [0, 7, 5, 2], [0, 3, 1], [0, 2, 3]];
const SOLID_FACES = [
  ...HALF_FACES,
  ...HALF_FACES.map(loop => loop.map(i => (i + 4) % 8).reverse()),
];

// The dual has a corner for each face and a face for each corner: walk around the corner.
function dualFaces(faces) {
  return faces.map((_, corner) => {
    const first = faces.findIndex(loop => loop.includes(corner));
    const ring = [];
    let at = first;
    do {
      ring.push(at);
      const loop = faces[at];
      const before = loop[(loop.indexOf(corner) + loop.length - 1) % loop.length];
      at = faces.findIndex(next => {
        const k = next.indexOf(corner);
        return k >= 0 && next[(k + 1) % next.length] === before;
      });
    } while (at !== first);
    return ring;
  });
}
const FACES = [SOLID_FACES, dualFaces(SOLID_FACES)];

function edgesOf(faces) {
  const edges = [];
  faces.forEach((loop, f) => loop.forEach((a, k) => {
    const b = loop[(k + 1) % loop.length];
    if (a < b) edges.push({ a, b, faces: [f, faces.findIndex(o => o !== f && o.includes(a) && o.includes(b))] });
  }));
  return edges;
}
const EDGES = FACES.map(edgesOf);

// The accent marks the edges at the apices and, in the dual, the facets they cut.
const isMarked = [
  edge => edge.a % 4 === 0 || edge.b % 4 === 0,
  edge => edge.faces.some(f => f % 4 === 0),
];
// These edges vanish at A = 0: a diagonal of a cube side, and a single point of the dual.
const vanishes = [
  edge => edge.a % 4 === 0 && edge.b === edge.a + 3,
  edge => edge.a % 4 === 2 && edge.b === edge.a + 1,
];

function volume(points, faces) {
  let sum = 0;
  faces.forEach(loop => {
    for (let k = 1; k < loop.length - 1; k += 1) {
      sum += dot(points[loop[0]], cross(points[loop[k]], points[loop[k + 1]])) / 6;
    }
  });
  return sum;
}

// A face in the plane normal . p = h gives the dual corner normal / h.
function bodiesFor(A) {
  const solid = solidPoints(A);
  const dual = SOLID_FACES.map(loop => {
    const normal = normalOf(solid, loop);
    const h = dot(normal, solid[loop[0]]);
    return normal.map(v => v / h);
  });
  return [solid, dual];
}

const productOf = bodies => volume(bodies[0], FACES[0]) * volume(bodies[1], FACES[1]);

// The volume product does not depend on scale, so the solid is drawn a little
// larger when A is small. It still grows with A.
function scalesFor(A) {
  const reach = Math.hypot(1 + A, 1, 1);
  const most = Math.hypot(1 + MAX_HEIGHT, 1, 1);
  return [(PLACES[0].radius / most) * Math.pow(most / reach, 0.6), PLACES[1].radius];
}

function centreOf(points, loop) {
  return [0, 1, 2].map(k => loop.reduce((sum, i) => sum + points[i][k], 0) / loop.length);
}

// ---------- Particles ----------

function shuffled(n) {
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i += 1) order[i] = i;
  for (let i = n - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const keep = order[i];
    order[i] = order[j];
    order[j] = keep;
  }
  return order;
}

// Every particle has a permanent home in a triangle made of two neighbouring
// corners of a face and the centre of that face. Each body has 16 anchor points
// (8 corners, then 8 face centres) and 30 groups (14 edges, 8 faces, 8 corners).
const ANCHORS = 16;
const GROUPS = 30;

function settle(n) {
  const home = {
    a: new Uint8Array(n), b: new Uint8Array(n), c: new Uint8Array(n),
    u: new Float32Array(n), v: new Float32Array(n),
    energy: new Float32Array(n), group: new Uint8Array(n),
  };
  const order = shuffled(n);
  const spread = width => -Math.log(1 - Math.random()) * width;
  const bodies = bodiesFor(1);
  const scales = scalesFor(1);
  let next = 0;

  PLACES.forEach((place, s) => {
    const points = bodies[s].map(p => p.map(v => v * scales[s]));
    const centres = FACES[s].map(loop => centreOf(points, loop));
    const put = (group, a, b, face, u, v, energy) => {
      const i = order[next];
      next += 1;
      home.a[i] = s * ANCHORS + a;
      home.b[i] = s * ANCHORS + b;
      home.c[i] = s * ANCHORS + 8 + face;
      home.u[i] = u;
      home.v[i] = v;
      home.group[i] = s * GROUPS + group;
      home.energy[i] = place.energy * energy * (0.6 + 0.8 * Math.random());
    };

    // Shares out `count` particles in proportion to the weights.
    const deal = (count, weights, each) => {
      const sum = weights.reduce((x, y) => x + y, 0);
      let running = 0;
      let done = 0;
      weights.forEach((weight, g) => {
        running += weight;
        const upTo = Math.round((count * running) / sum);
        for (let k = done; k < upTo; k += 1) each(g, (k - done + Math.random()) / (upTo - done), k);
        done = upTo;
      });
    };

    const total = s === 0 ? Math.round(n * place.share) : n - next;
    const onEdges = Math.round(total * EDGE_SHARE);
    const onCorners = Math.round(total * CORNER_SHARE);

    // Edges: a thin beam that reaches a little way into the two faces beside it.
    const edges = EDGES[s];
    deal(onEdges, edges.map(e => length(sub(points[e.a], points[e.b]))), (g, along, k) => {
      const e = edges[g];
      const face = e.faces[k % 2];
      const side = sub(points[e.b], points[e.a]);
      const inward = length(cross(side, sub(centres[face], points[e.a]))) / length(side);
      const v = Math.min(0.5, spread(EDGE_WIDTH) / inward);
      put(g, e.a, e.b, face, along * (1 - v), v, 1);
    });

    // Faces: a sparse sheet, even over each triangle between an edge and the centre.
    const fans = FACES[s].flatMap((loop, f) => loop.map((a, k) => ({ f, a, b: loop[(k + 1) % loop.length] })));
    const area = t => length(cross(sub(points[t.b], points[t.a]), sub(centres[t.f], points[t.a])));
    deal(total - onEdges - onCorners, fans.map(area), (g, _, k) => {
      let u = Math.random();
      let v = Math.random();
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      put(14 + fans[g].f, fans[g].a, fans[g].b, fans[g].f, u, v, 1.3);
    });

    // Corners: a small bright knot on the faces that meet there.
    deal(onCorners, points.map(() => 1), (corner, _, k) => {
      const around = fans.filter(t => t.a === corner || t.b === corner);
      const t = around[k % around.length];
      const other = t.a === corner ? t.b : t.a;
      const u = Math.min(0.4, spread(CORNER_WIDTH) / length(sub(points[other], points[corner])));
      const v = Math.min(0.4, spread(CORNER_WIDTH) / length(sub(centres[t.f], points[corner])));
      put(22 + corner, corner, other, t.f, u, v, 1.9);
    });
  });
  return home;
}

// ---------- Scene ----------

const smooth = u => {
  const x = Math.max(0, Math.min(1, u));
  return x * x * (3 - 2 * x);
};

export default function create(env) {
  const n = env.count;
  const camera = { eye: [0, 0.55, 3.25], target: [0, 0, 0], fov: 34, blur: 0.8 };
  const home = settle(n);
  const anchors = new Float64Array(2 * ANCHORS * 3);
  const placed = new Float64Array(2 * ANCHORS * 3);
  const normals = FACES.map(faces => faces.map(() => [0, 0, 0]));
  const baseGlow = new Float32Array(2 * GROUPS).fill(1);
  const baseTint = new Float32Array(2 * GROUPS);
  const glow = new Float32Array(2 * GROUPS);
  const tint = new Float32Array(2 * GROUPS);
  const spread = new Float32Array(2 * GROUPS);

  const ui = document.createElement("div");
  ui.className = "scene-ui";
  ui.innerHTML = `
    <div class="control">
      <div class="control-head"><label for="solid-height">Total apex height A</label><output></output></div>
      <input id="solid-height" type="range" min="0" max="${MAX_HEIGHT}" step="0.01" value="1">
    </div>
    <div class="readout" aria-hidden="true">
      <span class="readout-label">Volume product</span>
      <span class="readout-value"></span>
      <span class="readout-note"></span>
    </div>`;
  env.stage.append(ui);
  const slider = ui.querySelector("input");
  const output = ui.querySelector("output");
  const valueEl = ui.querySelector(".readout-value");
  const noteEl = ui.querySelector(".readout-note");
  const readout = ui.querySelector(".readout");
  const pairEl = document.createElement("span");
  pairEl.className = "readout-note";

  let target = 1;
  let height = 1;
  let yaw = INITIAL_YAW;
  let yawTarget = yaw;
  let tilt = INITIAL_TILT;
  let tiltTarget = tilt;
  let support = 0;
  let selected = -1;
  let hovered = -1;
  let mouse = null;
  let drawn = false;

  const ratioText = product => (product / FLOOR).toFixed(3);

  function setTarget(value) {
    const next = Math.max(0, Math.min(MAX_HEIGHT, value));
    if (next === target) return;
    target = next;
    drawn = false;
    slider.value = String(target);
    describe();
  }

  function describe() {
    const product = productOf(bodiesFor(target));
    output.textContent = target.toFixed(2);
    slider.setAttribute(
      "aria-valuetext",
      `${target.toFixed(2)}, volume product ${product.toFixed(2)}, ratio to the floor ${ratioText(product)}`,
    );
  }

  // Moves the anchor points, and with them every particle, to the bodies for this height.
  function setHeight(value) {
    height = value;
    const bodies = bodiesFor(height);
    const scales = scalesFor(height);
    support = scales[0] * scales[1];
    const accent = smooth(height / 0.35);
    bodies.forEach((points, s) => {
      const all = [...points, ...FACES[s].map(loop => centreOf(points, loop))];
      all.forEach((p, i) => {
        // The third cube axis points up.
        const o = (s * ANCHORS + i) * 3;
        anchors[o] = p[0] * scales[s];
        anchors[o + 1] = p[2] * scales[s];
        anchors[o + 2] = -p[1] * scales[s];
      });
      EDGES[s].forEach((edge, g) => {
        const marked = isMarked[s](edge);
        baseTint[s * GROUPS + g] = marked ? accent : 0;
        baseGlow[s * GROUPS + g] = (vanishes[s](edge) ? accent : 1) * (marked ? 1 + 0.3 * accent : 1);
      });
    });
    [0, 4].forEach(apex => {
      baseTint[22 + apex] = accent;
      baseGlow[22 + apex] = 1 + 0.5 * accent;
    });

    const product = productOf(bodies);
    valueEl.textContent = product.toFixed(2);
    noteEl.textContent = `floor 32/3 ≈ ${FLOOR.toFixed(2)} · ratio ${ratioText(product)}`;
  }

  // Turns both bodies in place, and lights each face from above, left and in front.
  function place() {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    for (let i = 0; i < 2 * ANCHORS; i += 1) {
      const spot = PLACES[i < ANCHORS ? 0 : 1];
      const o = i * 3;
      const x = anchors[o] * cy + anchors[o + 2] * sy;
      const z = anchors[o + 2] * cy - anchors[o] * sy;
      placed[o] = spot.x + x;
      placed[o + 1] = anchors[o + 1] * ct - z * st;
      placed[o + 2] = spot.z + anchors[o + 1] * st + z * ct;
    }
    // Both bodies turn together. Corner f of the other body is the rotated
    // normal of face f, scaled so its dot product on the face is scales[0] * scales[1].
    normals.forEach((faces, s) => faces.forEach((normal, f) => {
      const other = PLACES[1 - s];
      const o = ((1 - s) * ANCHORS + f) * 3;
      normal[0] = placed[o] - other.x;
      normal[1] = placed[o + 1];
      normal[2] = placed[o + 2] - other.z;
      const facing = (-0.42 * normal[0] + 0.6 * normal[1] + 0.68 * normal[2]) / length(normal);
      baseGlow[s * GROUPS + 14 + f] = 0.5 + 0.9 * Math.max(0, facing) ** 2;
    }));
  }

  // Clip the ray to all eight half-spaces. An id is the body number times
  // eight plus the entering face, so it survives every change of height.
  function pick(x, y) {
    const { origin, direction } = env.ray(x, y);
    let nearest = Infinity;
    let id = -1;
    for (let s = 0; s < 2; s += 1) {
      const spot = PLACES[s];
      const from = [origin[0] - spot.x, origin[1], origin[2] - spot.z];
      let enter = 0;
      let exit = nearest;
      let face = -1;
      for (let f = 0; f < 8; f += 1) {
        const normal = normals[s][f];
        const distance = support - dot(normal, from);
        const speed = dot(normal, direction);
        if (Math.abs(speed) < 1e-12) {
          if (distance < -1e-12) exit = -1;
        } else if (speed < 0) {
          const at = distance / speed;
          if (at > enter) {
            enter = at;
            face = f;
          }
        } else {
          exit = Math.min(exit, distance / speed);
        }
        if (enter > exit) break;
      }
      if (face < 0 || enter > exit || enter >= nearest) continue;
      // At the cube, remember which half of the square will split off under the finger.
      if (s === 0 && height === 0 && face % 4 === 2) {
        const across = sub(normals[1][face - 1], normals[1][face]);
        if (dot(across, from) + enter * dot(across, direction) < 0) face += 1;
      }
      nearest = enter;
      id = s * 8 + face;
    }
    return id;
  }

  function select(id) {
    selected = id;
    if (id < 0) {
      pairEl.remove();
    } else {
      pairEl.textContent = id < 8 ? "Facet ↔ dual vertex" : "Dual facet ↔ vertex";
      readout.append(pairEl);
    }
    drawn = false;
  }

  function preview(id) {
    if (id === hovered) return;
    hovered = id;
    env.stage.style.cursor = id < 0 ? "" : "pointer";
    drawn = false;
  }

  function highlight(id, strength) {
    const s = id < 8 ? 0 : 1;
    const f = id % 8;
    function light(i) {
      const face = s * GROUPS + 14 + i;
      const corner = (1 - s) * GROUPS + 22 + i;
      tint[face] = strength;
      tint[corner] = Math.max(baseTint[corner], strength);
      glow[face] = baseGlow[face] + 1.6 * strength;
      glow[corner] = baseGlow[corner] + 1.8 * strength;
      // Widen the knot so the accent shows around its bright core.
      spread[corner] = 1 + 2 * strength;
    }
    light(f);
    // Two triangles and their coincident dual vertices form one pair at A = 0.
    if (s === 0 && height === 0 && f % 4 >= 2) light(f ^ 1);
  }

  env.stage.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse") return;
    if (event.target.closest(".control")) {
      mouse = null;
      preview(-1);
      return;
    }
    mouse = [event.clientX, event.clientY];
    preview(pick(mouse[0], mouse[1]));
  });
  env.stage.addEventListener("pointerleave", event => {
    if (event.pointerType !== "mouse") return;
    mouse = null;
    preview(-1);
  });

  slider.addEventListener("input", () => {
    env.interact();
    setTarget(Number(slider.value));
  });
  setHeight(height);
  place();
  describe();

  function update(data, t, dt) {
    if (height !== target || yaw !== yawTarget || tilt !== tiltTarget) {
      const lag = env.reduced ? 0 : Math.exp(-dt * 9);
      yaw = Math.abs(yawTarget - yaw) < 1e-6 ? yawTarget : yawTarget + (yaw - yawTarget) * lag;
      tilt = Math.abs(tiltTarget - tilt) < 1e-6 ? tiltTarget : tiltTarget + (tilt - tiltTarget) * lag;
      if (height !== target) {
        const next = height + (target - height) * (1 - Math.exp(-dt * 5));
        setHeight(env.reduced || Math.abs(target - next) < 5e-4 ? target : next);
      }
      place();
      drawn = false;
    }
    if (mouse) preview(pick(mouse[0], mouse[1]));
    if (drawn) return false;
    drawn = true;
    glow.set(baseGlow);
    tint.set(baseTint);
    spread.fill(1);
    if (hovered >= 0 && hovered !== selected) highlight(hovered, 0.58);
    if (selected >= 0) highlight(selected, 1);

    const { a, b, c, u, v, energy, group } = home;
    for (let i = 0; i < n; i += 1) {
      const pa = a[i] * 3;
      const pb = b[i] * 3;
      const pc = c[i] * 3;
      const g = group[i];
      const scale = spread[g] === 1 ? 1 : Math.min(spread[g], 1 / (u[i] + v[i]));
      const wb = u[i] * scale;
      const wc = v[i] * scale;
      const wa = 1 - wb - wc;
      const spot = PLACES[g < GROUPS ? 0 : 1];
      const z = placed[pa + 2] * wa + placed[pb + 2] * wb + placed[pc + 2] * wc;
      const o = i * 5;
      data[o] = placed[pa] * wa + placed[pb] * wb + placed[pc] * wc;
      data[o + 1] = placed[pa + 1] * wa + placed[pb + 1] * wb + placed[pc + 1] * wc;
      data[o + 2] = z;
      // The near side is brighter than the far side, so the turn reads the right way.
      data[o + 3] = energy[i] * glow[g] * (1 + (0.65 * (z - spot.z)) / spot.radius);
      data[o + 4] = tint[g];
    }
    return true;
  }

  return {
    camera,
    update,
    progress(p) {
      setTarget(2.5 * smooth(p));
      yawTarget = INITIAL_YAW + (env.reduced ? 0 : TURN * p);
      tiltTarget = INITIAL_TILT;
    },
    tap(x, y) {
      const id = pick(x, y);
      if (id === selected) return;
      env.interact();
      select(id);
    },
    drag(dx, dy) {
      const next = Math.max(-MAX_TILT, Math.min(MAX_TILT, tiltTarget + dy * 0.008));
      if (!dx && next === tiltTarget) return;
      env.interact();
      yawTarget += dx * 0.008;
      tiltTarget = next;
      drawn = false;
    },
    start() {
      drawn = false;
    },
    stop() {
      mouse = null;
      preview(-1);
      select(-1);
    },
  };
}
