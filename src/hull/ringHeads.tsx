/**
 * The ring's heads: what rides the ring. A head has a state hook and two parts, both in the ring's frame (the group
 * translated by (0, 82) in HullAnimation, the band's centre at (105, 125.12)) and both turned with the ring: `Cutout`
 * is drawn black into the ring's mask (what it cuts out of the ring) and `Head` is drawn in currentColor over it.
 * Every head's hook runs on every render (`on` says whether it is the one shown), so switching heads keeps React's
 * hooks in order. Add a head here and it is a RingHeadName.
 */
import * as React from "react";
import { MeshCutout, MeshHead, useRingMesh, type MeshRefs } from "./ringMesh";

export type RingHead<S = unknown> = {
  use: (on: boolean, intro?: boolean) => S;
  Cutout: (p: { s: S }) => React.ReactElement | null;
  Head: (p: { s: S }) => React.ReactElement | null;
};

/** the wyrm: the slit, the jaw and the eye socket cut from the ring, and the eye ring that rides it (static) */
const wyrm: RingHead<null> = {
  use: () => null,
  Cutout: () => (
    <>
      <rect x="102" y="185" width="4" height="20" fill="black" />
      <path d="M115 198 L120 198 L124 196 L120 194 Z" fill="black" />
      <path
        d="M102 190 L116 190 L116 194 L110 198 Q106.4 195.9 106 194.6 L102 191.6 Q104.8 190.4 107 190 Z"
        fill="black"
      />
      <circle cx="128" cy="183" r="10" fill="black" />
    </>
  ),
  Head: () => (
    <g transform="translate(120,195) scale(0.5)">
      <circle cx="16" cy="-22" r="10" fill="none" strokeWidth="8" stroke="currentColor" />
    </g>
  ),
};

// ── pattern: heads like the wyrm's, generated ──────────────────────────────────────────────────────────────────

const CX = 105;
const CY = 125.12;
const IN = 61.7;
const OUT = 77.15;
const BAND = OUT - IN;
const MID = CY + IN + BAND / 2;

/** One mark, laid out as if at the bottom of the ring: t along the ring (units from the cluster's middle), n across
 * the band (0 inner edge, 1 outer). */
type Mark =
  | { k: "slit"; t: number; w: number; from: number; to: number }
  | { k: "notch"; t: number; w: number; edge: 0 | 1; depth: number }
  | { k: "jaw"; t: number; w: number; edge: 0 | 1; depth: number; slope: number }
  | { k: "socket"; t: number; n: number; r: number; eye: boolean; look: number }
  | { k: "teeth"; t: number; count: number; w: number; gap: number; edge: 0 | 1; depth: number }
  | { k: "saw"; t: number; count: number; w: number; edge: 0 | 1; depth: number }
  | { k: "spine"; t: number; count: number; w: number; depth: number }
  | { k: "chevron"; t: number; w: number; th: number; dir: 1 | -1 }
  | { k: "barcode"; t: number; bars: [number, number][]; from: number; to: number }
  | { k: "trace"; t: number; pts: [number, number][]; th: number; via: number };

/** A cluster: marks built by one rhythm, so it reads as one creature's head; it drifts, breathes, is born, lives and
 * glitches out. */
type Cluster = {
  marks: Mark[];
  at: number;
  vel: number;
  born: number;
  life: number;
  pulse: number;
  phase: number;
  mirror: boolean;
};
type PatternState = { clusters: Cluster[]; t: number };

/** The pattern's state lives outside React's render of the logo: only the two small groups that draw it subscribe,
 * so a frame redraws them and not the whole logo (the eye's decking included). */
