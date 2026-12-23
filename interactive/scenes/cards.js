// Scene 05, being wrong. Behind the cards the particles form a Möbius band, a
// surface with one side and one edge: follow it round and you arrive on the back
// of where you started. The cards themselves are plain buttons in index.html.
// Scrolling through the scene turns them over one by one; a click turns any of them.

export default function create(env) {
  const n = env.count;
  const camera = { eye: [0, 1.3, 3.1], target: [0, 0, 0], fov: 34, blur: 0.9 };
  const shape = new Float32Array(n * 5);
  const RADIUS = 0.98;
  const HALF_WIDTH = 0.36;

  for (let i = 0; i < n; i += 1) {
    const o = i * 5;
    const u = Math.random() * Math.PI * 2;
    // A third of the particles trace the single edge; the rest fill the band.
    const onEdge = Math.random() < 0.34;
    const v = onEdge
      ? (Math.random() < 0.5 ? -1 : 1) * HALF_WIDTH * (1 - 0.03 * Math.random())
      : (Math.random() * 2 - 1) * HALF_WIDTH;
    const reach = RADIUS + v * Math.cos(u / 2);
    shape[o] = reach * Math.cos(u);
    shape[o + 1] = v * Math.sin(u / 2);
    shape[o + 2] = reach * Math.sin(u);
    shape[o + 3] = onEdge ? 1.0 : 0.2 + 0.25 * Math.random();
    shape[o + 4] = onEdge ? 0.75 : 0;
  }

  // ---------- The cards ----------

  const cards = [...env.stage.querySelectorAll(".card")];
  // How far through the scene each card goes over by itself.
  const TURN_AT = [0.3, 0.52, 0.74];
  let turnedByScroll = 0;

  function setTurned(card, turned) {
    card.setAttribute("aria-pressed", String(turned));
    card.querySelector(".card-front").setAttribute("aria-hidden", String(turned));
    card.querySelector(".card-back").setAttribute("aria-hidden", String(!turned));
  }

  cards.forEach(card => {
    setTurned(card, false);
    card.addEventListener("click", () => {
      env.interact();
      const turned = card.getAttribute("aria-pressed") !== "true";
      setTurned(card, turned);
      spin += turned ? 1.6 : -1.6;
    });
  });

  let pending = true;
  let turn = 0.6;
  let spin = 0;

  return {
    camera,
    gain: 0.6,
    update(data, t, dt) {
      // The band turns slowly, and a little faster each time a card goes over.
      const push = spin * (1 - Math.exp(-dt * 2.4));
      spin -= push;
      if (!env.reduced) turn += dt * 0.11 + push;
      camera.eye[0] = Math.sin(turn) * 3.1;
      camera.eye[2] = Math.cos(turn) * 3.1;
      if (!pending) return false;
      data.set(shape);
      pending = false;
      return true;
    },
    progress(p) {
      let count = 0;
      while (count < cards.length && p > TURN_AT[Math.min(count, TURN_AT.length - 1)]) count += 1;
      if (count === turnedByScroll) return;
      spin += count > turnedByScroll ? 1.6 : -1.6;
      turnedByScroll = count;
      cards.forEach((card, i) => setTurned(card, i < count));
    },
    drag(dx) {
      turn -= dx * 0.006;
    },
    start() {
      pending = true;
    },
    stop() {
      turnedByScroll = 0;
      cards.forEach(card => setTurned(card, false));
    },
  };
}
