import type { StyleReport } from '@stilindex/core';

export interface Advice {
  label: string;
  note: string;
}

/** A recommended/avoid section of the report card. */
export interface CardSection {
  title: string;
  recommended: Advice[];
  avoid: Advice[];
}

/** The report's recommended/avoid areas as display sections, in card order. */
export function reportToCardSections(report: StyleReport): CardSection[] {
  return [
    { title: 'Hairstyle', recommended: report.hair.recommended, avoid: report.hair.avoid },
    { title: 'Grooming', recommended: report.grooming, avoid: [] },
    { title: 'Silhouettes', recommended: report.silhouettes.recommended, avoid: report.silhouettes.avoid },
    { title: 'Accessories', recommended: report.accessories.recommended, avoid: report.accessories.avoid },
  ];
}
