/**
 * The machine iris (design.ts iris "machine"), for HullEye: the iris as an instrument.
 *  - rings: five concentric rings of segments turning against each other at their own speeds; a moiré (two waves
 *    round each ring) opens and closes their segments, so lit arcs gather, chase and break up
 *  - aperture: the pupil is a seven-blade camera diaphragm that breathes, now and then snaps wide or tight, and
 *    turns as it does; the blades' edges run out across the rings
 *  - sweep: a line circling the iris like a radar's, with a short fading tail
 *  - glitches: every few seconds the rings jump to new angles for a moment
 * Drawn in currentColor on the iris's dark ground, straight to the DOM each frame (not through React). Centred at 0.
 */
import * as React from "react";

const RINGS = 5;
const BLADES = 7;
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

export function MachineIris({ irisR, pupilR, scale, sclera, live }: { irisR: number; pupilR: number; scale: number; sclera: string; live: boolean }) {
  const ringsRef = React.useRef<SVGPathElement | null>(null);
  const bladesRef = React.useRef<SVGPolygonElement | null>(null);
  const edgesRef = React.useRef<SVGPathElement | null>(null);
  const sweepRef = React.useRef<SVGGElement | null>(null);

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
      const pts: string[] = [];
      let edges = "";
      for (let b = 0; b < BLADES; b++) {
        const a = turn + (b * TAU) / BLADES;
        const x = Math.cos(a) * ar;
        const y = Math.sin(a) * ar;
        pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
        // each blade's edge runs on, tangent to the opening, out across the rings
        const ta = a + Math.PI / 2 + 0.5;
        edges += `M${x.toFixed(2)} ${y.toFixed(2)}L${(x + Math.cos(ta) * irisR).toFixed(2)} ${(y + Math.sin(ta) * irisR).toFixed(2)}`;
      }
      bladesRef.current?.setAttribute("points", pts.join(" "));
      edgesRef.current?.setAttribute("d", edges);
      sweepRef.current?.setAttribute("transform", `rotate(${((t * 70) % 360).toFixed(1)})`);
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

  const tail = Array.from({ length: 6 }, (_, i) => i);
  return (
    <g>
      <path ref={ringsRef} fill="currentColor" opacity={0.95} />
      <path ref={edgesRef} stroke={sclera} strokeWidth={0.5 * scale} opacity={0.7} fill="none" />
      <g ref={sweepRef}>
        {tail.map((i) => (
          <line
            key={i}
            x1={0}
            y1={0}
            x2={irisR}
            y2={0}
            transform={`rotate(${-i * 4})`}
            stroke="currentColor"
            strokeWidth={0.6 * scale}
            opacity={0.55 * (1 - i / tail.length)}
          />
        ))}
      </g>
      <polygon ref={bladesRef} fill="#000" stroke="currentColor" strokeWidth={0.5 * scale} />
      <circle cx={-pupilR * 0.3} cy={-pupilR * 0.3} r={Math.max(0.5, pupilR * 0.14)} fill={sclera} opacity={0.6} />
    </g>
  );
}
