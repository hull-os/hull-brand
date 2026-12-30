/**
 * The trine's automaton texture (design.ts trine "automaton"): the triangle cut by a cellular automaton run as a
 * shift register, like an LED ticker. One row of cells runs round the triangle's perimeter; every tick it steps to
 * its next generation by an elementary rule (30, 110, 90, 45 or 73, switched every few seconds). Five lanes run along
 * each bar, each showing an older generation, so the automaton's history unrolls across the bar's width. All of it
 * streams along the edges anticlockwise (against the ring's turn), each lane at its own speed; runs of live cells
 * join into bars, and now and then a packet (a solid burst) races round.
 *
 * Coordinates are the trine path's own (its outer corners (105.03, 96.11), (9.03, 262.42), (201, 262.42); the bars
 * run from 2.5 outside those lines to 11.75 inside). Drawn straight to the DOM (one path), not through React.
 */
import * as React from "react";

const CORNERS: [number, number][] = [
  [105.03, 96.11],
  [9.03, 262.42],
  [201, 262.42],
];
const V0 = -2.5;
const V1 = 11.75;
const LANES = 5;
const CELL = 2.4;
const GAP = 0.55;
const RULES = [30, 110, 90, 45, 73];
const STEP_MS = 150;
const FPS = 30;

type Edge = { ax: number; ay: number; tx: number; ty: number; nx: number; ny: number; len: number; from: number };

function edges(): Edge[] {
  const cx = (CORNERS[0][0] + CORNERS[1][0] + CORNERS[2][0]) / 3;
  const cy = (CORNERS[0][1] + CORNERS[1][1] + CORNERS[2][1]) / 3;
  let from = 0;
  return CORNERS.map(([ax, ay], i) => {
    const [bx, by] = CORNERS[(i + 1) % 3];
    const len = Math.hypot(bx - ax, by - ay);
    const tx = (bx - ax) / len;
    const ty = (by - ay) / len;
    let nx = -ty;
    let ny = tx;
    if ((cx - ax) * nx + (cy - ay) * ny < 0) [nx, ny] = [-nx, -ny];
    const e = { ax, ay, tx, ty, nx, ny, len, from };
    from += len;
    return e;
  });
}

export type TrineRefs = { paths: React.MutableRefObject<(SVGPathElement | null)[]> };

export function useTrineAutomaton(on: boolean): TrineRefs {
  const paths = React.useRef<(SVGPathElement | null)[]>([]);
  React.useEffect(() => {
    if (!on) return;
    const es = edges();
    const perimeter = es.reduce((s, e) => s + e.len, 0);
    const N = Math.round(perimeter / CELL);
    // the register's history: hist[0] the newest generation
    let hist: Uint8Array[] = Array.from({ length: LANES }, () => new Uint8Array(N));
    for (let i = 0; i < N; i++) hist[0][i] = Math.random() < 0.5 ? 1 : 0;
    let rule = RULES[0];
    const step = () => {
      const cur = hist[0];
      const next = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const k = (cur[(i - 1 + N) % N] << 2) | (cur[i] << 1) | cur[(i + 1) % N];
        next[i] = (rule >> k) & 1;
      }
      // a dead register gets a spark
      if (!next.some(Boolean)) for (let i = 0; i < 6; i++) next[Math.floor(Math.random() * N)] = 1;
      hist = [next, ...hist.slice(0, LANES - 1)];
    };
    for (let i = 0; i < LANES * 3; i++) step();
    const speeds = Array.from({ length: LANES }, (_, l) => 5 + l * 2.2 + Math.random() * 3);
    const offsets = new Float64Array(LANES);
    let packet = { at: -1, len: 0, speed: 0 };

    const draw = (t: number, dt: number) => {
      for (let l = 0; l < LANES; l++) offsets[l] = (offsets[l] + speeds[l] * dt) % perimeter;
      if (packet.at >= 0) {
        packet.at += packet.speed * dt;
        if (packet.at > perimeter + packet.len) packet.at = -1;
      } else if (Math.random() < dt * 0.25) packet = { at: 0, len: 10 + Math.random() * 25, speed: 80 + Math.random() * 70 };
      const lw = (V1 - V0) / LANES;
      es.forEach((e, ei) => {
        let d = "";
        for (let l = 0; l < LANES; l++) {
          const gen = hist[l];
          const v = V0 + l * lw + GAP / 2;
          const h = lw - GAP;
          // the cell under perimeter position p (moving anticlockwise: the pattern slides forward along the edges)
          const live = (p: number) => {
            const at = p - offsets[l];
            const i = Math.floor((((at % perimeter) + perimeter) % perimeter) / CELL) % N;
            const inPacket = packet.at >= 0 && p < packet.at && p > packet.at - packet.len;
            return inPacket ? 1 : gen[i];
          };
          let run = -1;
          const cells = Math.ceil(e.len / CELL) + 1;
          const phase = (((offsets[l] % CELL) + CELL) % CELL);
          for (let c = -1; c <= cells; c++) {
            const u = c * CELL + phase;
            const on = u < e.len && live(e.from + u + CELL / 2);
            if (on && run < 0) run = u;
            if ((!on || c === cells) && run >= 0) {
              const u0 = Math.max(0, run);
              const u1 = Math.min(e.len, u - GAP);
              if (u1 > u0) d += `M${u0.toFixed(2)} ${v.toFixed(2)}h${(u1 - u0).toFixed(2)}v${h.toFixed(2)}h${(u0 - u1).toFixed(2)}Z`;
              run = -1;
            }
          }
        }
        paths.current[ei]?.setAttribute("d", d);
      });
      void t;
    };

    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    draw(0, 0);
    if (reduced) return;
    const t0 = performance.now();
    let raf = 0;
    let last = 0;
    let lastStep = 0;
    let lastRule = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / FPS || document.hidden) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (now - lastStep > STEP_MS) {
        lastStep = now;
        step();
      }
      if (now - lastRule > 4500 + Math.random() * 3000) {
        lastRule = now;
        rule = RULES[Math.floor(Math.random() * RULES.length)];
      }
      draw((now - t0) / 1000, dt);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  return { paths };
}

/** in the trine's mask: the live cells, laid along each edge */
export function TrineAutomatonCuts({ s }: { s: TrineRefs }) {
  return (
    <>
      {edges().map((e, i) => (
        <path
          key={i}
          ref={(el) => {
            s.paths.current[i] = el;
          }}
          transform={`matrix(${e.tx} ${e.ty} ${e.nx} ${e.ny} ${e.ax} ${e.ay})`}
          fill="black"
        />
      ))}
    </>
  );
}
