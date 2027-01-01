/**
 * The mesh head (design.ts head "mesh"): every cut comes from one mesh wrapped round the ring, driven by a moiré.
 * The mesh is a grid over the band (columns round the ring, rows across it), each cell split into two triangles. Two
 * gratings with nearly the same count run round the ring in opposite directions; their product is the moiré, which
 * beats into slow lobes. The moiré pushes the mesh's points about (round and across the band), and each triangle is
 * cut to a size set by the moiré where it sits: where the beats peak, triangles open together into heads, jaws and
 * teeth that travel, merge and split; between them the mesh closes and the ring is whole. Eyes ride the strongest
 * lobes. Now and then, like a blink, the mesh closes and the wyrm surfaces from it (the wyrm head's slit, jaw, socket
 * and eye), runs one quick lap of the ring like a refresh, leaving a short cut behind it, and sinks back into the mesh.
 * Drawn straight to the DOM each frame (one path), not through React.
 *
 * On load (`intro`, the hero), the first lap is the load-in: the ring is hidden, and the wyrm's head runs its lap with
 * the ring coming in behind it, so the head forms the circle (the reveal arc, in the mask). The mesh and the eyes wait
 * until the head has gone round.
 *
 * Coordinates are the ring's frame in HullAnimation (centre (105, 125.12), band radius 61.7 to 77.15).
 */
import * as React from "react";

const CX = 105;
const CY = 125.12;
const IN = 61.7;
const OUT = 77.15;
/** the band's middle radius, and the length of that circle: the load-in's reveal arc runs round it */
const RR = (IN + OUT) / 2;
const RC = 2 * Math.PI * RR;
const COLS = 150;
const ROWS = 6;
const EYES = 4;
const TAU = Math.PI * 2;
const FPS = 30;
/** the wyrm's refresh: how long it lasts (s) and how often (s between) */
const LAP = { surface: 0.35, run: 0.95, sink: 0.35, every: [9, 22] as const };
const LAP_LEN = LAP.surface + LAP.run + LAP.sink;
/** the load-in is the first lap up to where the head has gone round (the sink after it is the mesh's own) */
const LOAD_END = LAP.surface + LAP.run;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** the moiré at angle a, across-band s (0..1), time t: about -1..1 */
function moire(a: number, s: number, t: number) {
  const g1 = Math.sin(23 * a + TAU * 1.3 * s - 0.9 * t);
  const g2 = Math.sin(26 * a - TAU * 0.9 * s + 0.6 * t);
  // the lobes: where the beats gather (a slow wave of the beat's own)
  const lobe = 0.5 + 0.5 * Math.sin(EYES * a - 0.35 * t + 1.2 * Math.sin(0.17 * t));
  return { m: g1 * g2, g1, g2, lobe };
}

export type MeshRefs = {
  cut: React.MutableRefObject<SVGPathElement | null>;
  eyeCuts: React.MutableRefObject<(SVGCircleElement | null)[]>;
  eyes: React.MutableRefObject<(SVGGElement | null)[]>;
  /** the wyrm that surfaces for its lap: its cut, its trail and its eye */
  wyrmCut: React.MutableRefObject<SVGGElement | null>;
  wyrmTrail: React.MutableRefObject<SVGPathElement | null>;
  wyrmEye: React.MutableRefObject<SVGGElement | null>;
  /** the load-in: the cover that hides the ring while the first lap runs, and the reveal arc the head draws */
  cover: React.MutableRefObject<SVGRectElement | null>;
  reveal: React.MutableRefObject<SVGCircleElement | null>;
  /** whether the load-in is on (decided at render: asked for, and not reduced motion) */
  intro: boolean;
};

