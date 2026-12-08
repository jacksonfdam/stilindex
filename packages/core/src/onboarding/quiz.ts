import type { Department, StyleProfileInput } from '../schema';

/** The raw choices a person makes in the onboarding style quiz. */
export interface QuizAnswers {
  department: Department;
  styleTags: string[];
  palette: string[];
  topFits: string[];
  trouserCuts: string[];
  exclusions: string[];
  budgetMinSEK: number;
  budgetMaxSEK: number;
  /** An explicit name; when absent or blank, one is suggested from the style tags. */
  name?: string;
}

const NAME_MAX = 60;

function capitalise(word: string): string {
  return word.length === 0 ? word : word[0]!.toUpperCase() + word.slice(1);
}

/** Builds a profile name from the first one or two style tags. */
export function suggestProfileName(styleTags: string[]): string {
  const picked = styleTags.slice(0, 2);
  if (picked.length === 0) return 'My style';
  return [capitalise(picked[0]!), ...picked.slice(1)].join(' ');
}

/** Turns quiz answers into a validated-shape profile input for the existing profile API. */
export function quizAnswersToProfileInput(answers: QuizAnswers): StyleProfileInput {
  const budgetMinSEK = Math.round(Math.min(answers.budgetMinSEK, answers.budgetMaxSEK));
  const budgetMaxSEK = Math.round(Math.max(answers.budgetMinSEK, answers.budgetMaxSEK));
  const name = (answers.name?.trim() || suggestProfileName(answers.styleTags)).slice(0, NAME_MAX);

  return {
    name,
    department: answers.department,
    age: null,
    heightCm: null,
    weightKg: null,
    proportions: '',
    trouserCuts: answers.trouserCuts,
    topFits: answers.topFits,
    styleTags: answers.styleTags,
    palette: answers.palette,
    exclusions: answers.exclusions,
    budgetMinSEK,
    budgetMaxSEK,
  };
}
