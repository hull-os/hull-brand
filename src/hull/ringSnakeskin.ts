/**
 * The Hull ring's snakeskin texture (design.ts: texture "snakeskin"): a moiré cut into the ring that reads as scales. Two families of thin spiral lines run around the band in opposite directions, a few lines
 * apart in count, so where they cross they beat into a slow lattice of diamonds that slides around the ring; where
 * the beat peaks the lines thicken and the diamonds fill in, so solid marks form, travel and melt away. A knot runs
 * round the ring too: there the band's own strands appear, bunch and writhe, as if something were moving inside it.
 *
 * Like ringTexture.ts it draws into a small canvas handed to an SVG <image> in the ring's mask (white keeps the ring,
 * black cuts it), and it is computed fresh each frame from time alone (no simulation).
 */
import type { RingTextureOptions } from "./ringTexture";

const FPS = 20;
/** lines of each spiral family around the ring (their difference is how many beats the moiré has) */
const B_LINES = 66;
const C_LINES = 61;
/** strands across the band, seen at the knot */
const STRANDS = 6;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function startRingSnakeskin(image: SVGImageElement, o: RingTextureOptions): () => void {
  const margin = 1.3;
  const r0 = o.inner + margin;
  const r1 = o.outer - margin;
  const R = o.outer + 0.5;
  const size = Math.min(440, Math.round(2 * R * Math.max(2.5, o.pxPerUnit)));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const img = ctx.createImageData(size, size);

  // per pixel in the band: its angle, how far across the band (0 inner, 1 outer), and the fade at the band's edges
  const idx: number[] = [];
  const angle: number[] = [];
  const across: number[] = [];
  const fade: number[] = [];
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const ux = ((px + 0.5) / size) * 2 * R - R;
      const uy = ((py + 0.5) / size) * 2 * R - R;
      const rr = Math.hypot(ux, uy);
      if (rr < r0 || rr > r1) continue;
      idx.push(py * size + px);
      angle.push(Math.atan2(uy, ux));
      across.push((rr - r0) / (r1 - r0));
      fade.push(smooth(0, 0.6, rr - r0) * smooth(0, 0.6, r1 - rr));
    }
  const n = idx.length;
  const A = Float32Array.from(angle);
  const S = Float32Array.from(across);
  const F = Float32Array.from(fade);
  const P = Int32Array.from(idx);
  // everything outside the band keeps the ring (white)
  img.data.fill(255);

  image.setAttribute("x", String(o.cx - R));
  image.setAttribute("y", String(o.cy - R));
  image.setAttribute("width", String(2 * R));
  image.setAttribute("height", String(2 * R));
  image.setAttribute("preserveAspectRatio", "none");

  const TAU = Math.PI * 2;
  const render = (t: number) => {
    const d = img.data;
    const knotAt = t * 0.42;
    for (let i = 0; i < n; i++) {
      const a = A[i];
      const s = S[i];
      // the knot: a bump that runs round the ring
      let da = (a - knotAt) % TAU;
      if (da > Math.PI) da -= TAU;
      if (da < -Math.PI) da += TAU;
      const knot = Math.exp(-(da * da) / 0.16);
      // the band breathes: both families bend with a slow wave, harder at the knot
      const warp = (0.8 * Math.sin(3 * a - 0.6 * t) + 0.45 * Math.sin(7 * a + 0.37 * t)) * (1 + 2.5 * knot);
      const b = B_LINES * a + TAU * 2.2 * s - 1.1 * t + warp;
      const c = C_LINES * a - TAU * 2.6 * s + 0.8 * t - warp;
      // the beat between the two families (their difference): where it peaks the lines thicken into solid marks
      const beat = 0.5 + 0.5 * Math.cos(b - c);
      const width = 0.12 + 0.75 * smooth(0.55, 1, beat) * (0.6 + 0.4 * Math.sin(2 * a + 0.23 * t));
      const lineB = 1 - smooth(width, width + 0.18, Math.abs(Math.sin(b / 2)));
      const lineC = 1 - smooth(width, width + 0.18, Math.abs(Math.sin(c / 2)));
      // at the knot the band's strands show and writhe
      const strand = Math.abs(Math.sin(Math.PI * (STRANDS * s + 0.6 * Math.sin(5 * da - 2.1 * t) * knot)));
      const lineA = (1 - smooth(0.1, 0.3, strand)) * knot;
      const cut = Math.max(lineB, lineC, lineA) * F[i];
      const q = P[i] * 4;
      d[q] = d[q + 1] = d[q + 2] = 255 * (1 - cut);
    }
    ctx.putImageData(img, 0, 0);
    image.setAttribute("href", canvas.toDataURL("image/png"));
  };

  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const t0 = performance.now();
  render(0);
  if (reduced) return () => {};

  let raf = 0;
  let last = 0;
  let visible = true;
  const io =
    typeof IntersectionObserver !== "undefined" && image.ownerSVGElement
      ? new IntersectionObserver((es) => (visible = es.some((e) => e.isIntersecting)))
      : null;
  if (io && image.ownerSVGElement) io.observe(image.ownerSVGElement);
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (now - last < 1000 / FPS || document.hidden || !visible) return;
    last = now;
    render((now - t0) / 1000);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    io?.disconnect();
  };
}
