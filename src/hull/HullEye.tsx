/**
 * The Hull eye: the blinking eye from fate.energy's wheel (WheelEye, there on the Providence pyramid), as a plain SVG
 * group with no d3. The lids are surfaces, not lines: everything above the upper lid's edge and below the lower one is
 * filled (currentColor), out to whatever clips the eye (in the logo, the triangle's opening), so the eye is a cut-out
 * that opens and shuts. The eye is a ball (shaded, lit from the upper left, with a glint): its iris is a disc on
 * the ball's front that is seen squashed as the ball turns. An iris with rays and a pupil that wanders and now and then follows the mouse, and random
 * blinks (sometimes a double blink). Given the room it sits in, the lids are decking instead: diagonal planks of
 * uneven length drifting along themselves and floating, stretched with the lid as it moves, each turning over and
 * vanishing as it nears the room's edge or the lid's, or where a slow moiré field runs low.
 *
 * `open` false: the eye is shut and not drawn at all. Turning it true opens it (fades in as the lids part); false again
 * closes it (lids shut, then it fades out). While open it blinks every `blinkMinMs`–`blinkMaxMs`. Draws in
 * currentColor; `sclera` is the eye's white (default: the page background), so it reads on a dark or light page.
 * With prefers-reduced-motion it opens and closes without blinking or wandering.
 *
 * Use it inside an <svg>: it is a <g> centred at (x, y), `width` is half the eye's width in user units.
 */
import * as React from "react";
import { MachineIris } from "./irisMachine";
import { LensBall } from "./ballLens";
import { MATERIALIZE_MS, bandAt, bandPlans } from "./materialize";

export type HullEyeProps = {
  open: boolean;
  x?: number;
  y?: number;
  /** half the eye's width, in the svg's user units */
  width?: number;
  /** the eye's white and the inside of the lids */
  sclera?: string;
  blink?: boolean;
  blinkMinMs?: number;
  blinkMaxMs?: number;
  blinkDurationMs?: number;
  doubleBlinkChance?: number;
  /** how long opening (and closing) takes */
  openMs?: number;
  /** the iris drifts and looks at the mouse */
  wander?: boolean;
  /** The space the eye sits in (polygon points "x,y x,y …" in the svg's own units, as for <polygon>). With it, the
   * lids are decking: diagonal planks drifting and floating on the lids' curved surface (projected, as if on a ball), carried with the lids as they move (never stretched themselves), that flip over and vanish at the room's edge, the lid's edge and in a moiré field. Without
   * it the lids are plain fills. */
  room?: string;
  /** the lids, given a room: "planks" (default, the decking) or "plain" (fills) */
  lids?: "planks" | "plain";
  /** the iris: "rays" (default) or "machine" (irisMachine.tsx: turning rings, a camera aperture) */
  iris?: "rays" | "machine";
  /** the ball round the iris: "plain" (default, the white) or "lens" (ballLens.tsx: see-through layers at different
   * depths, gratings and glass rims sliding over each other as the eye looks about, beating into moiré) */
  ball?: "plain" | "lens";
  /** the planks come in on the eye's first opening, band by band, each jumping in from the side (planks only) */
  materialize?: boolean;
};

const N = 42;
const RAYS = 18;
/** the planks' load-in: the room is cut into this many bands */
const LOAD_BANDS = 20;

const randInt = (min: number, max: number) => Math.floor(min + Math.random() * (max - min + 1));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const easeIn = (t: number) => t * t * t;
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** One lid as a surface at openness k (0 shut, 1 open): from the lid's edge (a curve between the eye's fixed
 * corners) out to `far`, and out sideways from the corners, so the two lids together cover all but the eye. */
function surfacePath(width: number, top: boolean, k: number, far: number) {
  const ry = width * 0.44;
  const inset = width * 0.08;
  const ax = -width + inset;
  const cx = width - inset;
  const sign = top ? -1 : 1;
  const by = sign * ry * 2 * k; // the curve's peak is by / 2: a straight line when shut
  const pts: string[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const mt = 1 - t;
    pts.push(`${(mt * mt * ax + t * t * cx).toFixed(2)} ${(2 * mt * t * by).toFixed(2)}`);
  }
  const edge = sign * far;
  return `M${-far} 0L${pts.join("L")}L${far} 0L${far} ${edge}L${-far} ${edge}Z`;
}

