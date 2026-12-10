import { COLOR_VOCAB, FIT_VOCAB, STYLE_VOCAB } from '@stilindex/core';

/**
 * The instruction sent to the local vision model. It asks for one JSON object
 * matching the report schema, with the profile-feeding fields drawn from the
 * canonical vocabularies so every tag emits a real filter, and forbids any
 * gender, ethnicity or age read.
 */
export const ANALYSIS_PROMPT = [
  'You are a personal stylist. Look at the person in the photo and return ONE JSON object only — no prose, no markdown.',
  'The JSON must have exactly these keys:',
  'scoreOutof100 (integer 0-100), styleDirection {title, summary},',
  'facePresence (string[]), hair {recommended, avoid}, grooming[], silhouettes {recommended, avoid},',
  'palette {neutrals, accents}, accessories {recommended, avoid}, strengths[], focusAreas[], goldenRule.',
  'Each recommended/avoid/grooming entry is {label, note}. Each palette swatch is {name, hex, vocab}.',
  '',
  'For silhouettes labels use only these fit words: ' + FIT_VOCAB.join(', ') + '.',
  'For every palette swatch set "vocab" to one of these colours, or null if none fits: ' + COLOR_VOCAB.join(', ') + '.',
  'When a style direction tag is useful, use only these: ' + STYLE_VOCAB.join(', ') + '.',
  '',
  'Do NOT include gender, ethnicity, age, or any guess about them. Describe style only.',
].join('\n');
