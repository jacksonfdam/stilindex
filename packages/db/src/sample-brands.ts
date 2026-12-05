/**
 * Brand names invented for the bundled sample catalog. They are not real
 * labels: sample products must never be mistaken for real offers.
 */
export const SAMPLE_BRANDS = [
  'Nordvakt',
  'Gråzon Atelier',
  'Kolmörk',
  'Fjällnatt',
  'Asfalt Studio',
  'Midvinter Works',
  'Skymning Lab',
  'Tunnelverk',
] as const;

export type SampleBrand = (typeof SAMPLE_BRANDS)[number];
