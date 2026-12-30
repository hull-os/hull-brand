/**
 * The lens ball (design.ts ball "lens"), for HullEye, as a 3D model turned by the gaze (orthographic, viewer on +z).
 *  - LensBall (behind the iris): the back of the socket is a stack of rings round the back point of the socket (the
 *    axis point behind the iris, where a spire would enter). Every ring has the same width, and each ring's outer edge
 *    meets the next ring's inner edge, so the stack is flush. A shared focus moves the whole stack in and out
 *    together, with no distortion. Each ring is cut into wedges that share their boundary points, so it stays whole.
 *    One middle ring is a focus lens: slanted blades that unfocus (blur into ghost copies) as the centre expands, on
 *    the same beat as the plates in front of the iris.
 *  - LensFront (over the iris): three heptagon plates stacked in front of the eye, each swelling and drifting out from
 *    the centre on its own beat.
 * Drawn straight to the DOM each frame (not through React). Centred at 0, in currentColor.
 */
import * as React from "react";

const FPS = 30;
const TAU = Math.PI * 2;
/** the socket's sphere, in units of the ball's radius: large, so the layers fill the centre */
const SPHERE = 1.7;
/** how far the gaze turns the model, at the edge of the ball (radians) */
const TURN = 0.8;
/** the stacked rings, each this wide (so they sit flush), the wedges each ring is cut into, and the focus lens ring */
const LAYERS = 5;
const BAND = 0.22;
/** how far the focus ring grows with the centre's expansion (its neighbours give way a little) */
const GROW = 0.12;
const WEDGES = 14;
const FOCUS_LAYER = 2;
const FOCUS_BLADES = 12;
/** the fine ridges through each ordinary ring */
const RIDGES = 2;
const SAMPLES = 180;