type Store = { get: () => PatternState; set: (s: PatternState) => void; subscribe: (f: () => void) => () => void };
function store(): Store {
  let state: PatternState = { clusters: [], t: 0 };
  const subs = new Set<() => void>();
  return {
    get: () => state,
    set: (s) => {
      state = s;
      subs.forEach((f) => f());
    },
    subscribe: (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const y = (n: number) => CY + IN + n * BAND;

function mark(t: number, edge: 0 | 1): Mark {
  const r = Math.random();
  if (r < 0.12) return { k: "slit", t, w: rnd(1, 3.5), from: rnd(-0.1, 0.3), to: rnd(0.7, 1.1) };
  if (r < 0.22) return { k: "notch", t, w: rnd(3, 7), edge, depth: rnd(0.25, 0.65) };
  if (r < 0.32) return { k: "jaw", t, w: rnd(6, 14), edge: (1 - edge) as 0 | 1, depth: rnd(0.25, 0.5), slope: rnd(-0.7, 0.7) };
  if (r < 0.44) return { k: "socket", t, n: rnd(0.3, 0.7), r: rnd(2.5, 6.5), eye: Math.random() < 0.6, look: rnd(0, 10) };
  if (r < 0.52) return { k: "teeth", t, count: Math.floor(rnd(3, 8)), w: rnd(0.7, 1.6), gap: rnd(0.6, 1.8), edge, depth: rnd(0.2, 0.45) };
  if (r < 0.6) return { k: "saw", t, count: Math.floor(rnd(3, 9)), w: rnd(1.6, 3.2), edge, depth: rnd(0.2, 0.5) };
  if (r < 0.68) return { k: "spine", t, count: Math.floor(rnd(4, 10)), w: rnd(1.8, 3), depth: rnd(0.25, 0.42) };
  if (r < 0.76) return { k: "chevron", t, w: rnd(4, 9), th: rnd(0.8, 1.8), dir: pick([1, -1] as const) };
  if (r < 0.86) {
    const bars: [number, number][] = [];
    let at = 0;
    for (let i = 0, n = Math.floor(rnd(5, 14)); i < n; i++) {
      const w = pick([0.4, 0.4, 0.8, 1.2, 2]);
      bars.push([at, w]);
      at += w + pick([0.4, 0.6, 1]);
    }
    return { k: "barcode", t, bars, from: rnd(0.05, 0.35), to: rnd(0.65, 0.95) };
  }
  // a circuit trace: right-angled runs along and across the band, ending in a via
  const pts: [number, number][] = [[0, rnd(0.2, 0.8)]];
  for (let i = 0, n = Math.floor(rnd(2, 5)); i < n; i++) {
    const [px, pn] = pts[pts.length - 1];
    pts.push(i % 2 ? [px, Math.min(0.85, Math.max(0.15, pn + rnd(-0.5, 0.5)))] : [px + rnd(2, 7), pn]);
  }
  return { k: "trace", t, pts, th: rnd(0.6, 1.1), via: rnd(1, 1.8) };
}

function cluster(at: number, now: number): Cluster {
  const marks: Mark[] = [];
  const span = rnd(14, 40);
  const beat = rnd(2.5, 6);
  const edge = pick([0, 1] as const);
  for (let t = -span / 2; t < span / 2; t += beat * rnd(0.8, 1.7)) marks.push(mark(t, edge));
  return {
    marks,
    at,
    vel: pick([1, 1, -1]) * rnd(2, 14),
    born: now,
    life: rnd(5, 14),
    pulse: rnd(0.6, 2.2),
    phase: rnd(0, Math.PI * 2),
    mirror: Math.random() < 0.4,
  };
}

const swarm = (now: number) => {
  const n = Math.floor(rnd(4, 7));
  const off = rnd(0, 360);
  return Array.from({ length: n }, (_, i) => {
    const c = cluster(off + (i * 360) / n + rnd(-20, 20), now);
    c.born = now - rnd(0, c.life * 0.7); // the first ones are already alive, at different ages
    return c;
  });
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How a cluster sits now: where on the ring, how big (born: grows in; breathing), and whether it is glitching out. */
function pose(c: Cluster, t: number) {
  const age = t - c.born;
  const grow = smooth(0, 0.6, age);
  const dying = age > c.life;
  const breathe = 1 + 0.12 * Math.sin(t * c.pulse + c.phase);
  const sx = (c.mirror ? -1 : 1) * breathe * (dying ? rnd(0.4, 1.6) : 1);
  const sy = grow * (0.85 + 0.15 * Math.sin(t * c.pulse * 1.7 + c.phase)) * (dying ? rnd(0.2, 1.3) : 1);
  const at = c.at + (dying ? rnd(-6, 6) : 0);
  return `rotate(${at.toFixed(2)} ${CX} ${CY}) translate(${CX} ${MID}) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(${-CX} ${-MID})`;
}

function MarkCut({ m }: { m: Mark }) {
  const x = CX + m.t;
  switch (m.k) {
    case "slit":
      return <rect x={x} y={y(m.from)} width={m.w} height={y(m.to) - y(m.from)} fill="black" />;
    case "notch": {
      const e = y(m.edge);
      const tip = y(m.edge ? 1 - m.depth : m.depth);
      return <path d={`M${x} ${e} L${x + m.w} ${e} L${x + m.w / 2} ${tip} Z`} fill="black" />;
    }
    case "jaw": {
      const e = y(m.edge);
      const d = m.depth * BAND * (m.edge ? -1 : 1);
      return <path d={`M${x} ${e} L${x + m.w} ${e} L${x + m.w} ${e + d * (1 + m.slope)} L${x} ${e + d * (1 - m.slope)} Z`} fill="black" />;
    }
    case "socket":
      return <circle cx={x} cy={y(m.n)} r={m.r} fill="black" />;
    case "teeth":
      return (
        <>
          {Array.from({ length: m.count }, (_, i) => (
            <rect key={i} x={x + i * (m.w + m.gap)} y={m.edge ? y(1 - m.depth) : y(0)} width={m.w} height={m.depth * BAND} fill="black" />
          ))}
        </>
      );
    case "saw": {
      const e = y(m.edge);
      const tip = y(m.edge ? 1 - m.depth : m.depth);
      let d = `M${x} ${e}`;
      for (let i = 0; i < m.count; i++) d += ` L${x + i * m.w} ${tip} L${x + (i + 1) * m.w} ${e}`;
      return <path d={d + "Z"} fill="black" />;
    }
    case "spine": {
      // triangles from both edges, alternating, like a zip
      let d = "";
      for (let i = 0; i < m.count; i++) {
        const e = i % 2;
        const ey = y(e);
        const tip = y(e ? 1 - m.depth : m.depth);
        const sx = x + i * m.w * 0.5;
        d += `M${sx} ${ey} L${sx + m.w} ${ey} L${sx + m.w / 2} ${tip} Z`;
      }
      return <path d={d} fill="black" />;
    }
    case "chevron": {
      const a = y(0.15);
      const b = y(0.85);
      const mid = y(0.5);
      const tip = x + m.dir * m.w * 0.5;
      return (
        <path
          d={`M${x} ${a} L${tip} ${mid} L${x} ${b} L${x + m.dir * m.th} ${b} L${tip + m.dir * m.th} ${mid} L${x + m.dir * m.th} ${a} Z`}
          fill="black"
        />
      );
    }
    case "barcode":
      return (
        <>
          {m.bars.map(([at, w], i) => (
            <rect key={i} x={x + at} y={y(m.from)} width={w} height={y(m.to) - y(m.from)} fill="black" />
          ))}
        </>
      );
    case "trace": {
      const p = m.pts.map(([dx, n]) => `${(x + dx).toFixed(2)} ${y(n).toFixed(2)}`).join(" L");
      const [lx, ln] = m.pts[m.pts.length - 1];
      return (
        <>
          <path d={`M${p}`} stroke="black" strokeWidth={m.th} fill="none" strokeLinecap="square" />
          <circle cx={x + lx} cy={y(ln)} r={m.via} fill="black" />
          <circle cx={x + m.pts[0][0]} cy={y(m.pts[0][1])} r={m.via * 0.7} fill="black" />
        </>
      );
    }
  }
}

/** an eye in a socket: iris ring and pupil, looking about and now and then blinking */
function Eye({ m, t }: { m: Extract<Mark, { k: "socket" }>; t: number }) {
  const x = CX + m.t;
  const cy = y(m.n);
  const blink = Math.sin(t * 0.9 + m.look * 3) > 0.985 ? 0.1 : 1;
  const lx = Math.sin(t * 0.7 + m.look) * m.r * 0.25;
  const ly = Math.cos(t * 0.53 + m.look * 1.3) * m.r * 0.15;
  return (
    <g transform={`translate(${x} ${cy}) scale(1 ${blink})`}>
      <circle r={m.r * 0.55} fill="none" stroke="currentColor" strokeWidth={m.r * 0.3} />
      <circle cx={lx} cy={ly} r={m.r * 0.2} fill="currentColor" stroke="none" />
    </g>
  );
}

/** pattern: clusters of marks like the wyrm's, generated round the ring (slits, notches, jaws, sockets with eyes that
 * look about and blink, teeth, sawteeth, zip spines, chevrons, barcodes, circuit traces). Each drifts at its own
 * speed (some against the ring's turn), breathes, is born, lives a few seconds, glitches out and is replaced. */
const generated: RingHead<Store> = {
  use: (on) => {
    const [st] = React.useState(store);
    const setS = st.set;
    React.useEffect(() => {
      if (!on) return setS({ clusters: [], t: 0 });
      const t0 = performance.now();
      let clusters = swarm(0);
      setS({ clusters, t: 0 });
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        clusters = clusters.map((c) => ({ ...c, born: -1, life: Infinity }));
        return setS({ clusters, t: 0 });
      }
      let raf = 0;
      let last = 0;
      let prev = 0;
      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        if (now - last < 1000 / 30 || document.hidden) return;
        last = now;
        const t = (now - t0) / 1000;
        const dt = Math.min(0.1, t - prev);
        prev = t;
        clusters = clusters.map((c) => {
          // glitched out for a moment, then gone: a new one is born somewhere else
          if (t - c.born > c.life + rnd(0.25, 0.6)) return cluster(rnd(0, 360), t);
          return { ...c, at: c.at + c.vel * dt };
        });
        setS({ clusters, t });
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }, [on, setS]);
    return st;
  },
  Cutout: ({ s: st }) => {
    const s = React.useSyncExternalStore(st.subscribe, st.get);
    return (
      <>
        {s.clusters.map((c, i) => (
          <g key={i} transform={pose(c, s.t)}>
            {c.marks.map((m, j) => (
              <MarkCut key={j} m={m} />
            ))}
          </g>
        ))}
      </>
    );
  },
  Head: ({ s: st }) => {
    const s = React.useSyncExternalStore(st.subscribe, st.get);
    return (
    <>
      {s.clusters.map((c, i) => (
        <g key={i} transform={pose(c, s.t)}>
          {c.marks.map((m, j) => (m.k === "socket" && m.eye ? <Eye key={j} m={m} t={s.t} /> : null))}
        </g>
      ))}
    </>
    );
  },
};

/** mesh: every cut from one moiré-driven mesh round the ring (ringMesh.tsx) */
const mesh: RingHead<MeshRefs> = { use: useRingMesh, Cutout: MeshCutout, Head: MeshHead };

export const RING_HEADS = { wyrm, pattern: generated, mesh, none: null } satisfies Record<string, RingHead<any> | null>;
export type RingHeadName = keyof typeof RING_HEADS;
