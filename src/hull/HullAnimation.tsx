/**
 * The Hull logo (a trine), animated: the ring (the wyrm) is cut by a moving Turing pattern drawn around it like a
 * circuit board (ringTexture.ts), which turns with its rider once every 50 s;
 * state "pyramid-eye-open" opens the Hull eye in the centre (HullEye: the blinking eye from fate.energy's wheel); in
 * "default" there is no eye. `design` picks its parts (design.ts): a named design (HULL_DESIGNS: "wyrm", the
 * default, "wyrm-plain", "wyrm-glitch", "pattern", "pattern-glitch", "mesh", "mesh-calm",
 * "snakeskin", "glitch", "plain") or a choice of head, texture, deform, trine, eye,
 * iris, ball and lids. Draws in currentColor.
 * Needs gsap.
 */
import * as React from "react";
import gsap from "gsap";
import HullEye from "./HullEye";
import { RING_TEXTURES, resolveDesign, type HullDesign, type HullDesignName } from "./design";
import { RING_HEADS, type RingHead } from "./ringHeads";
import { GlitchCuts, GlitchSlices, useRingGlitch } from "./ringGlitch";
import { MATERIALIZE_MS } from "./materialize";
import { TrineAutomatonCuts, useTrineAutomaton } from "./trineAutomaton";

/** The open space inside the triangle around the eye, 3 units in from the trine and the ring (measured from the
 * paths below: rays from the eye's centre (105, 124.5) to the first filled point, 2° apart). */
/** The ring band (the wyrm), in the mask's units: measured from the ring path (r 61.7 to 77.15). */
const RING = { cx: 105, cy: 125.12, inner: 61.7, outer: 77.15 };
/** the ring's path (in its own frame: centre (105, 207.12)) */
/** the trine's path (in the same frame as the ring's) */
const TRINE_D =
  "M 105.02905,96.111588 88.944756,123.97604 c 3.734347,-0.75252 7.535468,-1.22796 11.373984,-1.42007 l 4.71031,-8.15868 55.74026,96.33469 c 0.38237,-3.54594 1.71165,-15.18035 -8.41396,-32.71842 z M 80.226944,158.30056 c -4.664152,1.96051 -13.375338,6.04222 -22.053436,21.07313 L 9.0287053,262.42081 H 41.871661 c -2.615353,-2.85221 -5.020024,-5.90766 -7.191293,-9.14311 h -9.83454 z m 103.912516,74.86003 c -1.14959,3.69803 -2.58217,7.31782 -4.28966,10.82879 l 5.36247,9.28832 H 74.329112 c 2.269222,1.93522 9.918628,9.14311 34.141588,9.14311 h 19.81067 72.74853 z";

/** A path's subpaths as paths of their own: each starts with an absolute moveto (a relative one after a close is
 * taken from the last subpath's start, as SVG does). */
function pieces(d: string): string[] {
  const parts = d.trim().split(/z\s*(?=[mM])/i).map((x) => x.trim().replace(/z$/i, "").trim());
  let sx = 0;
  let sy = 0;
  return parts.map((part, i) => {
    const m = /^([mM])\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/.exec(part)!;
    const rel = m[1] === "m" && i > 0;
    sx = (rel ? sx : 0) + Number(m[2]);
    sy = (rel ? sy : 0) + Number(m[3]);
    // pairs straight after a moveto are linetos, relative after "m" (the first "m" too): keep them so
    const rest = part.slice(m[0].length);
    const lineto = /^[\s,]*[-\d.]/.test(rest) ? (m[1] === "m" ? " l" : " L") : "";
    return `M ${sx},${sy}${lineto}${rest} z`;
  });
}

