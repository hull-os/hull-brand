/**
 * The Hull ring's moving texture: what the mask cuts out of the ring (the wyrm), in place of the old runes. A live
 * Turing pattern (Gray–Scott reaction–diffusion, like the Turing background in @chris/ui) unrolled along the band, so
 * it grows around the ring: thin traces, worms and dots, like a circuit board being drawn. The rates drift around the
 * ring and over time, so every kind of mark is on show at once; now and then an arc is wiped and grows back.
 *
 * It draws into a small canvas and hands each frame to an SVG <image> inside the mask (white keeps the ring, black
 * cuts it). The image sits in the rotating group, so the texture also turns with the ring.
 */

export type RingTextureOptions = {
  /** the band, in the mask's user units: centre, inner and outer radius */
  cx: number;
  cy: number;
  inner: number;
  outer: number;
  /** pixels the canvas uses per user unit (the logo's size on screen × devicePixelRatio ÷ its viewBox) */
  pxPerUnit: number;
};

const FPS = 15;
const STEPS = 28; // simulation steps per frame (growth speed)
const WIPE_EVERY_MS = 7000;
const DROP_EVERY_MS = 500;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function startRingTexture(image: SVGImageElement, o: RingTextureOptions): () => void {
  const margin = 1.3; // keep the cuts off the ring's own edges
  const r0 = o.inner + margin;
  const r1 = o.outer - margin;
  const rows = 22;
  const cell = (r1 - r0) / rows;
  const cols = Math.round((2 * Math.PI * (r0 + r1)) / 2 / cell);
  const n = rows * cols;

  let u = new Float32Array(n).fill(1);
  let v = new Float32Array(n);
  let u2 = new Float32Array(n);
  let v2 = new Float32Array(n);
  const feed = new Float32Array(n);
  const kill = new Float32Array(n);

  const setRates = (t: number) => {
    for (let x = 0; x < cols; x++) {
      const a = (x / cols) * Math.PI * 2;
      // three slow waves around the ring: traces (labyrinth), worms and dots, their borders drifting
      const w = 0.5 + 0.5 * Math.sin(a * 3 + t * 0.05) * Math.cos(a * 2 - t * 0.031);
      const f = 0.03 + 0.022 * w;
      const k = 0.0605 + 0.0035 * Math.sin(a * 5 + t * 0.043) + 0.12 * (f - 0.04);
      for (let y = 0; y < rows; y++) {
        feed[y * cols + x] = f;
        kill[y * cols + x] = k;
      }
    }
  };

  const drop = (cx: number, cy: number, r: number) => {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const y = cy + dy;
        if (y < 0 || y >= rows) continue;
        const i = y * cols + ((cx + dx + cols) % cols);
        u[i] = 0.5;
        v[i] = 0.25 + Math.random() * 0.05;
      }
  };

  /** clear an arc so it is drawn again */
  const wipe = (from: number, len: number) => {
    for (let x = from; x < from + len; x++)
      for (let y = 0; y < rows; y++) {
        const i = y * cols + (x % cols);
        u[i] = 1;
        v[i] = 0;
      }
    drop(from % cols, Math.floor(rows / 2), 2);
  };

  const step = () => {
    for (let y = 0; y < rows; y++) {
      // the band's edges reflect (no flux); around the ring it wraps
      const ym = (y === 0 ? 1 : y - 1) * cols;
      const yp = (y === rows - 1 ? rows - 2 : y + 1) * cols;
      const yc = y * cols;
      for (let x = 0; x < cols; x++) {
        const l = x === 0 ? cols - 1 : x - 1;
        const r = x === cols - 1 ? 0 : x + 1;
        const i = yc + x;
        const U = u[i];
        const V = v[i];
        const lapU = 0.2 * (u[yc + l] + u[yc + r] + u[ym + x] + u[yp + x]) + 0.05 * (u[ym + l] + u[ym + r] + u[yp + l] + u[yp + r]) - U;
        const lapV = 0.2 * (v[yc + l] + v[yc + r] + v[ym + x] + v[yp + x]) + 0.05 * (v[ym + l] + v[ym + r] + v[yp + l] + v[yp + r]) - V;
        const uvv = U * V * V;
        u2[i] = U + (lapU - uvv + feed[i] * (1 - U));
        v2[i] = V + (0.5 * lapV + uvv - (feed[i] + kill[i]) * V);
      }
    }
    [u, u2] = [u2, u];
    [v, v2] = [v2, v];
  };

  // the canvas covers the band's square; each pixel looks up its cell (polar) once
  const R = o.outer + 0.5;
  // at least 2.5 px a unit: thinner and the traces break into dashes
  const size = Math.min(440, Math.round(2 * R * Math.max(2.5, o.pxPerUnit)));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const img = ctx.createImageData(size, size);
  // per pixel: its cell (bilinear: the four around it) and how far it is between them
  const cellOf = new Int32Array(size * size).fill(-1);
  const x1Of = new Int32Array(size * size);
  const y1Of = new Int32Array(size * size);
  const wxOf = new Float32Array(size * size);
  const wyOf = new Float32Array(size * size);
  const fade = new Float32Array(size * size);
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const ux = ((px + 0.5) / size) * 2 * R - R;
      const uy = ((py + 0.5) / size) * 2 * R - R;
      const rr = Math.hypot(ux, uy);
      if (rr < r0 || rr > r1) continue;
      const a = (Math.atan2(uy, ux) + Math.PI * 2) % (Math.PI * 2);
      const fx = (a / (Math.PI * 2)) * cols - 0.5;
      const fy = Math.max(0, Math.min(rows - 1.001, (rr - r0) / cell - 0.5));
      const x = (Math.floor(fx) + cols) % cols;
      const y = Math.floor(fy);
      const p = py * size + px;
      cellOf[p] = y * cols + x;
      x1Of[p] = (x + 1) % cols;
      y1Of[p] = Math.min(rows - 1, y + 1);
      wxOf[p] = fx - Math.floor(fx);
      wyOf[p] = fy - y;
      fade[py * size + px] = smooth(0, 0.6, rr - r0) * smooth(0, 0.6, r1 - rr);
    }
  image.setAttribute("x", String(o.cx - R));
  image.setAttribute("y", String(o.cy - R));
  image.setAttribute("width", String(2 * R));
  image.setAttribute("height", String(2 * R));
  image.setAttribute("preserveAspectRatio", "none");

  const render = () => {
    const d = img.data;
    for (let p = 0, q = 0; p < cellOf.length; p++, q += 4) {
      const c = cellOf[p];
      let cut = 0;
      if (c >= 0) {
        // V between the four cells around the pixel, and its slope
        const y0 = (c / cols) | 0;
        const x0 = c - y0 * cols;
        const r0i = y0 * cols;
        const r1i = y1Of[p] * cols;
        const a00 = v[r0i + x0], a10 = v[r0i + x1Of[p]], a01 = v[r1i + x0], a11 = v[r1i + x1Of[p]];
        const wx = wxOf[p], wy = wyOf[p];
        const V = (a00 * (1 - wx) + a10 * wx) * (1 - wy) + (a01 * (1 - wx) + a11 * wx) * wy;
        const gx = (a10 - a00) * (1 - wy) + (a11 - a01) * wy;
        const gy = (a01 - a00) * (1 - wx) + (a11 - a10) * wx;
        // the pattern's outline, not its body: its distance (in cells) from the V = 0.2 contour gives thin lines of
        // one width, in pairs, like a board's traces
        const dist = Math.abs(V - 0.2) / (Math.hypot(gx, gy) + 1e-4);
        cut = (1 - smooth(0.3, 0.6, dist)) * fade[p];
      }
      const lum = 255 * (1 - cut);
      d[q] = d[q + 1] = d[q + 2] = lum;
      d[q + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    image.setAttribute("href", canvas.toDataURL("image/png"));
  };

  // seed a few points and let them grow a little before the first frame: the ring is drawn as you watch
  setRates(0);
  for (let i = 0; i < 28; i++) drop(Math.floor((i / 28) * cols + Math.random() * 10), Math.floor(Math.random() * rows), 2);
  for (let i = 0; i < 700; i++) step();

  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    for (let i = 0; i < 2500; i++) step();
    render();
    return () => {};
  }

  let raf = 0;
  let last = 0;
  let lastWipe = performance.now();
  let lastDrop = performance.now();
  let frame = 0;
  let visible = true;
  const io = typeof IntersectionObserver !== "undefined" && image.ownerSVGElement
    ? new IntersectionObserver((es) => (visible = es.some((e) => e.isIntersecting)))
    : null;
  if (io && image.ownerSVGElement) io.observe(image.ownerSVGElement);

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (now - last < 1000 / FPS || document.hidden || !visible) return;
    last = now;
    frame++;
    if (frame % 15 === 0) setRates(now / 1000);
    if (now - lastDrop > DROP_EVERY_MS) {
      lastDrop = now;
      drop(Math.floor(Math.random() * cols), Math.floor(Math.random() * rows), 1 + Math.floor(Math.random() * 2));
    }
    if (now - lastWipe > WIPE_EVERY_MS) {
      lastWipe = now;
      wipe(Math.floor(Math.random() * cols), Math.floor(cols * (0.08 + Math.random() * 0.12)));
    }
    for (let s = 0; s < STEPS; s++) step();
    render();
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    io?.disconnect();
  };
}
