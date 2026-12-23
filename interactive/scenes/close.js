// Closing scene. The particles settle into a slow spiral behind the last lines.
// It is first seen from above; scrolling to the end lowers the view to its side.

export default function create(env) {
  const n = env.count;
  const camera = { eye: [0, 1.35, 3.0], target: [0, 0, 0], fov: 36, blur: 0.9 };
  const shape = new Float32Array(n * 5);
  const ARMS = 2;
  const WIND = 0.42; // how tightly the arms wind: radius grows as exp(WIND * angle)

  for (let i = 0; i < n; i += 1) {
    const o = i * 5;
    const pick = Math.random();
    let radius;
    let angle;
    let height;
    let energy;
    if (pick < 0.2) {
      // The bright centre.
      radius = 0.3 * Math.pow(Math.random(), 1.6);
      angle = Math.random() * Math.PI * 2;
      height = (Math.random() - 0.5) * 0.16 * (1 - radius / 0.3);
      energy = 0.55 + 0.6 * (1 - radius / 0.3);
    } else {
      // The arms, thicker and fainter toward their ends.
      const along = Math.pow(Math.random(), 0.7);
      radius = 0.12 + 1.18 * along;
      const arm = Math.floor(Math.random() * ARMS);
      const spread = (Math.random() + Math.random() + Math.random() - 1.5) * (0.22 + 0.5 * along);
      angle = Math.log(radius / 0.12) / WIND + (arm * Math.PI * 2) / ARMS + spread;
      height = (Math.random() - 0.5) * 0.07 * (1 - 0.5 * along);
      energy = (0.28 + 0.5 * Math.random()) * (1 - 0.55 * along);
    }
    shape[o] = Math.cos(angle) * radius;
    shape[o + 1] = height;
    shape[o + 2] = Math.sin(angle) * radius;
    shape[o + 3] = energy;
    shape[o + 4] = pick > 0.2 && Math.random() < 0.06 ? 1 : 0;
  }

  let pending = true;
  let turn = 0;
  let spin = 0;
  let drop = 0;
  let dropTarget = 0;

  return {
    camera,
    fill: true,
    // Beside the text on a wide screen, below it on a narrow one.
    centreX: width => (width < 960 ? 0.5 : 0.66),
    centreY: width => (width < 960 ? 0.74 : 0.5),
    gain: 0.42,
    update(data, t, dt) {
      // The spiral turns because the camera circles it; a drag adds to the turn.
      const push = spin * (1 - Math.exp(-dt * 3));
      spin -= push;
      if (!env.reduced) turn += dt * 0.07;
      turn += push;
      drop = env.reduced ? dropTarget : drop + (dropTarget - drop) * (1 - Math.exp(-dt * 4));
      const eased = drop * drop * (3 - 2 * drop);
      // From 54 degrees above the plane down to 24, at a constant distance.
      const tilt = 0.42 + 0.53 * (1 - eased);
      const reach = 3.29;
      camera.eye[0] = Math.sin(turn) * Math.cos(tilt) * reach;
      camera.eye[1] = Math.sin(tilt) * reach;
      camera.eye[2] = Math.cos(turn) * Math.cos(tilt) * reach;
      if (!pending) return false;
      data.set(shape);
      pending = false;
      return true;
    },
    progress(p) {
      dropTarget = p;
    },
    drag(dx) {
      spin -= dx * 0.006;
    },
    start() {
      pending = true;
    },
  };
}
