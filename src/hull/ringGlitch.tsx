/**
 * The logo's glitch (design.ts: deform "glitch"): the ring and the trine deformed like a corrupted signal. Now and then
 * a burst: for a fraction of a second, every few frames, thin slices of a shape jump sideways (the slice is cut from
 * where it was and drawn moved, sometimes with a faint ghost) and small blocks drop out of it; then it is whole again.
 * Each frame hits the ring, the trine or both; sometimes one tear runs through both at once. Coordinates are the ring
 * and trine paths' own (the ring's centre (105, 207.12), band radius 61.7 to 77.15; the trine's corners below).
 */
import * as React from "react";

export type GlitchSlice = { y: number; h: number; dx: number; ghost: number };
export type GlitchBlock = { x: number; y: number; w: number; h: number };
export type GlitchPart = { slices: GlitchSlice[]; blocks: GlitchBlock[] };
export type GlitchFrame = { ring: GlitchPart; trine: GlitchPart };

const NONE: GlitchPart = { slices: [], blocks: [] };
const EMPTY: GlitchFrame = { ring: NONE, trine: NONE };
/** the trine's corners and how far its bars reach (top to bottom) */
const TRI: [number, number][] = [
  [105.03, 96.11],
  [9.03, 262.42],
  [201, 262.42],
];
const TRI_Y = [93, 265] as const;
const C = { x: 105, y: 207.12, inner: 61.7, outer: 77.15 };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

const slices = (top: number, bottom: number, n: number): GlitchSlice[] =>
  Array.from({ length: n }, () => {
    const h = Math.random() < 0.7 ? rnd(0.6, 2.4) : rnd(3, 9);
    return {
      y: rnd(top, bottom - h),
      h,
      dx: (Math.random() < 0.5 ? -1 : 1) * rnd(1.5, h > 3 ? 6 : 11),
      ghost: Math.random() < 0.35 ? rnd(-4, 4) : 0,
    };
  });

/** dead blocks, clustered round one place and snapped to a grid like dead pixels */
const grid = (x: number, y: number): GlitchBlock => {
  const g = 1.6;
  return { x: Math.round(x / g) * g, y: Math.round(y / g) * g, w: g * Math.ceil(rnd(1, 4)), h: g * Math.ceil(rnd(1, 2)) };
};

function ringPart(): GlitchPart {
  const blocks: GlitchBlock[] = [];
  const m = Math.floor(rnd(0, 7));
  const at = rnd(0, Math.PI * 2);
  for (let i = 0; i < m; i++) {
    // blocks cluster round one place on the band, in a grid like dead pixels
    const a = at + rnd(-0.35, 0.35);
    const r = rnd(C.inner + 1, C.outer - 1);
    blocks.push(grid(C.x + Math.cos(a) * r, C.y + Math.sin(a) * r));
  }
  return { slices: slices(C.y - C.outer, C.y + C.outer, Math.floor(rnd(1, 5))), blocks };
}

function trinePart(): GlitchPart {
  const blocks: GlitchBlock[] = [];
  // round one place on one of the bars
  const e = Math.floor(rnd(0, 3));
  const [a, b] = [TRI[e], TRI[(e + 1) % 3]];
  const at = rnd(0.08, 0.92);
  for (let i = 0, m = Math.floor(rnd(0, 7)); i < m; i++) {
    const t = Math.min(1, Math.max(0, at + rnd(-0.06, 0.06)));
    blocks.push(grid(a[0] + (b[0] - a[0]) * t + rnd(-3, 3), a[1] + (b[1] - a[1]) * t + rnd(-3, 3)));
  }
  return { slices: slices(TRI_Y[0], TRI_Y[1], Math.floor(rnd(1, 4))), blocks };
}

function frame(): GlitchFrame {
  const r = Math.random();
  // one tear through both: the same slices cut and jump in the ring and the trine
  if (r < 0.25) {
    const tear = slices(Math.max(TRI_Y[0], C.y - C.outer), Math.min(TRI_Y[1], C.y + C.outer), Math.floor(rnd(1, 4)));
    return { ring: { slices: tear, blocks: ringPart().blocks }, trine: { slices: tear, blocks: trinePart().blocks } };
  }
  if (r < 0.55) return { ring: ringPart(), trine: NONE };
  if (r < 0.8) return { ring: NONE, trine: trinePart() };
  return { ring: ringPart(), trine: trinePart() };
}

/** The glitch's current frame: empty between bursts. */
export function useRingGlitch(on: boolean): GlitchFrame {
  const [f, setF] = React.useState<GlitchFrame>(EMPTY);
  React.useEffect(() => {
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!on || reduced) return setF(EMPTY);
    let t = 0;
    const burst = () => {
      let left = Math.floor(rnd(3, 12));
      const next = () => {
        if (left-- <= 0) {
          setF(EMPTY);
          t = window.setTimeout(burst, rnd(900, 4200));
          return;
        }
        setF(Math.random() < 0.15 ? EMPTY : frame());
        t = window.setTimeout(next, rnd(40, 110));
      };
      next();
    };
    t = window.setTimeout(burst, rnd(600, 2000));
    return () => window.clearTimeout(t);
  }, [on]);
  return f;
}

/** In a shape's mask: what the glitch cuts (where each slice was, and the dead blocks). */
export function GlitchCuts({ f }: { f: GlitchPart }) {
  return (
    <>
      {f.slices.map((s, i) => (
        <rect key={`s${i}`} x={0} y={s.y} width={210} height={s.h} fill="black" />
      ))}
      {f.blocks.map((b, i) => (
        <rect key={`b${i}`} x={b.x} y={b.y} width={b.w} height={b.h} fill="black" />
      ))}
    </>
  );
}

/** Over a shape: each slice drawn where it jumped to (and its ghost). `d` is the shape's path, `paint` how it is drawn
 * (the trine is stroked as well as filled), `id` unique to this shape. */
export function GlitchSlices({
  f,
  d,
  id,
  paint,
}: {
  f: GlitchPart;
  d: string;
  id: string;
  paint?: React.SVGProps<SVGPathElement>;
}) {
  return (
    <>
      {f.slices.map((s, i) => (
        <React.Fragment key={i}>
          <clipPath id={`${id}-glitch-${i}`} clipPathUnits="userSpaceOnUse">
            <rect x={0} y={s.y} width={210} height={s.h} />
          </clipPath>
          <path d={d} fill="currentColor" {...paint} clipPath={`url(#${id}-glitch-${i})`} transform={`translate(${s.dx.toFixed(2)} 0)`} />
          {s.ghost !== 0 && (
            <path
              d={d}
              fill="currentColor"
              {...paint}
              opacity={0.35}
              clipPath={`url(#${id}-glitch-${i})`}
              transform={`translate(${(s.dx + s.ghost * 2).toFixed(2)} 0)`}
            />
          )}
        </React.Fragment>
      ))}
    </>
  );
}
