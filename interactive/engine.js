// One cloud of particles, drawn with WebGL2. No libraries.
//
// Every scene owns a "cloud": a Float32Array with five numbers per particle,
// [x, y, z, energy, tint]. The engine draws a blend of two clouds, so that the
// same particles flow from one scene's shape into the next as the page scrolls.
// How they travel between two shapes (a common drift, a front that sweeps across,
// a twist, a burst) is set per passage by the page. The pointer acts on the drawn
// picture: it lights and parts the particles, gathers them while held down, and
// each click sends a ring through them.

const STRIDE = 5;

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosA;
layout(location = 1) in vec2 aLookA;
layout(location = 2) in vec3 aPosB;
layout(location = 3) in vec2 aLookB;
layout(location = 4) in vec4 aSeed;
uniform mat4 uViewProj;
uniform float uMix;
uniform float uTime;
uniform float uSwirl;
uniform float uStagger;
uniform vec3 uFlow;
uniform vec4 uSweep;
uniform float uTwist;
uniform float uBurst;
uniform vec3 uCentreA;
uniform vec3 uCentreB;
uniform float uFocus;
uniform float uBlur;
uniform float uSize;
uniform float uGain;
uniform float uAspect;
uniform float uZoom;
uniform vec2 uShift;
uniform vec4 uPointer;
uniform vec2 uWell;
uniform vec4 uRipple[4];
out float vAlpha;
out float vTint;

void main() {
  // Each particle leaves at its own moment, so a shape dissolves and reforms.
  // With a sweep, those upstream leave first and a front crosses the shape. The
  // larger the stagger, the shorter each flight and the more of both shapes
  // stands at any moment.
  float along = dot((aPosA - uCentreA) + (aPosB - uCentreB), uSweep.xyz) * 0.25 + 0.5;
  float order = mix(aSeed.x, clamp(along, 0.0, 1.0), uSweep.w);
  float m = clamp(uMix * (1.0 + uStagger) - order * uStagger, 0.0, 1.0);
  m = m * m * (3.0 - 2.0 * m);
  vec3 p = mix(aPosA, aPosB, m);
  vec2 look = mix(aLookA, aLookB, m);

  // Mid-flight the particles share a course: they turn about the vertical axis,
  // spread from or close on the centre, drift one way together, and wander a little.
  float mid = sin(m * 3.14159265);
  vec3 centre = mix(uCentreA, uCentreB, m);
  vec3 arm = p - centre;
  float angle = uTwist * mid * (0.4 + 0.9 * aSeed.z);
  float ca = cos(angle);
  float sa = sin(angle);
  arm = vec3(arm.x * ca + arm.z * sa, arm.y, arm.z * ca - arm.x * sa);
  arm += normalize(arm + vec3(1e-4)) * uBurst * mid * (0.3 + aSeed.y);
  p = centre + arm + uFlow * mid * (0.45 + 0.9 * aSeed.y);
  vec3 turn = vec3(
    sin(aSeed.y * 6.2832 + uTime * 0.7 + p.y * 2.3),
    cos(aSeed.z * 6.2832 + uTime * 0.6 + p.z * 2.3),
    sin(aSeed.w * 6.2832 + uTime * 0.5 + p.x * 2.3));
  p += turn * mid * uSwirl * (0.3 + aSeed.x);

  vec4 clip = uViewProj * vec4(p, 1.0);
  float depth = clip.w;

  // Lens crop and shift place the subject inside its box on the page.
  clip.xy = clip.xy * uZoom + uShift * clip.w;

  // The pointer, on screen. Moving, it parts the particles and lights them.
  vec2 spot = clip.xy / clip.w;
  vec2 away = (spot - uPointer.xy) * vec2(uAspect, 1.0);
  float gap = dot(away, away);
  vec2 outward = away / (sqrt(gap) + 1e-5);
  vec2 move = outward * uPointer.z * exp(-gap / 0.014);
  float lit = uPointer.w * exp(-gap / 0.03);

  // Held down, it gathers them into a turning knot.
  float hold = uWell.x * exp(-gap / 0.1);
  float wind = hold * uWell.y * (0.5 + aSeed.y);
  float cw = cos(wind);
  float sw = sin(wind);
  vec2 wound = vec2(away.x * cw - away.y * sw, away.x * sw + away.y * cw) * (1.0 - 0.8 * hold);
  move += wound - away;
  lit += 0.8 * hold;

  // Each click sends a ring outward through them.
  for (int k = 0; k < 4; k += 1) {
    vec4 ring = uRipple[k];
    vec2 from = (spot - ring.xy) * vec2(uAspect, 1.0);
    float reach = length(from) + 1e-5;
    float off = (reach - ring.z) / 0.075;
    float band = ring.w * exp(-off * off);
    move += from / reach * band * 0.085;
    lit += band * 1.6;
  }
  clip.xy += move * vec2(1.0 / uAspect, 1.0) * clip.w;
  gl_Position = clip;

  // Depth of field, as a lens does it: off the focal plane a particle grows and
  // thins out, without limit toward the camera and up to a fixed blur far away.
  float coc = abs(1.0 - uFocus / max(depth, 0.05)) * uBlur;
  float spread = 1.0 + coc * 5.0;
  float size = uSize * uZoom * (0.5 + aSeed.w) * (0.55 + 0.6 * look.x)
    * (uFocus / max(depth, 0.05)) * spread;
  gl_PointSize = clamp(size, 1.0, 72.0);
  vAlpha = uGain * look.x * (1.0 + lit) / (spread * spread) * min(1.0, size * size);
  vTint = look.y;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in float vAlpha;
in float vTint;
uniform vec3 uBase;
uniform vec3 uAccent;
out vec4 color;

void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  float a = (1.0 - r2) * (1.0 - r2) * vAlpha;
  color = vec4(mix(uBase, uAccent, clamp(vTint, 0.0, 1.0)) * a, a);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) || "shader did not compile");
  }
  return shader;
}

