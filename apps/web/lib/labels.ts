import type { Category } from '@stilindex/core';

/** How each slot of a look is named in the interface. */
export const CATEGORY_LABEL: Record<Category, string> = {
  top: 'Top',
  outerwear: 'Outerwear',
  bottom: 'Bottom',
  footwear: 'Shoes',
  accessory: 'Accessory',
};

/** Slot names for sentences such as "No shoes match your profile". */
export const CATEGORY_PLURAL: Record<Category, string> = {
  top: 'tops',
  outerwear: 'outerwear',
  bottom: 'bottoms',
  footwear: 'shoes',
  accessory: 'accessories',
};

export const capitalise = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