const RING_D =
  "m 104.99974,130.01184 c -42.585128,1.3e-4 -77.107083,34.52231 -77.106919,77.10744 8e-6,3.13685 0.191702,6.22848 0.556038,9.26714 l 22.184175,-38.43125 c 10.40657,-19.3592 30.848395,-32.52202 54.366706,-32.52204 3.82395,0.0129 7.63842,0.38143 11.39414,1.1007 l -9.51725,-16.48478 c -0.62546,-0.02 -1.25113,-0.0324 -1.87689,-0.0372 z m 30.50305,6.38669 22.59293,39.46374 c 5.59874,9.46688 8.56454,20.25851 8.59018,31.25701 -0.0146,14.54987 -5.17183,28.62626 -14.56035,39.74176 h 18.86189 c 7.24857,-11.99089 11.09285,-25.73025 11.11974,-39.74176 -0.0385,-30.75903 -18.35442,-58.55282 -46.60439,-70.72075 z m -92.16285,72.47362 -12.061796,20.89174 c 0.420277,1.36954 0.873588,2.72481 1.36684,4.06074 l 11.117667,-19.25981 c -0.225417,-1.87336 -0.368104,-3.77184 -0.422711,-5.69267 z m 3.456635,18.7172 -9.501229,16.45584 c 13.08532,23.9413 38.497628,40.18093 67.704394,40.18101 16.62994,-0.0339 32.80329,-5.44329 46.10726,-15.42128 h -30.43897 -15.66829 c -26.891847,-3e-5 -49.760427,-17.21014 -58.203165,-41.21557 z m 95.677885,28.4148 c -1.687,1.30935 -3.44085,2.53022 -5.25447,3.65766 h 24.12825 c 1.06735,-1.18695 2.09759,-2.40676 3.08921,-3.65766 z";
const RING_PIECES = pieces(RING_D);
const TRINE_PIECES = pieces(TRINE_D);
/** each sheet turns about its own middle: the centre of its outline's points, as a share of the logo's box */
const SHEET_ORIGINS = [...RING_PIECES, ...TRINE_PIECES].map((d) => {
  const nums = (d.match(/-?[\d.]+/g) ?? []).map(Number);
  // the absolute start point stands in for the piece (its curves are relative); good enough for a pivot
  const x = nums[0];
  const y = nums[1] - 87 + 4.5129553;
  return `${((x / 210) * 100).toFixed(1)}% ${((y / 210) * 100).toFixed(1)}%`;
});
/** the frame the ring and trine paths are drawn in */
const FRAME = "translate(0,-87) translate(0,4.5129553)";

