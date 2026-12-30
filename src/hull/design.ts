/**
 * The Hull logo is built from parts, each chosen on its own:
 *  - head:    what rides the ring (ringHeads.tsx): "wyrm" (the slit, jaw and eye of the dragon, static), "pattern"
 *             (marks like those, generated in clusters round the ring and always changing), "mesh" (every cut from
 *             one mesh round the ring, opened and pushed about by a moiré, with eyes on its lobes) or "none"
 *  - texture: what moves through the ring (a canvas texture cut into it): "turing" (ringTexture.ts: traces grown
 *             like a circuit board), "snakeskin" (ringSnakeskin.ts: crossing spirals that read as scales, a writhing
 *             knot) or "none" (a solid ring)
 *  - deform:  what happens to the ring and the trine: "glitch" (ringGlitch.tsx: slices jump, blocks drop out, in
 *             bursts; sometimes one tear through both)
 *             or "none"
 *  - trine:   what moves through the triangle: "automaton" (trineAutomaton.tsx: a cellular automaton streaming
 *             along the edges, against the ring's turn) or "none"
 *  - eye:     what opens in the centre (state "pyramid-eye-open"): "hull" (HullEye: the blinking eye) or "none"
 *  - iris:    the eye's iris: "rays" (the classic) or "machine" (irisMachine.tsx: rings turning against each other,
 *             opened by a moiré, a seven-blade aperture for a pupil, a radar sweep, glitches)
 *  - space:   "flat" (one drawing) or "sheets" (each piece of the ring and the trine on its own layer, drifting a
 *             little forward and back in 3D)
 *  - ball:    the eyeball round the iris (HullEye): "plain" (the white) or "lens" (ballLens.tsx: see-through layers
 *             of gratings and glass rims at different depths, sliding over each other as the eye looks, in moiré)
 *  - lids:    the eye's lids (HullEye): "planks" (decking that drifts, stretches and settles) or "plain" (fills)
 * A design is one choice of each; the named designs below are the ones in use. A new part goes in its own file and
 * in the table for its slot here, and every design can use it.
 */
import { startRingTexture, type RingTextureOptions } from "./ringTexture";
import { startRingSnakeskin } from "./ringSnakeskin";
import type { RingHeadName } from "./ringHeads";

export type RingTexture = (image: SVGImageElement, o: RingTextureOptions) => () => void;

export const RING_TEXTURES = { turing: startRingTexture, snakeskin: startRingSnakeskin, none: null } satisfies Record<
  string,
  RingTexture | null
>;
export type RingTextureName = keyof typeof RING_TEXTURES;
export type LidsName = "planks" | "plain";
export type EyeName = "hull" | "none";
export type IrisName = "rays" | "machine";
export type BallName = "plain" | "lens";
export type SpaceName = "flat" | "sheets";
export type DeformName = "glitch" | "none";
export type TrineName = "automaton" | "none";

export type HullDesign = {
  head: RingHeadName;
  texture: RingTextureName;
  deform: DeformName;
  trine: TrineName;
  eye: EyeName;
  iris: IrisName;
  ball: BallName;
  lids: LidsName;
  space: SpaceName;
};

export const HULL_DESIGNS = {
  /** the dragon: its head on the ring, Turing traces through it (the default) */
  wyrm: { head: "wyrm", texture: "turing", deform: "none", trine: "none", eye: "hull", iris: "rays", ball: "plain", lids: "planks", space: "flat" },
  /** the dragon with a solid ring: no texture */
  "wyrm-plain": { head: "wyrm", texture: "none", deform: "none", trine: "none", eye: "hull", iris: "rays", ball: "plain", lids: "planks", space: "flat" },
  /** the dragon, glitching */
  "wyrm-glitch": { head: "wyrm", texture: "turing", deform: "glitch", trine: "none", eye: "hull", iris: "rays", ball: "plain", lids: "planks", space: "flat" },
  /** generated heads instead of the dragon's, Turing traces through the ring */
  pattern: { head: "pattern", texture: "turing", deform: "none", trine: "none", eye: "hull", iris: "rays", ball: "plain", lids: "planks", space: "flat" },
  /** generated heads, glitching */
  "pattern-glitch": { head: "pattern", texture: "turing", deform: "glitch", trine: "none", eye: "hull", iris: "rays", ball: "plain", lids: "planks", space: "flat" },
  /** the moiré mesh: heads open and close out of one mesh round the ring (no texture, so the mesh is all you see),
   * and an automaton streams round the triangle the other way */
  mesh: { head: "mesh", texture: "none", deform: "glitch", trine: "automaton", eye: "hull", iris: "machine", ball: "lens", lids: "planks", space: "sheets" },
  /** the moiré mesh, without the glitch */
  "mesh-calm": { head: "mesh", texture: "none", deform: "none", trine: "automaton", eye: "hull", iris: "machine", ball: "lens", lids: "planks", space: "sheets" },
  /** no head: the ring is a snake's skin */
  snakeskin: { head: "none", texture: "snakeskin", deform: "none", trine: "none", eye: "hull", iris: "rays", ball: "plain", lids: "planks", space: "flat" },
  /** no head: Turing traces through a ring that glitches */
  glitch: { head: "none", texture: "turing", deform: "glitch", trine: "none", eye: "hull", iris: "rays", ball: "plain", lids: "planks", space: "flat" },
  /** nothing moves in the ring; plain lids */
  plain: { head: "none", texture: "none", deform: "none", trine: "none", eye: "hull", iris: "rays", ball: "plain", lids: "plain", space: "flat" },
} satisfies Record<string, HullDesign>;
export type HullDesignName = keyof typeof HULL_DESIGNS;

/** A named design, or parts over the default design (wyrm). */
export function resolveDesign(d: HullDesignName | Partial<HullDesign> = "wyrm"): HullDesign {
  return typeof d === "string" ? HULL_DESIGNS[d] ?? HULL_DESIGNS.wyrm : { ...HULL_DESIGNS.wyrm, ...d };
}
