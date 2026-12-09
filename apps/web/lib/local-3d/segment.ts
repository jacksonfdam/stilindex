/**
 * Which garment-matte category a catalog category maps to, for a garment-only
 * 3D build. The `u2net_cloth_seg` matte knows three bands — upper-body,
 * lower-body and full-body — so a top is isolated from its upper band and a
 * bottom from its lower band.
 *
 * Footwear and accessories have no cloth matte, and their product photos are
 * usually the item alone on white already, so they return `undefined`: the
 * build runs on the whole picture with no segmentation.
 */
export type GarmentPart = 'upper' | 'lower' | 'full';

export function segmentForCategory(category: string): GarmentPart | undefined {
  switch (category) {
    case 'top':
    case 'outerwear':
      return 'upper';
    case 'bottom':
      return 'lower';
    default:
      return undefined;
  }
}
