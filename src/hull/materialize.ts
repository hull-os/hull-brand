/**
 * The materialize on load: a shape comes in as bands. Each band waits, cut out, until its turn, then jumps in from the
 * side and settles. The bands come in roughly top to bottom, a little out of order. Used by the trine (ringGlitch.tsx)
 * and by the eye's planks (HullEye.tsx). `p` is the progress through the whole materialize, 0 to 1.
 */

/** how long a materialize takes, from its start (ms) */
export const MATERIALIZE_MS = 1600;
/** how long one band takes to land, as a share of the whole */
export const SETTLE = 0.25;

/** one band's plan: when it starts to arrive (0 to 1 - SETTLE), the side it jumps in from, and how far */
export type BandPlan = { at: number; dir: number; mag: number };

/** the plans for n bands, top to bottom, each arriving a little out of order */
export function bandPlans(n: number): BandPlan[] {
  return Array.from({ length: n }, (_, i) => ({
    at: Math.min(1 - SETTLE, Math.max(0, (i / Math.max(1, n - 1)) * (1 - SETTLE) + (Math.random() * 0.24 - 0.12))),
    dir: Math.random() < 0.5 ? -1 : 1,
    mag: 8 + Math.random() * 10,
  }));
}

/** a band at progress p: still waiting (cut out), or jumped sideways by dx (0 once it has landed) */
export function bandAt(plan: BandPlan, p: number): { waiting: boolean; dx: number } {
  if (p < plan.at) return { waiting: true, dx: 0 };
  if (p < plan.at + SETTLE) return { waiting: false, dx: plan.dir * plan.mag * (1 - (p - plan.at) / SETTLE) };
  return { waiting: false, dx: 0 };
}