export function useRingMesh(on: boolean, intro = false): MeshRefs {
  const cut = React.useRef<SVGPathElement | null>(null);
  const eyeCuts = React.useRef<(SVGCircleElement | null)[]>([]);
  const eyes = React.useRef<(SVGGElement | null)[]>([]);
  const wyrmCut = React.useRef<SVGGElement | null>(null);
  const wyrmTrail = React.useRef<SVGPathElement | null>(null);
  const wyrmEye = React.useRef<SVGGElement | null>(null);
  const cover = React.useRef<SVGRectElement | null>(null);
  const reveal = React.useRef<SVGCircleElement | null>(null);
  const loadIn = on && intro && !(typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  React.useEffect(() => {
    if (!on) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const load = intro && !reduced;
    const px = new Float32Array((COLS + 1) * (ROWS + 1));
    const py = new Float32Array((COLS + 1) * (ROWS + 1));
    // the next lap: when it starts and where on the ring the wyrm surfaces
    const between = () => LAP.every[0] + Math.random() * (LAP.every[1] - LAP.every[0]);
    // the load-in's lap starts at once; with no load-in the first lap comes 3–7 s in
    let lapAt = load ? 0 : 3 + Math.random() * 4;
    let lapFrom = Math.random() * 360;
    const lap = (t: number) => {
      if (t > lapAt + LAP_LEN) {
        lapAt = t + between();
        lapFrom = Math.random() * 360;
      }
      const u = t - lapAt;
      if (u < 0) return { q: 0, up: 0, deg: lapFrom, run: 0, sweep: 0 };
      // q: how much the mesh closes; up: how far the wyrm has surfaced; run: 0..1 round the lap (eased like a spinner)
      const up = smooth(0, LAP.surface, u) * (1 - smooth(LAP.surface + LAP.run, LAP_LEN, u));
      const r = Math.max(0, Math.min(1, (u - LAP.surface) / LAP.run));
      const run = r < 0.5 ? 4 * r * r * r : 1 - (-2 * r + 2) ** 3 / 2;
      // sweep: how far round the head has gone, in degrees (the load-in's reveal runs with it)
      return { q: up, up, deg: lapFrom + 360 * run, run: r, sweep: 360 * run };
    };
    const draw = (t: number) => {
      const L = lap(t);
      // the load-in: the ring is hidden (the cover) except the arc the head has gone round (the reveal)
      const loading = load && t < LOAD_END;
      cover.current?.setAttribute("display", loading ? "inline" : "none");
      const rv = reveal.current;
      if (rv) {
        if (loading && L.sweep > 0.05) {
          // the arc starts at the head's rest (the slit at 90°, turned by where the lap started) and runs with the head
          rv.setAttribute("transform", `rotate(${(90 + lapFrom).toFixed(2)} ${CX} ${CY})`);
          rv.setAttribute("stroke-dasharray", `${((RC * L.sweep) / 360).toFixed(2)} ${RC.toFixed(2)}`);
          rv.removeAttribute("display");
        } else rv.setAttribute("display", "none");
      }
      if (loading) cut.current?.setAttribute("d", "");
      else {
        // the mesh's points, pushed by the moiré
        for (let c = 0; c <= COLS; c++)
          for (let r = 0; r <= ROWS; r++) {
            const s = r / ROWS;
            const a0 = (c / COLS) * TAU;
            const { g1, g2, lobe } = moire(a0, s, t);
            const a = a0 + (0.012 + 0.03 * lobe) * g1;
            // the band's edges stay put (ish); its inside writhes
            const edge = Math.sin(Math.PI * s);
            const rr = IN + s * (OUT - IN) + (OUT - IN) * (0.04 + 0.2 * edge * lobe) * g2;
            const i = c * (ROWS + 1) + r;
            px[i] = CX + Math.cos(a) * rr;
            py[i] = CY + Math.sin(a) * rr;
          }
        // each triangle opens to the size the moiré sets where it sits
        let d = "";
        for (let c = 0; c < COLS; c++)
          for (let r = 0; r < ROWS; r++) {
            const i00 = c * (ROWS + 1) + r;
            const i01 = i00 + 1;
            const i10 = i00 + ROWS + 1;
            const i11 = i10 + 1;
            for (const tri of [
              [i00, i10, i11],
              [i00, i11, i01],
            ]) {
              const a = ((c + 0.5) / COLS) * TAU;
              const s = (r + (tri[2] === i11 ? 0.35 : 0.65)) / ROWS;
              const { m, lobe } = moire(a, s, t);
              const v = m * (0.35 + 0.65 * lobe) + 0.25 * (lobe - 0.5);
              const k = smooth(0.18, 0.55, v);
              if (k <= 0.02) continue;
              const mx = (px[tri[0]] + px[tri[1]] + px[tri[2]]) / 3;
              const my = (py[tri[0]] + py[tri[1]] + py[tri[2]]) / 3;
              // while the wyrm is up the mesh closes round it
              const f = Math.min(1.08, k * 1.1) * (1 - 0.92 * L.q);
              if (f <= 0.02) continue;
              d += "M";
              for (let j = 0; j < 3; j++) {
                const q = tri[j];
                d += `${(mx + (px[q] - mx) * f).toFixed(2)} ${(my + (py[q] - my) * f).toFixed(2)}${j < 2 ? "L" : "Z"}`;
              }
            }
          }
        cut.current?.setAttribute("d", d);
      }
      // the wyrm: surfaces (grows across the band, with a flicker), laps, sinks
      const flick = L.up > 0 && L.up < 0.98 ? 0.75 + Math.random() * 0.5 : 1;
      const sy = Math.min(1.2, L.up * flick);
      const MID = CY + (IN + OUT) / 2;
      const pose = `rotate(${L.deg.toFixed(2)} ${CX} ${CY}) translate(${CX} ${MID}) scale(1 ${sy.toFixed(3)}) translate(${-CX} ${-MID})`;
      const on = L.up > 0.01 ? "inline" : "none";
      for (const g of [wyrmCut.current, wyrmEye.current]) {
        g?.setAttribute("transform", pose);
        g?.setAttribute("display", on);
      }
      // its trail: a thin cut along the band behind the head, longest mid-lap, gone by the end (none in the load-in)
      const tr = wyrmTrail.current;
      if (tr) {
        const len = loading ? 0 : 1.6 * Math.sin(Math.PI * L.run) * L.up;
        if (len > 0.02) {
          // the head's slit sits at the bottom of the ring (90°) turned by deg; the trail runs back from there
          const a1 = Math.PI / 2 + (L.deg * Math.PI) / 180;
          const a0 = a1 - len;
          const rr = (IN + OUT) / 2;
          const p = (a: number) => `${(CX + Math.cos(a) * rr).toFixed(2)} ${(CY + Math.sin(a) * rr).toFixed(2)}`;
          tr.setAttribute("d", `M${p(a0)}A${rr} ${rr} 0 ${len > Math.PI ? 1 : 0} 1 ${p(a1)}`);
          tr.setAttribute("stroke-width", (0.6 + 2.4 * Math.sin(Math.PI * L.run)).toFixed(2));
          tr.removeAttribute("display");
        } else tr.setAttribute("display", "none");
      }
      // eyes on the lobes' crests (none in the load-in)
      for (let e = 0; e < EYES; e++) {
        // where sin(EYES a - 0.35 t + ...) = 1
        const a = (Math.PI / 2 + 0.35 * t - 1.2 * Math.sin(0.17 * t) + e * TAU) / EYES;
        const { m } = moire(a, 0.5, t);
        const open = loading ? 0 : smooth(-0.2, 0.6, m + 0.3 * Math.sin(t * 0.8 + e * 2.1));
        const blink = Math.sin(t * 1.3 + e * 4.7) > 0.97 ? 0.12 : 1;
        const rr = (IN + OUT) / 2;
        const x = CX + Math.cos(a) * rr;
        const y = CY + Math.sin(a) * rr;
        const r = 2 + 4.2 * open;
        const ec = eyeCuts.current[e];
        ec?.setAttribute("cx", x.toFixed(2));
        ec?.setAttribute("cy", y.toFixed(2));
        ec?.setAttribute("r", (open > 0.05 ? r : 0).toFixed(2));
        const eg = eyes.current[e];
        const deg = (a * 180) / Math.PI;
        eg?.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${deg.toFixed(1)}) scale(${(r / 6).toFixed(3)} ${((r / 6) * blink).toFixed(3)})`);
        eg?.setAttribute("opacity", open > 0.05 ? "1" : "0");
        const pupil = eg?.lastElementChild;
        pupil?.setAttribute("cx", (Math.sin(t * 0.7 + e) * 1.4).toFixed(2));
        pupil?.setAttribute("cy", (Math.cos(t * 0.53 + e * 1.3) * 0.9).toFixed(2));
      }
    };
    const t0 = performance.now();
    draw(0);
    if (reduced) return;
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
  }, [on, intro]);
  return { cut, eyeCuts, eyes, wyrmCut, wyrmTrail, wyrmEye, cover, reveal, intro: loadIn };
}

/** in the mask: the load-in's cover and reveal, then the mesh's open triangles and the eyes' sockets */
export function MeshCutout({ s }: { s: MeshRefs }) {
  return (
    <>
      <rect ref={s.cover} x={-10} y={-10} width={230} height={240} fill="black" display={s.intro ? "inline" : "none"} />
      <circle ref={s.reveal} cx={CX} cy={CY} r={RR} fill="none" stroke="white" strokeWidth={OUT - IN + 1} strokeLinecap="butt" display="none" />
      <path ref={s.cut} fill="black" />
      {Array.from({ length: EYES }, (_, e) => (
        <circle key={e} ref={(el) => { s.eyeCuts.current[e] = el; }} r={0} fill="black" />
      ))}
      {/* the wyrm head's own cuts (as in ringHeads.tsx), for its lap */}
      <g ref={s.wyrmCut} display="none" fill="black">
        <rect x="102" y="185" width="4" height="20" />
        <path d="M115 198 L120 198 L124 196 L120 194 Z" />
        <path d="M102 190 L116 190 L116 194 L110 198 Q106.4 195.9 106 194.6 L102 191.6 Q104.8 190.4 107 190 Z" />
        <circle cx="128" cy="183" r="10" />
      </g>
      <path ref={s.wyrmTrail} display="none" fill="none" stroke="black" strokeLinecap="round" />
    </>
  );
}

/** over the ring: the eyes (an iris ring and a pupil that looks about), sized by the moiré */
export function MeshHead({ s }: { s: MeshRefs }) {
  return (
    <>
      {Array.from({ length: EYES }, (_, e) => (
        <g key={e} ref={(el) => { s.eyes.current[e] = el; }} opacity={0}>
          <circle r={3.4} fill="none" stroke="currentColor" strokeWidth={1.9} />
          <circle r={1.2} fill="currentColor" stroke="none" />
        </g>
      ))}
      <g ref={s.wyrmEye} display="none">
        <g transform="translate(120,195) scale(0.5)">
          <circle cx="16" cy="-22" r="10" fill="none" strokeWidth="8" stroke="currentColor" />
        </g>
      </g>
    </>
  );
}