/** The lid decking, in units of the eye's half-width. */
const DECK = { angle: -30, w: 0.075, seam: 0.017, gap: 0.12, min: 0.14, max: 0.45, speed: 0.035, flip: 0.05, float: 0.035, cycle: 14, fps: 30 };

type Plank = { v: number; jitter: number; start: number; len: number; L: number; speed: number; phase: number };

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rows of planks of uneven length and uneven spacing, each row a loop (L long) that drifts along itself. Only rows
 * that cross the room (vMin..vMax, across the rows) are kept. */
function deck(width: number, half: number, vMin: number, vMax: number) {
  const w = DECK.w * width;
  const min = DECK.min * width;
  const max = DECK.max * width;
  const rand = seeded(11);
  const planks: Plank[] = [];
  // laid, the rows sit a seam apart; stirred, each is pushed off its place by up to `gap`
  for (let v = vMin - w; v <= vMax + w; v += w + DECK.seam * width) {
    const jitter = (rand() - 0.5) * DECK.gap * width;
    const speed = 0.8 + 0.4 * rand();
    const row: Plank[] = [];
    let at = 0;
    while (at < 2 * half + max) {
      const r = rand();
      const len = min + (max - min) * (0.4 * r + 0.6 * r * r);
      row.push({ v, jitter, start: at, len, L: 0, speed, phase: rand() * Math.PI * 2 });
      at += len + DECK.seam * width;
    }
    for (const p of row) planks.push({ ...p, L: at });
  }
  return { planks, w };
}

/** The lid's edge at x, at openness k: the curve between the eye's fixed corners, y = 0 beyond them. */
function lidEdge(width: number, top: boolean, k: number, x: number) {
  const c = width * 0.92;
  if (Math.abs(x) >= c) return 0;
  const t = (x / c + 1) / 2;
  return (top ? -1 : 1) * width * 0.44 * 2 * k * 2 * t * (1 - t);
}

/** Where a vertical line at x enters and leaves the polygon. */
function span(x: number, poly: number[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1];
    if ((xi <= x && x <= xj) || (xj <= x && x <= xi)) {
      const y = xi === xj ? yi : yi + ((x - xi) * (yj - yi)) / (xj - xi);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
  }
  return [lo, hi];
}

const smooth = (t: number) => {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
};

