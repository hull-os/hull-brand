// @chris/brand: the Hull logo (animated + still) and its assets. Shipped with the system; ui and design-system stay unbranded and take it as an input.
export { default as HullAnimation } from "./hull/HullAnimation";
export type { HullAnimationProps, HullAnimationState } from "./hull/HullAnimation";
export { HULL_DESIGNS, RING_TEXTURES, resolveDesign } from "./hull/design";
export type { HullDesign, HullDesignName, RingTextureName, DeformName, TrineName, EyeName, IrisName, LidsName, SpaceName } from "./hull/design";
export { RING_HEADS } from "./hull/ringHeads";
export type { RingHead, RingHeadName } from "./hull/ringHeads";
export { default as HullLogo } from "./hull/HullLogo";
export type { HullLogoProps } from "./hull/HullLogo";
export { default as HullEye } from "./hull/HullEye";
export type { HullEyeProps } from "./hull/HullEye";
