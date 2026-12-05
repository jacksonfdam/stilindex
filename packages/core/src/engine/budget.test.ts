import { expect, it } from 'vitest';
import { budgetVerdict } from './budget';

it('reports under with the amount missing to reach the minimum', () => {
  expect(budgetVerdict(1800, 2000, 4500)).toEqual({ status: 'under', deltaSEK: 200 });
});

it('reports within on both edges of the range', () => {
  expect(budgetVerdict(2000, 2000, 4500)).toEqual({ status: 'within', deltaSEK: 0 });
  expect(budgetVerdict(4500, 2000, 4500)).toEqual({ status: 'within', deltaSEK: 0 });
});

it('reports over with the amount above the maximum', () => {
  expect(budgetVerdict(4820, 2000, 4500)).toEqual({ status: 'over', deltaSEK: 320 });
});
