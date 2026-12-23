// Opening scene. The particles gather into the engraved portrait from the academic
// page: the engraving is dark ink on pale paper, so particles gather on the ink
// lines, brighter and set forward where the ink is heavier. Scrolling on walks the
// camera in and round to one side, so the flat picture turns out to have relief.
// A drag turns it by hand.

const PORTRAIT = new URL("../../assets/portrait-engraving-512.jpg", import.meta.url).href;

export default function create(env) {
  const n = env.count;
  const camera = { eye: [0, 0, 3.3], target: [0, 0, 0], fov: 34, blur: 1.2 };
  const shape = new Float32Array(n * 5);
  let pending = true;
  let turn = 0;
  let turnTarget = 0;
  let walk = 0;
  let walkTarget = 0;

  // Until the photograph has loaded, a soft disc.
  for (let i = 0; i < n; i += 1) {
    const radius = Math.sqrt(Math.random());
    const angle = Math.random() * Math.PI * 2;
    shape[i * 5] = Math.cos(angle) * radius;
    shape[i * 5 + 1] = Math.sin(angle) * radius;
    shape[i * 5 + 2] = (Math.random() - 0.5) * 0.2;
    shape[i * 5 + 3] = 0.25 + 0.3 * Math.random();
  }

  function sample(image) {
    const size = Math.min(400, image.naturalWidth);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, size, size);
    const pixels = ctx.getImageData(0, 0, size, size).data;

    // Ink weight (inverted brightness), stretched between the picture's ends.
    const light = new Float32Array(size * size);
    for (let i = 0; i < light.length; i += 1) {
      light[i] = 1 - (0.2126 * pixels[i * 4] + 0.7152 * pixels[i * 4 + 1] + 0.0722 * pixels[i * 4 + 2]) / 255;
    }
    const sorted = Float32Array.from(light).sort();
    const dark = sorted[Math.floor(sorted.length * 0.04)];
    const bright = sorted[Math.floor(sorted.length * 0.96)];
    for (let i = 0; i < light.length; i += 1) {
      light[i] = Math.max(0, Math.min(1, (light[i] - dark) / Math.max(0.05, bright - dark)));
    }

    // Running total of the weights for picking pixels: inside a round mask, and
    // leaning toward the middle of the picture, where the face is.
    const total = new Float32Array(size * size);
    let sum = 0;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const i = y * size + x;
        const r = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2;
        const edge = Math.max(0, Math.min(1, (1 - r) / 0.1));
        const middle = 0.35 + 0.65 * Math.pow(Math.max(0, 1 - r * r), 0.8);
        sum += edge * middle * (0.02 + Math.pow(light[i], 1.2));
        total[i] = sum;
      }
    }

    for (let p = 0; p < n; p += 1) {
      const pick = Math.random() * sum;
      let lo = 0;
      let hi = total.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (total[mid] < pick) lo = mid + 1;
        else hi = mid;
      }
      const x = ((lo % size) + Math.random()) / size;
      const y = (Math.floor(lo / size) + Math.random()) / size;
      const l = light[lo];
      shape[p * 5] = (x - 0.5) * 2;
      shape[p * 5 + 1] = (0.5 - y) * 2;
      shape[p * 5 + 2] = (l - 0.45) * 0.55 + (Math.random() - 0.5) * 0.05;
      shape[p * 5 + 3] = 0.22 + 0.9 * l;
      shape[p * 5 + 4] = 0;
    }
    pending = true;
  }

  const image = new Image();
  image.addEventListener("load", () => sample(image));
  image.src = PORTRAIT;

  return {
    camera,
    gain: 0.62,
    update(data, t, dt) {
      // The view drifts a little from side to side, and follows a drag.
      turn += (turnTarget - turn) * (1 - Math.exp(-dt * 4));
      turnTarget *= Math.exp(-dt * 0.9);
      walk = env.reduced ? walkTarget : walk + (walkTarget - walk) * (1 - Math.exp(-dt * 5));
      const eased = walk * walk * (3 - 2 * walk);
      const sway = env.reduced ? 0 : 0.2 * Math.sin(t * 0.32) * (1 - 0.6 * eased);
      const angle = turn + sway + 0.78 * eased;
      const reach = 3.3 - 0.5 * eased;
      camera.eye[0] = Math.sin(angle) * reach;
      camera.eye[1] = 0.25 * eased;
      camera.eye[2] = Math.cos(angle) * reach;
      if (!pending) return false;
      data.set(shape);
      pending = false;
      return true;
    },
    progress(p) {
      walkTarget = p;
    },
    drag(dx) {
      turnTarget = Math.max(-1.1, Math.min(1.1, turnTarget - dx * 0.006));
    },
    start() {
      pending = true;
    },
  };
}
