/**
 * The machine iris (design.ts iris "machine"), for HullEye: the iris as an instrument.
 *  - rings: five concentric rings of segments turning against each other at their own speeds; a moiré (two waves
 *    round each ring) opens and closes their segments, so lit arcs gather, chase and break up
 *  - aperture: the pupil is a seven-blade camera diaphragm that breathes, now and then snaps wide or tight, and
 *    turns as it does. Each blade is a plate: a trapezoid from its side of the opening out to the rim. The seams between
 *    plates are open slits, and each plate has holes through it, so the rings show behind both
 *  - glitches: every few seconds the rings jump to new angles for a moment
 * Drawn in currentColor on the iris's dark ground, straight to the DOM each frame (not through React). Centred at 0.
 */
import * as React from "react";

const RINGS = 5;
const BLADES = 7;
/** how far each blade's rim corner sits round from its corner on the opening (radians): the blades lean, as a diaphragm's do */
const LEAN = 0.42;
/** holes through each plate, and how many run along it; a hole's radius is HOLE of the plate's width there */
const HOLES = 2;
const HOLE = 0.16;
const HOLE_SIDES = 12;
/** the slits between the plates, and the dark edge of each hole and of the opening: this wide, in units of scale */
const SEAM = 0.6;
const FPS = 30;
const TAU = Math.PI * 2;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function arc(r0: number, r1: number, a0: number, a1: number) {
  const p = (r: number, a: number) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(r1, a0)}A${r1.toFixed(2)} ${r1.toFixed(2)} 0 ${large} 1 ${p(r1, a1)}L${p(r0, a1)}A${r0.toFixed(2)} ${r0.toFixed(2)} 0 ${large} 0 ${p(r0, a0)}Z`;
}

type Pt = [number, number];

/** a closed outline through points, as an svg path (in the iris's own units) */
const outline = (pts: Pt[]) => `M${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}Z`;

/** where the line through p along d meets the line through q along e */
const meet = (p: Pt, d: Pt, q: Pt, e: Pt): Pt => {
  const t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / (d[0] * e[1] - d[1] * e[0]);
  return [p[0] + d[0] * t, p[1] + d[1] * t];
};

/**
 * A plate's corners, from the opening (p0 to p1) out to the rim (q0 to q1), with each side seam moved in by h, so the
 * slit between two neighbours is 2h wide. In order: inner-left, inner-right, outer-right, outer-left.
 */
function plateCorners(p0: Pt, p1: Pt, q0: Pt, q1: Pt, h: number): [Pt, Pt, Pt, Pt] {
  // a side from a to b, moved in by h toward the point `toward` (the plate's other side); also its direction
  const moved = (a: Pt, b: Pt, toward: Pt): [Pt, Pt] => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let nrm: Pt = [-d[1], d[0]];
    if ((toward[0] - a[0]) * nrm[0] + (toward[1] - a[1]) * nrm[1] < 0) nrm = [-nrm[0], -nrm[1]];
    return [[a[0] + nrm[0] * h, a[1] + nrm[1] * h], d];
  };
  const [lp, ld] = moved(p0, q0, p1);
  const [rp, rd] = moved(p1, q1, p0);
  const eo: Pt = [p1[0] - p0[0], p1[1] - p0[1]];
  const er: Pt = [q1[0] - q0[0], q1[1] - q0[1]];
  return [meet(lp, ld, p0, eo), meet(rp, rd, p0, eo), meet(rp, rd, q0, er), meet(lp, ld, q0, er)];
}

export function MachineIris({ irisR, pupilR, scale, sclera, live }: { irisR: number; pupilR: number; scale: number; sclera: string; live: boolean }) {
  const ringsRef = React.useRef<SVGPathElement | null>(null);
  const platesRef = React.useRef<(SVGPathElement | null)[]>([]);
  const holesRef = React.useRef<(SVGPathElement | null)[]>([]);
  const openingRef = React.useRef<SVGPathElement | null>(null);

  React.useEffect(() => {
    const inner = pupilR * 1.25;
    const outer = irisR * 0.94;
    const gap = 0.45 * scale;
    const band = (outer - inner) / RINGS;
    const segs = Array.from({ length: RINGS }, (_, i) => 10 + i * 5);
    const speeds = Array.from({ length: RINGS }, (_, i) => (i % 2 ? -1 : 1) * (0.25 + 0.22 * i + Math.random() * 0.2));
    const jumps = new Float64Array(RINGS);
    let glitchUntil = 0;
    let nextGlitch = 2 + Math.random() * 3;
    let snap = 0;
    let snapTo = 0;
    let nextSnap = 1.5 + Math.random() * 2;

    const draw = (t: number) => {
      if (t > nextGlitch) {
        for (let i = 0; i < RINGS; i++) jumps[i] = (Math.random() - 0.5) * 1.4;
        glitchUntil = t + 0.12 + Math.random() * 0.25;
        nextGlitch = t + 2 + Math.random() * 4;
      }
      const glitching = t < glitchUntil;
      let d = "";
      for (let i = 0; i < RINGS; i++) {
        const r0 = inner + i * band + gap / 2;
        const r1 = r0 + band - gap;
        const n = segs[i];
        const rot = t * speeds[i] + (glitching ? jumps[i] : 0);
        const span = TAU / n;
        for (let k = 0; k < n; k++) {
          const a = k * span + rot;
          // the moiré round this ring: two waves of nearly the same count, beating
          const m = Math.sin(3 * a + t * 1.1 + i * 1.7) * Math.sin(4 * a - t * 0.8 - i) + 0.35 * Math.sin(t * 0.5 + i * 2.3);
          const f = smooth(-0.15, 0.55, m);
          if (f < 0.05) continue;
          const len = span * (0.18 + 0.72 * f);
          d += arc(r0, r1, a, a + len);
        }
      }
      ringsRef.current?.setAttribute("d", d);

      // the aperture: breathing, with snaps
      if (t > nextSnap) {
        snapTo = Math.random() < 0.5 ? -0.55 : 0.6;
        snap = 1;
        nextSnap = t + 1.5 + Math.random() * 3;
      }
      snap *= 0.9;
      const dil = 0.55 + 0.25 * Math.sin(t * 0.9) + snapTo * snap;
      const ar = pupilR * Math.max(0.35, Math.min(1.35, dil + 0.4));
      const turn = t * 0.4 + dil * 1.2;
      // the blades: each is a plate from its side of the opening (radius ar) out to the rim (irisR), leaning round
      const opening: Pt[] = [];
      const rimPts: Pt[] = [];
      for (let b = 0; b < BLADES; b++) {
        const a = turn + (b * TAU) / BLADES;
        opening.push([Math.cos(a) * ar, Math.sin(a) * ar]);
        rimPts.push([Math.cos(a + LEAN) * irisR, Math.sin(a + LEAN) * irisR]);
      }
      const half = (SEAM * scale) / 2;
      for (let b = 0; b < BLADES; b++) {
        const n = (b + 1) % BLADES;
        const [A, B, C, D] = plateCorners(opening[b], opening[n], rimPts[b], rimPts[n], half);
        // a point on the plate: u across it (A to B, and D to C), v from the opening (0) to the rim (1)
        const at = (u: number, v: number): Pt => {
          const x0 = A[0] + (B[0] - A[0]) * u;
          const y0 = A[1] + (B[1] - A[1]) * u;
          const x1 = D[0] + (C[0] - D[0]) * u;
          const y1 = D[1] + (C[1] - D[1]) * u;
          return [x0 + (x1 - x0) * v, y0 + (y1 - y0) * v];
        };
        // the plate: its outline, with the holes cut through (even-odd fill); their dark edges are a path of their own
        let plateD = outline([A, B, C, D]);
        let holeD = "";
        for (let h = 1; h <= HOLES; h++) {
          const v = h / (HOLES + 1);
          const [cx, cy] = at(0.5, v);
          const [x0, y0] = at(0, v);
          const [x1, y1] = at(1, v);
          const r = Math.hypot(x1 - x0, y1 - y0) * HOLE;
          const ring: Pt[] = [];
          for (let k = 0; k < HOLE_SIDES; k++) {
            const a = (k / HOLE_SIDES) * TAU;
            ring.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
          }
          plateD += outline(ring);
          holeD += outline(ring);
        }
        platesRef.current[b]?.setAttribute("d", plateD);
        holesRef.current[b]?.setAttribute("d", holeD);
      }
      openingRef.current?.setAttribute("d", outline(opening));
    };

    draw(0);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !live) return;
    const t0 = performance.now();
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / FPS || document.hidden) return;
      last = now;
      draw((now - t0) / 1000);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [irisR, pupilR, scale, live]);

  return (
    <g>
      <path ref={ringsRef} fill="currentColor" opacity={0.95} />
      {Array.from({ length: BLADES }, (_, b) => (
        <g key={b}>
          <path ref={(el) => { platesRef.current[b] = el; }} fill="currentColor" fillRule="evenodd" />
          <path ref={(el) => { holesRef.current[b] = el; }} fill="none" stroke={sclera} strokeWidth={SEAM * scale} strokeLinejoin="round" />
        </g>
      ))}
      <path ref={openingRef} fill="none" stroke={sclera} strokeWidth={SEAM * scale} strokeLinejoin="round" />
    </g>
  );
}