/** Signed distance from (x, y) to a polygon's edge: positive inside. */
function insideDistance(px: number, py: number, poly: number[]) {
  let inside = false;
  let best = Infinity;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi;
    const t = Math.max(0, Math.min(1, ((px - xi) * dx + (py - yi) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(px - (xi + t * dx), py - (yi + t * dy)));
  }
  return inside ? best : -best;
}

export default function HullEye({
  open,
  x = 0,
  y = 0,
  width = 18,
  sclera = "var(--color-background, #000)",
  blink = true,
  blinkMinMs = 500,
  blinkMaxMs = 15000,
  blinkDurationMs = 1000,
  doubleBlinkChance = 0.18,
  openMs = 700,
  wander = true,
  room,
  lids = "planks",
  iris = "rays",
  ball = "plain",
  materialize = false,
}: HullEyeProps) {
  const uid = React.useId().replace(/:/g, "");
  const groupRef = React.useRef<SVGGElement | null>(null);
  const lidRefs = React.useRef<(SVGPathElement | null)[]>([]);
  const moverRef = React.useRef<SVGGElement | null>(null);
  /** the iris on the ball: placed and foreshortened as the ball turns */
  const ballRef = React.useRef<SVGGElement | null>(null);
  const plankRefs = React.useRef<(SVGRectElement | null)[]>([]);
  /** where the iris is looking now (the lens ball's layers follow it, each by its depth) */
  const gazeRef = React.useRef({ x: 0, y: 0 });
  const placeRef = React.useRef<((k: number) => void) | null>(null);
  /** the planks' load-in: when it started (null when none is running), and whether it has run (once, on the first opening) */
  const loadRef = React.useRef<{ t0: number } | null>(null);
  const loadedRef = React.useRef(false);

  const scale = width / 30;
  /** how far the lid surfaces reach (whatever clips the eye cuts them back) */
  const far = width * 4;
  const irisR = width * 0.28;
  // the room in the eye's own coordinates, and the decking that covers it
  const roomPoly = React.useMemo(
    () => (room ? room.trim().split(/[\s,]+/).map(Number).map((v, i) => (i % 2 ? v - y : v - x)) : null),
    [room, x, y],
  );
  const planks = React.useMemo(() => {
    if (!roomPoly || lids !== "planks") return null;
    const rad = (DECK.angle * Math.PI) / 180;
    let r = 0;
    let vMin = Infinity;
    let vMax = -Infinity;
    for (let i = 0; i < roomPoly.length; i += 2) {
      const [px, py] = [roomPoly[i], roomPoly[i + 1]];
      r = Math.max(r, Math.hypot(px, py));
      const v = -px * Math.sin(rad) + py * Math.cos(rad);
      vMin = Math.min(vMin, v);
      vMax = Math.max(vMax, v);
    }
    // the deck is laid on the lid's curved surface, which reaches further than its picture: room for that
    return deck(width, (r + DECK.max * width) * 1.4, vMin * 1.4, vMax * 1.4);
  }, [roomPoly, width, lids]);
  const pupilR = width * 0.12;
  /** the eyeball: a ball this big behind the opening; the iris is a disc on its front */
  const ballR = width * 0.5;

  // the eye's openness (0 shut, 1 open) and how visible it is, set straight on the DOM every frame
  const state = React.useRef({ k: 0, alpha: 0 });
  const draw = React.useCallback(() => {
    const { k, alpha } = state.current;
    lidRefs.current[0]?.setAttribute("d", surfacePath(width, true, k, far));
    lidRefs.current[1]?.setAttribute("d", surfacePath(width, false, k, far));
    placeRef.current?.(k);
    if (groupRef.current) {
      groupRef.current.style.opacity = String(alpha);
      groupRef.current.style.visibility = alpha <= 0 ? "hidden" : "visible";
    }
  }, [width, far]);

  React.useLayoutEffect(draw, [draw]);

  // open and close, then blink while open
  React.useEffect(() => {
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const timers: number[] = [];
    let cancelled = false;

    /** animate k (and alpha) from where they are to the targets; resolves when done */
    const tween = (toK: number, toAlpha: number, ms: number, ease: (t: number) => number) =>
      new Promise<void>((done) => {
        const fromK = state.current.k;
        const fromA = state.current.alpha;
        const start = performance.now();
        const step = (now: number) => {
          if (cancelled) return;
          const t = ms <= 0 ? 1 : clamp((now - start) / ms, 0, 1);
          const e = ease(t);
          state.current.k = fromK + (toK - fromK) * e;
          state.current.alpha = fromA + (toAlpha - fromA) * Math.min(1, t * 2);
          draw();
          if (t < 1) raf = requestAnimationFrame(step);
          else done();
        };
        raf = requestAnimationFrame(step);
      });

    const blinkOnce = async () => {
      await tween(0, 1, Math.max(35, blinkDurationMs * 0.45), easeIn);
      await tween(1, 1, Math.max(45, blinkDurationMs * 0.55), easeOut);
    };

    const schedule = () => {
      timers.push(
        window.setTimeout(async () => {
          if (cancelled) return;
          await blinkOnce();
          if (!cancelled && Math.random() < doubleBlinkChance) {
            await new Promise((r) => timers.push(window.setTimeout(r, randInt(160, 260))));
            if (!cancelled) await blinkOnce();
          }
          if (!cancelled) schedule();
        }, randInt(blinkMinMs, blinkMaxMs)),
      );
    };

    if (open) {
      // the planks' load-in starts with the first opening (not on reduced motion)
      if (materialize && !reduced && !loadedRef.current) {
        loadedRef.current = true;
        loadRef.current = { t0: performance.now() };
      }
      tween(1, 1, reduced ? 0 : openMs, easeOut).then(() => {
        if (!cancelled && blink && !reduced) schedule();
      });
    } else {
      // shut first, then fade out
      const closeMs = reduced ? 0 : openMs * 0.6;
      tween(0, state.current.alpha, closeMs, easeIn).then(() => tween(0, 0, reduced ? 0 : 200, easeOut));
    }
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [open, blink, blinkMinMs, blinkMaxMs, blinkDurationMs, doubleBlinkChance, openMs, draw, materialize]);

  // The decking. Each plank drifts along its row and floats a little about its place. Its place is set with the eye
  // open; as the lid closes, the stretch between the room's edge (fixed) and the lid's edge (moving) pulls it along,
  // so the whole surface is drawn down with the lid and stretched. A plank turns over (narrows to nothing, dimming)
  // and is gone wherever it nears the room's edge or the lid's, and wherever a slow moiré field runs low.
  React.useEffect(() => {
    if (!planks || !roomPoly) return;
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const rad = (DECK.angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const flip = DECK.flip * width;
    const speed = DECK.speed * width;
    const float = DECK.float * width;
    const t0 = performance.now();
    // every plank starts hidden (display none in the markup)
    const hidden = new Array<boolean>(planks.planks.length).fill(true);

    // a point of the open deck, carried by its lid at openness k; how far inside it sits, and the stretch there
    const carry = (px: number, py: number, top: boolean, k: number) => {
      const [lo, hi] = span(px, roomPoly);
      if (!isFinite(lo) || !isFinite(hi)) return { y: py, inLid: -1, inside: -1, stretch: 1 };
      const room = top ? lo : hi;
      const e1 = lidEdge(width, top, 1, px);
      const ek = lidEdge(width, top, k, px);
      const rest = e1 - room;
      const f = rest === 0 ? 0 : (py - room) / rest;
      const y = room + f * (ek - room);
      const inLid = (top ? ek - y : y - ek) / flip;
      const inRoom = insideDistance(px, y, roomPoly) / flip;
      const out = f <= 0 || !isFinite(f) ? -1 : 1e9;
      return { y, inLid: Math.min(inLid, out), inside: Math.min(inLid, inRoom, out), stretch: rest === 0 ? 1 : (ek - room) / rest };
    };

    // How settled the deck is at a place: a slow wave crossing the surface, settled everywhere at the start and most
    // of the time. Settled (1), the planks lie as one sheet,
    // rows a seam apart, all at one speed, none floating or missing; stirred (0), they spread, float and drop out.
    const settled = (nx: number, ny: number, sec: number) =>
      smooth((Math.cos((2 * Math.PI * sec) / DECK.cycle - 1.1 * nx - 0.7 * ny) + 0.6) / 0.7);
    const travelled = new Float64Array(planks.planks.length);
    let lastSec = 0;

    // The lid as a curved surface: a ball of radius R round the eye, seen from the front. A point s along the surface
    // from the middle is seen R·sin(s/R) out, and the surface there faces you by nz = cos(s/R): towards the room's
    // edge it turns away, so planks crowd, shorten across the curve and dim. Also gives the picture of a plank's own
    // along (a) and across (b) directions there.
    const R = width * 1.1;
    const project = (x: number, y: number): [number, number, number, number, number, number, number] => {
      const d = Math.hypot(x, y);
      const ang = d / R;
      if (ang >= Math.PI / 2) return [x, y, 0, 0, 0, 0, 0];
      const scale = d < 1e-6 ? 1 : (R * Math.sin(ang)) / d;
      const nz = Math.cos(ang);
      const rx = d < 1e-6 ? 0 : x / d;
      const ry = d < 1e-6 ? 0 : y / d;
      const map = (vx: number, vy: number) => {
        const radial = vx * rx + vy * ry;
        // across the curve: shrunk by nz; round it: by scale
        return [scale * (vx - radial * rx) + nz * radial * rx, scale * (vy - radial * ry) + nz * radial * ry];
      };
      const [ax, ay] = map(cos, sin);
      const [bx, by] = map(-sin, cos);
      return [x * scale, y * scale, nz, ax, ay, bx, by];
    };

    // the load-in's bands: the room cut into rows, and each plank in the row its rest place is in
    const ys = roomPoly.filter((_, i) => i % 2 === 1);
    const yLo = Math.min(...ys);
    const yHi = Math.max(...ys);
    const plans = bandPlans(LOAD_BANDS);
    const bandOf = planks.planks.map((p) => {
      const u = ((((p.start % p.L) + p.L) % p.L) - p.L / 2 + p.len / 2);
      const [, ry] = project(u * cos - p.v * sin, u * sin + p.v * cos);
      return clamp(Math.floor(((ry - yLo) / Math.max(1e-6, yHi - yLo)) * LOAD_BANDS), 0, LOAD_BANDS - 1);
    });
    const place = (k: number) => {
      const sec = reduced ? 0 : (performance.now() - t0) / 1000;
      const dt = Math.min(0.1, Math.max(0, sec - lastSec));
      lastSec = sec;
      // the load-in: how far through it the planks are (1 when none is running)
      const load = loadRef.current;
      const pL = load ? Math.min(1, (performance.now() - load.t0) / MATERIALIZE_MS) : 1;
      if (load && pL >= 1) loadRef.current = null;
      planks.planks.forEach((p, i) => {
        const el = plankRefs.current[i];
        if (!el) return;
        // where the row sits now decides how settled it is (close enough: one look per plank, from its last place)
        const u0 = ((((p.start + travelled[i]) % p.L) + p.L) % p.L) - p.L / 2 + p.len / 2;
        const calm = reduced ? 1 : settled((u0 * cos - p.v * sin) / width, (u0 * sin + p.v * cos) / width, sec);
        const stir = 1 - calm;
        travelled[i] += dt * speed * (1 + (p.speed - 1) * stir);
        const off = travelled[i] + Math.sin(sec * 0.5 + p.phase) * float * stir;
        const u = ((((p.start + off) % p.L) + p.L) % p.L) - p.L / 2 + p.len / 2;
        const v = p.v + (p.jitter + Math.sin(sec * 0.37 + p.phase * 1.7) * float * 0.6) * stir;
        // (sx, sy): where the plank lies on the lid's curved surface; (cx, cy): where that is seen
        const sx = u * cos - v * sin;
        const sy = u * sin + v * cos;
        const [cx, cy, nz, ax, ay, bx, by] = project(sx, sy);
        if (nz <= 0) {
          if (!hidden[i]) el.setAttribute("display", "none");
          hidden[i] = true;
          return;
        }
        const top = cy < lidEdge(width, true, 1, cx);
        const below = cy > lidEdge(width, false, 1, cx);
        let vis = 0;
        let c = { y: cy, inLid: -1, inside: -1, stretch: 1 };
        let from = -p.len / 2;
        let to = p.len / 2;
        if (top || below) {
          c = carry(cx, cy, top, k);
          // a long plank that would run past the lid's edge is laid shorter, ending at the edge
          const STEPS = 8;
          const along = (j: number) => -p.len / 2 + (j * p.len) / STEPS;
          const ok = (j: number) => {
            const [px, py, pz] = project(sx + along(j) * cos, sy + along(j) * sin);
            return pz > 0 && carry(px, py, top, k).inLid > 0;
          };
          let ja = STEPS / 2;
          let jb = STEPS / 2;
          while (ja > 0 && ok(ja - 1)) ja--;
          while (jb < STEPS && ok(jb + 1)) jb++;
          from = along(ja);
          to = along(jb);
          const nx = sx / width;
          const ny = sy / width;
          const m = Math.sin(5.1 * nx + 3.3 * ny + sec * 0.35) + Math.sin(-2.7 * nx + 6.2 * ny - sec * 0.27);
          vis = smooth(c.inside) * smooth((to - from) / (p.len * 0.25)) * (calm + stir * smooth((m + 1.0) / 0.8));
        }
        // the load-in: a plank waits (hidden) for its band's turn, then jumps in from the side and settles
        let dxLoad = 0;
        if (pL < 1) {
          const s = bandAt(plans[bandOf[i]], pL);
          if (s.waiting) vis = 0;
          dxLoad = s.dx;
        }
        if (!(vis > 0.01) || !isFinite(c.y)) {
          if (!hidden[i]) el.setAttribute("display", "none");
          hidden[i] = true;
          return;
        }
        if (hidden[i]) el.removeAttribute("display");
        hidden[i] = false;
        // a blink moves the planks with the lid (c.y) but never stretches them; on the curve each one is seen
        // foreshortened (the matrix maps its own along and across onto the surface's picture there)
        const h = planks.w * vis;
        el.setAttribute(
          "transform",
          `matrix(${ax.toFixed(3)} ${ay.toFixed(3)} ${bx.toFixed(3)} ${by.toFixed(3)} ${(cx + dxLoad).toFixed(2)} ${c.y.toFixed(2)})`,
        );
        el.setAttribute("x", from.toFixed(2));
        el.setAttribute("width", (to - from).toFixed(2));
        el.setAttribute("y", (-h / 2).toFixed(2));
        el.setAttribute("height", h.toFixed(2));
        // turning away from you, the surface catches less light
        el.setAttribute("opacity", ((0.45 + 0.55 * vis) * (0.3 + 0.7 * nz)).toFixed(2));
      });
    };
    placeRef.current = place;
    place(state.current.k);
    if (reduced) return () => void (placeRef.current = null);
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / DECK.fps || document.hidden || state.current.alpha <= 0) return;
      last = now;
      place(state.current.k);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      placeRef.current = null;
    };
  }, [planks, roomPoly, width]);

  // the iris: wanders, sometimes follows the mouse for a moment, then rests
  React.useEffect(() => {
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!open || !wander || reduced) return;
    // how far the iris can roll: up to ~36° off the front of the ball
    const max = ballR * 0.58;
    let mode: "wander" | "follow" | "idle" = "wander";
    let cur = { x: 0, y: 0 };
    let target = { x: 0, y: 0 };
    let mouse: { x: number; y: number } | null = null;
    const timers: number[] = [];
    // a point on the ball's picture, kept inside the reach (a disc, not a square)
    const within = (px: number, py: number) => {
      const d = Math.hypot(px, py);
      return d > max ? { x: (px / d) * max, y: (py / d) * max } : { x: px, y: py };
    };
    const pick = () => {
      const a = Math.random() * 2 * Math.PI;
      const d = Math.sqrt(Math.random()) * max;
      target = { x: Math.cos(a) * d, y: Math.sin(a) * d };
    };
    pick();

    const onMove = (e: MouseEvent) => {
      const ctm = groupRef.current?.getScreenCTM();
      if (!ctm) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
      mouse = within(p.x, p.y);
    };
    window.addEventListener("mousemove", onMove, { passive: true });

    const wanderLoop = () =>
      timers.push(window.setTimeout(() => {
        if (mode === "wander") pick();
        wanderLoop();
      }, randInt(700, 2200)));
    const modeLoop = () =>
      timers.push(window.setTimeout(() => {
        if (mode !== "follow" && mouse && Math.random() < 0.35) {
          mode = "follow";
          timers.push(window.setTimeout(() => {
            mode = "idle";
            timers.push(window.setTimeout(() => { mode = "wander"; pick(); }, randInt(250, 900)));
          }, randInt(900, 2600)));
        }
        modeLoop();
      }, randInt(1200, 5200)));
    wanderLoop();
    modeLoop();

    let raf = 0;
    const tick = () => {
      if (mode === "follow" && mouse) target = mouse;
      else if (mode === "idle") target = cur;
      const ease = mode === "follow" ? 0.22 : 0.08;
      cur = within(cur.x + (target.x - cur.x) * ease, cur.y + (target.y - cur.y) * ease);
      gazeRef.current = cur;
      // the ball turns: the iris's centre is seen at cur, and the disc is squashed along the way it turned
      // (by cos of the angle) and dims a little as it faces away
      const d = Math.hypot(cur.x, cur.y);
      const c = Math.sqrt(Math.max(0, 1 - (d / ballR) ** 2));
      const [ux, uy] = d > 1e-6 ? [cur.x / d, cur.y / d] : [1, 0];
      const k1 = c - 1;
      const m = [1 + k1 * ux * ux, k1 * ux * uy, k1 * ux * uy, 1 + k1 * uy * uy, cur.x, cur.y].map((v) => v.toFixed(3));
      ballRef.current?.setAttribute("transform", `matrix(${m.join(" ")})`);
      ballRef.current?.setAttribute("opacity", (0.55 + 0.45 * c).toFixed(3));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(raf);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [open, wander, ballR]);

  const rays = Array.from({ length: RAYS }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / RAYS;
    return [Math.cos(a) * irisR * 0.35, Math.sin(a) * irisR * 0.35, Math.cos(a) * irisR * 0.92, Math.sin(a) * irisR * 0.92];
  });

  return (
    <g ref={groupRef} transform={`translate(${x} ${y})`} style={{ opacity: 0, visibility: "hidden" }}>
      <defs>
        <radialGradient id={`${uid}-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="currentColor" stopOpacity={0.55} />
          <stop offset="55%" stopColor="currentColor" stopOpacity={0.18} />
          <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
        </radialGradient>
        {/* the ball's shading: darker towards its rim and beyond, lit from the upper left */}
        <radialGradient id={`${uid}-ball`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={ballR}>
          <stop offset="0%" stopColor="#000" stopOpacity={0} />
          <stop offset="55%" stopColor="#000" stopOpacity={0.08} />
          <stop offset="100%" stopColor="#000" stopOpacity={ball === "lens" ? 0.35 : 0.6} />
        </radialGradient>
        <radialGradient id={`${uid}-light`} gradientUnits="userSpaceOnUse" cx={-ballR * 0.34} cy={-ballR * 0.38} r={ballR * 0.62}>
          <stop offset="0%" stopColor="currentColor" stopOpacity={0.2} />
          <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
        </radialGradient>
        <clipPath id={`${uid}-iris`} clipPathUnits="userSpaceOnUse">
          <circle r={irisR} />
        </clipPath>
      </defs>

      {/* the lens has no white ball: the eye's ground is open, and the sheet of metal sits on it */}
      {ball !== "lens" && <rect x={-far} y={-far} width={far * 2} height={far * 2} fill={sclera} />}

      {ball !== "lens" && <rect x={-far} y={-far} width={far * 2} height={far * 2} fill={`url(#${uid}-light)`} />}

      {ball === "lens" && (
        <LensBall ballR={ballR} gaze={gazeRef} live={open} surface={sclera} />
      )}

      <g ref={ballRef}>
        <circle r={irisR} fill="currentColor" opacity={iris === "machine" ? 0.14 : 0.92} />
        {iris === "machine" ? (
          <g ref={moverRef} clipPath={`url(#${uid}-iris)`}>
            <MachineIris irisR={irisR} pupilR={pupilR} scale={scale} sclera={sclera} live={open} />
          </g>
        ) : (
        <g ref={moverRef} clipPath={`url(#${uid}-iris)`}>
          {rays.map(([x1, y1, x2, y2], i) => (
            <g key={i}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={1.3 * scale} opacity={0.22} />
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={sclera} strokeWidth={0.7 * scale} opacity={0.2} />
            </g>
          ))}
          <circle r={pupilR * 2.4} fill={`url(#${uid}-glow)`} opacity={0.7} />
          <circle r={pupilR} fill="#000" opacity={0.6} />
          <circle cx={-pupilR * 0.35} cy={-pupilR * 0.35} r={Math.max(0.6, pupilR * 0.22)} fill={sclera} opacity={0.55} />
        </g>
        )}
        <circle r={irisR} fill="none" stroke="currentColor" strokeWidth={2 * scale + 0.2} />
        <circle r={irisR} fill="none" stroke={sclera} strokeWidth={2 * scale} />
      </g>
      <rect x={-far} y={-far} width={far * 2} height={far * 2} fill={`url(#${uid}-ball)`} />
      {/* a glint on the wet front of the ball: it stays with the light, not with the iris (not on the lens) */}
      {ball !== "lens" && <ellipse
        cx={-ballR * 0.3}
        cy={-ballR * 0.36}
        rx={ballR * 0.09}
        ry={ballR * 0.055}
        transform={`rotate(-35 ${-ballR * 0.3} ${-ballR * 0.36})`}
        fill="currentColor"
        opacity={0.5}
      />}

      {/* the lids: surfaces over everything but the eye, plain or decked with planks. The decking has no sheet under
          it: the ball shows through the cracks between the planks, iris and all when it rolls there. */}
      {planks ? (
        <>
          <g fill="currentColor">
            {planks.planks.map((_, i) => (
              <rect key={i} ref={(el) => { plankRefs.current[i] = el; }} display="none" />
            ))}
          </g>
        </>
      ) : (
        <>
          <path ref={(el) => { lidRefs.current[0] = el; }} fill="currentColor" />
          <path ref={(el) => { lidRefs.current[1] = el; }} fill="currentColor" />
        </>
      )}

    </g>
  );
}