type V = [number, number, number];
type Pose = { cy: number; sy: number; cp: number; sp: number };

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** a seeded value in [0, 1): the same seed gives the same value every frame */
const seed = (layer: number, k: number) => {
  const s = Math.sin(layer * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** the model's turn, from where the iris looks */
function poseOf(gaze: React.RefObject<{ x: number; y: number }>, ballR: number): Pose {
  const g = gaze.current ?? { x: 0, y: 0 };
  const yaw = clamp((g.x / ballR) * TURN, -TURN, TURN);
  const pitch = clamp((-g.y / ballR) * TURN, -TURN, TURN);
  return { cy: Math.cos(yaw), sy: Math.sin(yaw), cp: Math.cos(pitch), sp: Math.sin(pitch) };
}

/** a point (unit coordinates) turned by the pose: [x, y, depth toward the viewer] */
function turn(p: Pose, [x, y, z]: V): V {
  const x1 = x * p.cy + z * p.sy;
  const z1 = -x * p.sy + z * p.cy;
  const y2 = y * p.cp - z1 * p.sp;
  const z2 = y * p.sp + z1 * p.cp;
  return [x1, y2, z2];
}

/** a closed polygon from unit points, turned and drawn in eye coordinates */
function polyPath(p: Pose, R: number, pts: V[]) {
  return (
    "M" +
    pts
      .map((v) => {
        const [x, y] = turn(p, v);
        return `${(x * R).toFixed(2)} ${(y * R).toFixed(2)}`;
      })
      .join("L") +
    "Z"
  );
}

/** a point on the sphere, at angle rho from the back point (rho 0 is the back point) and longitude th */
const backPoint = (rho: number, th: number): V => [Math.sin(rho) * Math.cos(th), Math.sin(rho) * Math.sin(th), -Math.cos(rho)];

export function LensBall({
  ballR,
  gaze,
  live,
}: {
  /** the ball's radius */
  ballR: number;
  /** where the iris is looking now (set by the eye each frame): the model turns toward it, and the focus follows it */
  gaze: React.RefObject<{ x: number; y: number }>;
  live: boolean;
}) {
  const R = ballR * SPHERE;
  // per layer, three paths: 0 the even wedges (or the focus blades), 1 the odd wedges (or a ghost of the blades),
  // 2 the ridges (or the second ghost)
  const refs = React.useRef<(SVGPathElement | null)[]>([]);

  // each layer's opacity, seeded, and its place in the stack (flush: each one starts where the last one ends)
  const layers = React.useMemo(
    // high contrast: alternate layers strong and quiet
    () => Array.from({ length: LAYERS }, (_, L) => ({ opacity: L % 2 ? 0.5 : 0.95 })),
    [],
  );

  React.useEffect(() => {
    const draw = (t: number) => {
      const p = poseOf(gaze, ballR);
      const g = gaze.current ?? { x: 0, y: 0 };
      // the focus: it hunts on its own, and pulls as the gaze swings away from the centre. The whole stack moves together.
      const focus = clamp(0.5 + 0.3 * Math.sin(t * 0.5) + 0.25 * clamp(Math.hypot(g.x, g.y) / ballR, 0, 1), 0, 1);
      // the centre's expansion: the same beat as the plates in front of the iris
      const expand = 0.5 + 0.5 * Math.sin(t * 0.9);

      layers.forEach((l, L) => {
        // the stack's boundaries are shared: each ring runs from one boundary to the next, so the rings stay flush.
        // the focus ring's two boundaries grow with the centre; the others give way a little
        const boundary = (k: number) =>
          0.1 + BAND * k + 0.035 * focus + GROW * expand * (k === FOCUS_LAYER || k === FOCUS_LAYER + 1 ? 1 : 0.25);
        const inner = () => boundary(L);
        const outer = () => boundary(L + 1);
        const slot = TAU / WEDGES;
        const r0 = 3 * L;

        if (L === FOCUS_LAYER) {
          // the focus lens: slanted blades. As the centre expands they slant more and blur into ghost copies
          const slant = 0.12 + 0.3 * expand;
          const blur = 0.01 + 0.05 * expand;
          const bslot = TAU / FOCUS_BLADES;
          const blades = (off: number) => {
            let d = "";
            for (let k = 0; k < FOCUS_BLADES; k++) {
              const a0 = k * bslot + off;
              const a1 = a0 + bslot * 0.72;
              d += polyPath(p, R, [
                backPoint(inner(), a0 + slant, ),
                backPoint(outer(), a0),
                backPoint(outer(), a1),
                backPoint(inner(), a1 + slant),
              ]);
            }
            return d;
          };
          refs.current[r0]?.setAttribute("d", blades(0));
          refs.current[r0 + 1]?.setAttribute("d", blades(-blur));
          refs.current[r0 + 2]?.setAttribute("d", blades(blur));
          return;
        }

        // the other rings are only a few fine ridges, in the same colour, spaced evenly through the band
        let ridges = "";
        for (let q = 1; q <= RIDGES; q++) {
          const f = q / (RIDGES + 1);
          const ring: V[] = [];
          for (let k = 0; k < SAMPLES; k++) {
            const a = (k / SAMPLES) * TAU;
            ring.push(backPoint(inner() + (outer() - inner()) * f, a));
          }
          ridges += polyPath(p, R, ring);
        }
        refs.current[r0]?.setAttribute("d", ridges);
      });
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
  }, [ballR, gaze, live, R, layers]);

  return (
    <g>
      {layers.map((l, L) => {
        if (L === FOCUS_LAYER) {
          return (
            <g key={L} opacity={l.opacity}>
              <path ref={(el) => { refs.current[3 * L] = el; }} fill="currentColor" />
              <path ref={(el) => { refs.current[3 * L + 1] = el; }} fill="currentColor" opacity={0.3} />
              <path ref={(el) => { refs.current[3 * L + 2] = el; }} fill="currentColor" opacity={0.3} />
            </g>
          );
        }
        return (
          <g key={L}>
            <path ref={(el) => { refs.current[3 * L] = el; }} fill="none" stroke="currentColor" strokeWidth={ballR * 0.012} />
          </g>
        );
      })}
    </g>
  );
}

/** the iris: three heptagon plates in front of the eye, each swelling and drifting out from the centre */
export function LensFront({
  ballR,
  irisR,
  gaze,
  live,
}: {
  ballR: number;
  /** the iris's radius, in eye coordinates */
  irisR: number;
  gaze: React.RefObject<{ x: number; y: number }>;
  live: boolean;
}) {
  const R = ballR * SPHERE;
  const refs = React.useRef<(SVGPathElement | null)[]>([]);
  const PLATES = 3;
  const SIDES = 7;

  React.useEffect(() => {
    const draw = (t: number) => {
      const p = poseOf(gaze, ballR);
      for (let k = 0; k < PLATES; k++) {
        // the plate's size swells and eases back on its own beat, out from the centre
        const reach = irisR * (0.3 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.9 - k * 1.3)));
        const r = reach / R;
        const z = 0.1 + 0.12 * k;
        const ang = t * (0.25 + 0.12 * k) * (k % 2 ? -1 : 1);
        const pts: V[] = [];
        for (let v = 0; v < SIDES; v++) {
          const a = ang + (v * TAU) / SIDES;
          pts.push([r * Math.cos(a), r * Math.sin(a), z]);
        }
        refs.current[k]?.setAttribute("d", polyPath(p, R, pts));
      }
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
  }, [ballR, irisR, gaze, live, R]);

  return (
    <g>
      {Array.from({ length: PLATES }, (_, k) => (
        <path
          key={k}
          ref={(el) => { refs.current[k] = el; }}
          fill="currentColor"
          fillOpacity={0.12}
          stroke="currentColor"
          strokeWidth={irisR * 0.03}
          opacity={0.6}
        />
      ))}
    </g>
  );
}