const EYE_ROOM =
  "151.7,124.5 152.7,126.2 153.7,127.9 154.7,129.7 155.9,131.7 157.1,133.7 158.3,135.8 159.6,138.1 160.3,140.4 160.9,142.7 160.2,144.6 159.5,146.5 158.8,148.5 157.9,150.3 157.0,152.2 156.0,153.9 155.0,155.8 153.9,157.5 152.7,159.2 151.5,160.8 150.2,162.4 149.4,164.4 147.5,165.6 144.7,165.6 141.9,165.5 139.4,165.6 137.1,165.6 134.8,165.5 132.7,165.5 130.7,165.6 128.7,165.6 126.8,165.6 125.0,165.6 123.3,165.5 121.6,165.6 120.0,165.6 118.3,165.6 116.8,165.6 115.2,165.5 113.7,165.6 112.2,165.6 110.8,165.5 109.3,165.6 107.9,165.5 106.4,165.6 105.0,165.5 103.6,165.6 102.1,165.5 100.7,165.6 99.2,165.5 97.8,165.6 96.3,165.6 94.8,165.5 93.2,165.6 91.7,165.6 90.0,165.6 88.4,165.6 86.7,165.5 85.0,165.6 83.2,165.6 81.3,165.6 79.3,165.6 77.3,165.5 75.2,165.5 72.9,165.6 70.5,165.6 68.1,165.5 65.3,165.6 62.5,165.6 61.1,164.1 59.8,162.4 58.5,160.8 57.3,159.2 56.1,157.5 55.0,155.8 53.9,154.0 53.0,152.2 52.1,150.3 51.2,148.5 50.4,146.6 49.6,144.6 49.5,142.5 49.4,140.4 50.9,138.0 52.2,135.7 53.4,133.6 54.6,131.6 55.7,129.7 56.7,127.9 57.7,126.2 58.7,124.5 59.6,122.9 60.5,121.4 61.4,119.9 62.2,118.5 63.0,117.1 63.8,115.8 64.6,114.4 65.4,113.1 66.1,111.9 66.8,110.6 67.5,109.4 68.3,108.2 69.0,106.9 69.7,105.7 70.4,104.5 71.1,103.3 71.8,102.1 72.5,100.9 73.2,99.7 73.9,98.4 74.7,97.2 75.4,95.9 76.2,94.7 76.9,93.3 77.7,91.9 78.5,90.6 79.3,89.2 80.2,87.7 81.0,86.2 82.0,84.6 82.9,83.0 83.9,81.3 85.0,79.5 86.0,77.6 87.2,75.6 88.4,73.5 89.6,70.8 90.9,68.1 92.9,67.7 94.9,67.3 96.9,67.0 98.9,66.8 101.0,66.6 103.0,66.5 105.0,66.5 107.0,66.5 109.0,66.6 111.1,66.8 113.1,67.1 115.1,67.4 117.2,67.3 118.9,68.9 120.5,70.5 121.8,72.8 123.1,74.9 124.2,76.9 125.3,78.8 126.4,80.6 127.4,82.4 128.3,84.1 129.3,85.7 130.2,87.2 131.0,88.7 131.8,90.1 132.6,91.6 133.4,92.9 134.2,94.2 135.0,95.5 135.7,96.9 136.5,98.1 137.2,99.4 137.9,100.6 138.6,101.8 139.3,103.0 140.0,104.3 140.8,105.5 141.4,106.8 142.2,108.0 142.8,109.2 143.6,110.4 144.4,111.7 145.1,113.0 145.8,114.3 146.6,115.7 147.4,117.0 148.2,118.4 149.1,119.9 149.9,121.4 150.8,122.9";

export type HullAnimationState = "default" | "pyramid-eye-open";

export type HullAnimationProps = React.SVGProps<SVGSVGElement> & {
  state?: HullAnimationState;
  /** the open eye blinks now and then (default true) */
  blink?: boolean;
  /** the logo's parts: a named design or a choice of head, texture, deform, trine, eye, iris, ball and lids (design.ts) */
  design?: HullDesignName | Partial<HullDesign>;
  /** on load: the ring is drawn by the mesh head's lap (the head forms the circle), the trine materializes band by band, then the eye opens and its planks come in (ringGlitch.tsx, HullEye.tsx; needs deform "glitch") */
  materialize?: boolean;
};

