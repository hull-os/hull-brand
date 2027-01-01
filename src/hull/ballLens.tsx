/**
 * The lens ball (design.ts ball "lens"), for HullEye, as a 3D model turned by the gaze (orthographic, viewer on +z).
 *  - LensBall (behind the iris): a socket round the back point of the eye (the axis point behind the iris). Inside, two
 *    rings of fine ridges, and a middle ring that is a focus lens of slanted blades. The blades unfocus (blur into ghost
 *    copies) as the centre expands. Outside the focus lens, a gaiter of levels runs out to the rim of the sphere. Each
 *    level is a ring, and the levels fold together on one shared motion. The gaze presses them in on the side it looks
 *    toward, so the far side opens out. The bands between the levels are filled with the page's background (black on
 *    the dark theme), and the levels are white lines over them.
 * Drawn straight to the DOM each frame (not through React). Centred at 0, in currentColor.
 */
import * as React from "react";

const FPS = 30;
const TAU = Math.PI * 2;
/** the socket's sphere, in units of the ball's radius: large, so the layers fill the centre and the edges */
const SPHERE = 2.2;
/** how far the gaze turns the model, at the edge of the ball (radians) */
const TURN = 0.8;
/** the rings inside the focus lens are BAND wide (in radians from the back point), and grow with the centre */
const BAND = 0.22;
const GROW = 0.12;
/** the focus lens is ring FOCUS_LAYER; the rings before it are the inner ridge rings */
const FOCUS_LAYER = 2;
const FOCUS_BLADES = 12;
/** the fine ridges through each inner ring */
const RIDGES = 2;
const SAMPLES = 180;
/** the gaiter: how many levels (the bands between them), and how many points round each level */
const SHEETS = 9;
const SHEET_SAMPLES = 96;

type V = [number, number, number];
type Pose = { cy: number; sy: number; cp: number; sp: number };

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** how far the centre has opened, 0 to 1: the focus blades at the back read it */
const lensExpand = (t: number) => 0.5 + 0.5 * Math.sin(t * 0.9);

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

/** a point on the sphere, at angle rho from the back point (rho 0 is the back point) and longitude th, pushed to depth s */
const backPoint = (rho: number, th: number, s = 1): V => [
  s * Math.sin(rho) * Math.cos(th),
  s * Math.sin(rho) * Math.sin(th),
  -s * Math.cos(rho),
];

/** the depth of level k: the levels step in and out along the axis, alternately, like the folds of a gaiter */
const tierDepth = (k: number) => (k % 2 ? 1.05 : 0.95);