function link(gl) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || "program did not link");
  }
  return program;
}

// ---------- Small matrix helpers (column-major, as WebGL expects) ----------

function perspective(fovDegrees, aspect, near, far) {
  const f = 1 / Math.tan((fovDegrees * Math.PI) / 360);
  const nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}

function lookAt(eye, target) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let length = Math.hypot(zx, zy, zz) || 1;
  zx /= length;
  zy /= length;
  zz /= length;
  // x = up cross z, with up = (0, 1, 0)
  let xx = zz;
  let xz = -zx;
  length = Math.hypot(xx, xz) || 1;
  xx /= length;
  xz /= length;
  const yx = zy * xz;
  const yy = zz * xx - zx * xz;
  const yz = -zy * xx;
  return [
    xx, yx, zx, 0,
    0, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ];
}

function multiply(a, b) {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[column * 4 + k];
      out[column * 4 + row] = sum;
    }
  }
  return out;
}

// ---------- Engine ----------

export function createEngine(canvas, count) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    premultipliedAlpha: true,
    powerPreference: "high-performance",
  });
  if (!gl) return null;

  const program = link(gl);
  const uniform = {};
  for (const name of [
    "uViewProj", "uMix", "uTime", "uSwirl", "uStagger", "uFlow", "uSweep", "uTwist", "uBurst",
    "uCentreA", "uCentreB", "uFocus", "uBlur", "uSize", "uGain", "uAspect", "uZoom",
    "uShift", "uPointer", "uWell", "uRipple[0]", "uBase", "uAccent",
  ]) {
    uniform[name] = gl.getUniformLocation(program, name);
  }

  function seedBuffer(n) {
    const seeds = new Float32Array(n * 4);
    for (let i = 0; i < seeds.length; i += 1) seeds[i] = Math.random();
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
    return buffer;
  }

  function createCloud(n = count) {
    const data = new Float32Array(n * STRIDE);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    return { data, buffer, count: n, dirty: true };
  }

  function upload(cloud) {
    gl.bindBuffer(gl.ARRAY_BUFFER, cloud.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloud.data);
    cloud.dirty = false;
  }

  const seeds = seedBuffer(count);

  // Far dust that drifts behind every scene and gives the space some depth.
  const DUST = Math.min(2600, Math.round(count * 0.035));
  const dust = createCloud(DUST);
  const dustSeeds = seedBuffer(DUST);
  for (let i = 0; i < DUST; i += 1) {
    const radius = 2.6 + 6 * Math.random();
    const theta = Math.random() * Math.PI * 2;
    const y = (Math.random() * 2 - 1) * 3.4;
    dust.data[i * STRIDE] = Math.cos(theta) * radius;
    dust.data[i * STRIDE + 1] = y;
    dust.data[i * STRIDE + 2] = Math.sin(theta) * radius;
    dust.data[i * STRIDE + 3] = 0.25 + 0.5 * Math.random();
    dust.data[i * STRIDE + 4] = Math.random() < 0.08 ? 1 : 0;
  }
  upload(dust);

  const vao = gl.createVertexArray();
  let width = 0;
  let height = 0;
  let ratio = 1;
  let viewProj = new Float32Array(16);
  let lens = { zoom: 1, shift: [0, 0] };
  // The camera of the last frame, kept for ray(): eye, axes, and half-view tangents.
  const view = { eye: [0, 0, 3.4], right: [1, 0, 0], up: [0, 1, 0], back: [0, 0, 1], tanX: 0.5, tanY: 0.33 };
  const STILL = new Float32Array(16);

  function resize() {
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const h = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (w === width && h === height) return;
    width = w;
    height = h;
    canvas.width = w;
    canvas.height = h;
  }

  function bind(cloudA, cloudB, seedData) {
    const bytes = STRIDE * 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, cloudA.buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, bytes, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, bytes, 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, cloudB.buffer);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, bytes, 0);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, bytes, 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, seedData);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 0, 0);
  }

  // frame: { a, b, mix, eye, target, fov, focus, blur, zoom, shift, base, accent,
  //          gain, size, time,
  //          swirl, stagger, flow [x, y, z], sweep [x, y, z, amount], twist, burst,
  //          centreA, centreB        how the particles travel between the two shapes
  //          pointer [x, y, push, light], well [strength, turn],
  //          ripples Float32Array(16) of [x, y, radius, strength] }
  function render(frame) {
    resize();
    const aspect = width / height;
    const camera = lookAt(frame.eye, frame.target);
    viewProj = multiply(perspective(frame.fov, aspect, 0.05, 60), camera);
    lens = { zoom: frame.zoom, shift: frame.shift };
    view.eye = [frame.eye[0], frame.eye[1], frame.eye[2]];
    view.right = [camera[0], camera[4], camera[8]];
    view.up = [camera[1], camera[5], camera[9]];
    view.back = [camera[2], camera[6], camera[10]];
    view.tanY = Math.tan((frame.fov * Math.PI) / 360);
    view.tanX = view.tanY * aspect;

    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(program);
    gl.bindVertexArray(vao);

    gl.uniformMatrix4fv(uniform.uViewProj, false, viewProj);
    gl.uniform1f(uniform.uTime, frame.time);
    gl.uniform1f(uniform.uFocus, frame.focus);
    gl.uniform1f(uniform.uBlur, frame.blur);
    // With fewer particles (small devices) each one is drawn larger and brighter.
    const fewer = 84000 / count;
    const size = 2.3 * ratio * Math.max(0.75, height / ratio / 900) * Math.pow(fewer, 0.25);
    gl.uniform1f(uniform.uSize, size);
    gl.uniform1f(uniform.uAspect, aspect);
    gl.uniform3fv(uniform.uBase, frame.base);
    gl.uniform3fv(uniform.uAccent, frame.accent);

    // Dust: never cropped, shifted or touched by the pointer.
    gl.uniform1f(uniform.uMix, 0);
    gl.uniform1f(uniform.uSwirl, 0);
    gl.uniform1f(uniform.uStagger, 0.5);
    gl.uniform3f(uniform.uFlow, 0, 0, 0);
    gl.uniform4f(uniform.uSweep, 0, 0, 0, 0);
    gl.uniform1f(uniform.uTwist, 0);
    gl.uniform1f(uniform.uBurst, 0);
    gl.uniform1f(uniform.uGain, 0.4);
    gl.uniform1f(uniform.uZoom, 1);
    gl.uniform2f(uniform.uShift, 0, 0);
    gl.uniform4f(uniform.uPointer, 0, 0, 0, 0);
    gl.uniform2f(uniform.uWell, 0, 0);
    gl.uniform4fv(uniform["uRipple[0]"], STILL);
    bind(dust, dust, dustSeeds);
    gl.drawArrays(gl.POINTS, 0, DUST);

    const flow = frame.flow || STILL;
    const sweep = frame.sweep || STILL;
    gl.uniform1f(uniform.uMix, frame.mix);
    gl.uniform1f(uniform.uSize, size * (frame.size || 1));
    gl.uniform1f(uniform.uSwirl, frame.swirl);
    gl.uniform1f(uniform.uStagger, frame.stagger === undefined ? 0.5 : frame.stagger);
    gl.uniform3f(uniform.uFlow, flow[0], flow[1], flow[2]);
    gl.uniform4f(uniform.uSweep, sweep[0], sweep[1], sweep[2], sweep[3]);
    gl.uniform1f(uniform.uTwist, frame.twist || 0);
    gl.uniform1f(uniform.uBurst, frame.burst || 0);
    gl.uniform3fv(uniform.uCentreA, frame.centreA || STILL.subarray(0, 3));
    gl.uniform3fv(uniform.uCentreB, frame.centreB || STILL.subarray(0, 3));
    gl.uniform1f(uniform.uGain, frame.gain * Math.sqrt(fewer));
    gl.uniform1f(uniform.uZoom, frame.zoom);
    gl.uniform2f(uniform.uShift, frame.shift[0], frame.shift[1]);
    gl.uniform4f(uniform.uPointer, frame.pointer[0], frame.pointer[1], frame.pointer[2], frame.pointer[3] || 0);
    gl.uniform2f(uniform.uWell, frame.well ? frame.well[0] : 0, frame.well ? frame.well[1] : 0);
    gl.uniform4fv(uniform["uRipple[0]"], frame.ripples || STILL);
    bind(frame.a, frame.b, seeds);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.bindVertexArray(null);
  }

  // World point to CSS pixels in the window, for labels placed over the canvas.
  function project(x, y, z) {
    const m = viewProj;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    const cx = (m[0] * x + m[4] * y + m[8] * z + m[12]) * lens.zoom + lens.shift[0] * w;
    const cy = (m[1] * x + m[5] * y + m[9] * z + m[13]) * lens.zoom + lens.shift[1] * w;
    return {
      x: (cx / w * 0.5 + 0.5) * canvas.clientWidth,
      y: (0.5 - cy / w * 0.5) * canvas.clientHeight,
      visible: w > 0.05,
    };
  }

  // The reverse of project: the ray through a window point, { origin, direction }.
  function ray(x, y) {
    const nx = ((x / canvas.clientWidth) * 2 - 1 - lens.shift[0]) / lens.zoom * view.tanX;
    const ny = (1 - (y / canvas.clientHeight) * 2 - lens.shift[1]) / lens.zoom * view.tanY;
    const d = [0, 0, 0];
    for (let k = 0; k < 3; k += 1) d[k] = view.right[k] * nx + view.up[k] * ny - view.back[k];
    const length = Math.hypot(d[0], d[1], d[2]) || 1;
    return { origin: view.eye.slice(), direction: [d[0] / length, d[1] / length, d[2] / length] };
  }

  // Waits for the GPU to finish the frame. Only for measuring.
  function finish() {
    gl.finish();
  }

  resize();
  return { count, createCloud, upload, render, project, ray, finish };
}