export default function HullAnimation({
  className,
  state = "default",
  blink = true,
  design,
  materialize = false,
  ...props
}: HullAnimationProps) {
  const { head, texture, deform, trine, eye, iris, ball, lids, space } = resolveDesign(design);
  const sheets = space === "sheets";
  const sheetRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const automaton = useTrineAutomaton(trine === "automaton");
  const Head = RING_HEADS[head] as RingHead<unknown> | null;
  // every head's state hook runs (in a fixed order); only the chosen one is on
  const headState = {
    wyrm: RING_HEADS.wyrm.use(head === "wyrm"),
    pattern: RING_HEADS.pattern.use(head === "pattern"),
    mesh: RING_HEADS.mesh.use(head === "mesh", materialize),
  } as Record<string, unknown>;
  const glitch = useRingGlitch(deform === "glitch", materialize);
  // on load (materialize): the eye opens once the triangle is in, and its planks come in as it opens
  const [eyeReady, setEyeReady] = React.useState(
    () => !materialize || (typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches),
  );
  React.useEffect(() => {
    if (!materialize || eyeReady) return;
    const t = window.setTimeout(() => setEyeReady(true), MATERIALIZE_MS);
    return () => window.clearTimeout(t);
  }, [materialize, eyeReady]);
  const cutoutRef = React.useRef<SVGGElement | null>(null);
  const headRef = React.useRef<SVGGElement | null>(null);
  const glyphsRef = React.useRef<SVGGElement | null>(null);
  const textureRef = React.useRef<SVGImageElement | null>(null);
  const id = React.useId();

  React.useEffect(() => {
    if (!glyphsRef.current) return;
    const turning = [cutoutRef.current, headRef.current].filter(Boolean);

    const ctx = gsap.context(() => {
      if (turning.length) gsap.set(turning, { svgOrigin: "105 124.5" });
      // the texture turns about the band's own centre, so it stays inside the ring
      gsap.set(glyphsRef.current, { svgOrigin: `${RING.cx} ${RING.cy}` });

      gsap.to([...turning, glyphsRef.current], {
        rotation: 360,
        duration: 50,
        ease: "none",
        repeat: -1,
      });

    });

    return () => ctx.revert();
  }, [head, texture]);

  React.useEffect(() => {
    const image = textureRef.current;
    const svg = image?.ownerSVGElement;
    if (!image || !svg) return;
    const px = (svg.getBoundingClientRect().width || 210) / 210;
    const start = RING_TEXTURES[texture];
    image.removeAttribute("href");
    if (!start) return;
    return start(image, { ...RING, pxPerUnit: px * Math.min(2, window.devicePixelRatio || 1) });
  }, [head, texture]);

  // sheets: each piece of the ring and the trine drifts a little forward and back on its own
  React.useEffect(() => {
    if (!sheets) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const anims = sheetRefs.current.map((el, i) => {
      if (!el) return null;
      const w = el.clientWidth || 200;
      // turn about the piece's own middle
      const path = el.querySelector("path");
      try {
        const b = path?.getBBox();
        if (b && b.width) {
          const cx = b.x + b.width / 2;
          const cy = b.y + b.height / 2 - 87 + 4.5129553;
          el.style.transformOrigin = `${((cx / 210) * 100).toFixed(1)}% ${((cy / 210) * 100).toFixed(1)}%`;
        }
      } catch {
        /* not laid out yet: keep the rough pivot */
      }
      // only forward and back: each piece drifts a little towards you and away
      const pose = () => `translateZ(${((Math.random() * 2 - 1) * 0.06 * w).toFixed(1)}px)`;
      const flat = "translateZ(0px)";
      const duration = 7000 + Math.random() * 7000;
      return el.animate(
        [{ transform: flat }, { transform: pose() }, { transform: pose() }, { transform: flat }],
        { duration, iterations: Infinity, easing: "ease-in-out", delay: -Math.random() * duration + (i % 2 ? 0 : 0) },
      );
    });
    return () => anims.forEach((a) => a?.cancel());
  }, [sheets]);

  // shared by both ways of drawing: the masks, what rides the ring, the eye, and the pieces themselves
  const defs = (
    <defs>
      <mask id={`${id}-ring-mask`} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="-5" y="85" width="220" height="210">
        <rect x="-5" y="85" width="220" height="210" fill="white" />
        <GlitchCuts f={glitch.ring} />
        <g transform="translate(0,82)">
          <g ref={glyphsRef}>
            {/* the moving texture that cuts the ring (design.ts: texture) */}
            <image ref={textureRef} />
          </g>
          {Head && (
            <g ref={cutoutRef}>
              <Head.Cutout s={headState[head]} />
            </g>
          )}
        </g>
      </mask>
      {/* the trine's own mask (its texture), in the trine path's coordinates */}
      <mask id={`${id}-trine-mask`} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="-5" y="85" width="220" height="190">
        <rect x="-5" y="85" width="220" height="190" fill="white" />
        {trine === "automaton" && <TrineAutomatonCuts s={automaton} />}
        <GlitchCuts f={glitch.trine} />
      </mask>
    </defs>
  );
  const headGroup = Head && (
    <g ref={headRef} fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <Head.Head s={headState[head]} />
    </g>
  );
  // The eye is bigger than the triangle's opening and clipped to it: EYE_ROOM is the opening (inside the triangle and
  // the ring) with a 3-unit margin, so the eye's corners never touch the trine.
  const eyeGroup = (
    <>
      <clipPath id={`${id}-eye-room`} clipPathUnits="userSpaceOnUse">
        <polygon points={EYE_ROOM} />
      </clipPath>
      <g clipPath={`url(#${id}-eye-room)`}>
        {eye === "hull" && (
          <HullEye open={state === "pyramid-eye-open" && eyeReady} x={105} y={124.5} width={56} blink={blink} room={EYE_ROOM} lids={lids} iris={iris} ball={ball} materialize={materialize} />
        )}
      </g>
    </>
  );
  const ringPath = (d: string) => <path mask={`url(#${id}-ring-mask)`} fill="currentColor" d={d} />;
  const trinePaint = { stroke: "currentColor", strokeWidth: "5.36500025", strokeMiterlimit: "4" } as const;
  const trinePath = (d: string) => (
    <path
      mask={trine === "none" && deform === "none" ? undefined : `url(#${id}-trine-mask)`}
      fill="currentColor"
      {...trinePaint}
      d={d}
    />
  );
  // the glitch's jumped slices, drawn over the pieces they were cut from
  const glitchSlices = (
    <>
      <GlitchSlices f={glitch.ring} d={RING_D} id={`${id}-ring`} />
      <GlitchSlices f={glitch.trine} d={TRINE_D} id={`${id}-trine`} paint={trinePaint} />
    </>
  );

  if (sheets) {
    const layer = { position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" } as const;
    const sheet = (key: string, i: number, piece: React.ReactNode) => (
      <div
        key={key}
        ref={(el) => {
          sheetRefs.current[i] = el;
        }}
        style={{ ...layer, transformStyle: "preserve-3d", transformOrigin: SHEET_ORIGINS[i] }}
      >
        <svg viewBox="0 0 210 210" fill="none" style={layer}>
          <g transform={FRAME}>{piece}</g>
        </svg>
      </div>
    );
    return (
      <div
        className={className}
        aria-hidden="true"
        style={{ position: "relative", perspective: "700px", transformStyle: "preserve-3d", ...(props.style as React.CSSProperties) }}
      >
        {/* the base: the masks, and the eye in the middle */}
        <svg viewBox="0 0 210 210" fill="none" style={layer}>
          {defs}
          <g transform={FRAME}>
            <g transform="translate(0,82)">{eyeGroup}</g>
          </g>
        </svg>
        {RING_PIECES.map((d, i) => sheet(`r${i}`, i, ringPath(d)))}
        {TRINE_PIECES.map((d, i) => sheet(`t${i}`, RING_PIECES.length + i, trinePath(d)))}
        {/* on top: the glitch's slices and what rides the ring */}
        <svg viewBox="0 0 210 210" fill="none" style={layer}>
          <g transform={FRAME}>
            {glitchSlices}
            <g transform="translate(0,82)">{headGroup}</g>
          </g>
        </svg>
      </div>
    );
  }

  return (
    <svg viewBox="0 0 210 210" xmlns="http://www.w3.org/2000/svg" className={className} fill="none" aria-hidden="true" {...props}>
      {defs}
      <g transform={FRAME}>
        {ringPath(RING_D)}
        {trinePath(TRINE_D)}
        {glitchSlices}
        <g transform="translate(0,82)">
          {headGroup}
          {eyeGroup}
        </g>
      </g>
    </svg>
  );
}
