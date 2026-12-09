// Scandinavian starting points for the onboarding wizard. Each preset fills
// the fit, exclusion, palette and style answers; the shopper tweaks from there.
// Every tag is drawn from the canonical vocabularies so it emits a real filter.

export interface StylePreset {
  id: string;
  label: string;
  trouserCuts: string[];
  topFits: string[];
  styleTags: string[];
  palette: string[];
  exclusions: string[];
}

export const STYLE_PRESETS: readonly StylePreset[] = [
  {
    id: 'dark-streetwear',
    label: 'Dark Streetwear',
    trouserCuts: ['wide-leg', 'baggy', 'loose'],
    topFits: ['oversized', 'boxy'],
    styleTags: ['dark streetwear', 'techwear'],
    palette: ['black', 'charcoal', 'dark grey'],
    exclusions: ['skinny jeans', 'large logos'],
  },
  {
    id: 'stockholm-tailored',
    label: 'Stockholm Tailored',
    trouserCuts: ['straight', 'wide-leg'],
    topFits: ['regular', 'boxy'],
    styleTags: ['minimalist'],
    palette: ['black', 'charcoal', 'grey', 'off-white'],
    exclusions: [],
  },
  {
    id: 'minimalist-utility',
    label: 'Minimalist Utility',
    trouserCuts: ['straight', 'relaxed'],
    topFits: ['relaxed', 'boxy'],
    styleTags: ['minimalist', 'utility', 'workwear'],
    palette: ['black', 'olive', 'grey'],
    exclusions: ['large logos'],
  },
] as const;

export const presetById = (id: string): StylePreset | undefined => STYLE_PRESETS.find((preset) => preset.id === id);