export function LensBall({
  ballR,
  gaze,
  live,
  surface,
}: {
  /** the ball's radius */
  ballR: number;
  /** where the iris is looking now (set by the eye each frame): the model turns toward it, and the focus follows it */
  gaze: React.RefObject<{ x: number; y: number }>;
  live: boolean;
  /** the colour of the gaiter's bands: the page's background, so black on the dark theme. The levels are drawn over them */
  surface: string;
}) {
  const R = ballR * SPHERE;
  // paths, by index: 0..FOCUS_LAYER-1 the inner ridge rings; then the focus lens (centre, two ghosts); then the
  // gaiter's bands (one per pair of levels); then its level rings
  const refs = React.useRef<(SVGPathElement | null)[]>([]);
  const FOCUS_PATH = FOCUS_LAYER;
  const BAND_PATH = FOCUS_LAYER + 3;
  const LINE_PATH = BAND_PATH + SHEETS;

  React.useEffect(() => {
    const draw = (t: number) => {
      const p = poseOf(gaze, ballR);
      const g = gaze.current ?? { x: 0, y: 0 };
      // the focus: it hunts on its own, and pulls as the gaze swings away from the centre
      const focus = clamp(0.5 + 0.3 * Math.sin(t * 0.5) + 0.25 * clamp(Math.hypot(g.x, g.y) / ballR, 0, 1), 0, 1);
      // the centre's expansion
      const expand = lensExpand(t);
      // the boundaries of the rings: shared, so the inner rings sit flush against the focus lens
      const boundary = (k: number) =>
        0.1 + BAND * k + 0.035 * focus + GROW * expand * (k === FOCUS_LAYER || k === FOCUS_LAYER + 1 ? 1 : 0.25);

      // the inner ridge rings
      for (let L = 0; L < FOCUS_LAYER; L++) {
        const inner = boundary(L);
        const outer = boundary(L + 1);
        let ridges = "";
        for (let q = 1; q <= RIDGES; q++) {
          const rho = inner + ((outer - inner) * q) / (RIDGES + 1);
          const ring: V[] = [];
          for (let k = 0; k < SAMPLES; k++) ring.push(backPoint(rho, (k / SAMPLES) * TAU));
          ridges += polyPath(p, R, ring);
        }
        refs.current[L]?.setAttribute("d", ridges);
      }

      // the focus lens: slanted blades. As the centre expands they slant more and blur into ghost copies
      const fIn = boundary(FOCUS_LAYER);
      const fOut = boundary(FOCUS_LAYER + 1);
      const slant = 0.12 + 0.3 * expand;
      const blur = 0.01 + 0.05 * expand;
      const bslot = TAU / FOCUS_BLADES;
      const blades = (off: number) => {
        let d = "";
        for (let k = 0; k < FOCUS_BLADES; k++) {
          const a0 = k * bslot + off;
          const a1 = a0 + bslot * 0.72;
          d += polyPath(p, R, [backPoint(fIn, a0 + slant), backPoint(fOut, a0), backPoint(fOut, a1), backPoint(fIn, a1 + slant)]);
        }
        return d;
      };
      refs.current[FOCUS_PATH]?.setAttribute("d", blades(0));
      refs.current[FOCUS_PATH + 1]?.setAttribute("d", blades(-blur));
      refs.current[FOCUS_PATH + 2]?.setAttribute("d", blades(blur));

      // the gaze: its direction sets where the gaiter presses in, and its distance how far
      const gazeAng = Math.atan2(g.y, g.x);
      const gazeAmt = clamp(Math.hypot(g.x, g.y) / ballR, 0, 1);
      // each level's share of the gaze's push depends on where it sits: toward the look, the levels nearer the pivot
      // move least and the outer ones most; away from the look, the outer levels move least (they sit outside the eye)
      const press = (k: number, th: number) => {
        const c = Math.cos(th - gazeAng);
        const share = (k + 1) / (SHEETS + 1);
        return 0.14 * gazeAmt * c * (c >= 0 ? share : 1 - 0.6 * share);
      };
      // the levels are spaced evenly in projected radius, out to the rim of the sphere; each is a ring
      const p0 = Math.sin(fOut);
      const pStep = (1 - p0) / SHEETS;
      const levels: V[][] = Array.from({ length: SHEETS + 1 }, (_, j) => {
        const rho = Math.asin(clamp(p0 + j * pStep, -1, 1));
        const pts: V[] = [];
        for (let i = 0; i < SHEET_SAMPLES; i++) {
          const th = (i / SHEET_SAMPLES) * TAU;
          // the socket is set in the direction the eye looks: the levels on that side press in, and the far side opens up
          pts.push(backPoint(rho, th, tierDepth(j) + press(j, th)));
        }
        return pts;
      });
      const levelD = levels.map((pts) => polyPath(p, R, pts));
      // each band between two levels is filled; the levels are drawn over the bands as lines
      for (let j = 0; j < SHEETS; j++) refs.current[BAND_PATH + j]?.setAttribute("d", levelD[j + 1] + levelD[j]);
      refs.current[LINE_PATH]?.setAttribute("d", levelD.join(""));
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
  }, [ballR, gaze, live, R, FOCUS_PATH, BAND_PATH, LINE_PATH]);

  return (
    <g>
      {Array.from({ length: SHEETS }, (_, j) => (
        <path key={`b${j}`} ref={(el) => { refs.current[BAND_PATH + j] = el; }} fill={surface} fillRule="evenodd" />
      ))}
      {Array.from({ length: FOCUS_LAYER }, (_, L) => (
        <path key={`r${L}`} ref={(el) => { refs.current[L] = el; }} fill="none" stroke="currentColor" strokeWidth={ballR * 0.012} />
      ))}
      <path ref={(el) => { refs.current[FOCUS_PATH] = el; }} fill="currentColor" />
      <path ref={(el) => { refs.current[FOCUS_PATH + 1] = el; }} fill="currentColor" opacity={0.3} />
      <path ref={(el) => { refs.current[FOCUS_PATH + 2] = el; }} fill="currentColor" opacity={0.3} />
      <path ref={(el) => { refs.current[LINE_PATH] = el; }} fill="none" stroke="currentColor" strokeWidth={ballR * 0.024} />
    </g>
  );
}
