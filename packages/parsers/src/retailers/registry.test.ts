import { readFileSync, readdirSync } from 'node:fs';
import { RUNNER_IDS, STORE_IDS } from '@stilindex/core';
import { expect, it } from 'vitest';
import { PARSERS } from './index';

it('has a parser for every store, keyed by its own store id', () => {
  expect(Object.keys(PARSERS).sort()).toEqual([...STORE_IDS].sort());
  for (const storeId of STORE_IDS) expect(PARSERS[storeId].storeId).toBe(storeId);
});

it('says honestly which stores were inspected', () => {
  const inspected = STORE_IDS.filter((storeId) => PARSERS[storeId].inspection === 'inspected');
  expect(inspected.sort()).toEqual(['ginatricot', 'hm', 'kappahl', 'lindex', 'zalando']);
});

it('gives every parser at least one known backend and a prompt', () => {
  for (const storeId of STORE_IDS) {
    const parser = PARSERS[storeId];
    expect(parser.preferredRunners.length).toBeGreaterThan(0);
    for (const runner of parser.preferredRunners) expect(RUNNER_IDS).toContain(runner);
    expect(parser.structuredPrompt.length).toBeGreaterThan(20);
  }
});

it('has no parser that mentions stealth', () => {
  const directory = new URL('./', import.meta.url);
  const sources = readdirSync(directory).filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'));
  expect(sources.length).toBeGreaterThanOrEqual(9);
  for (const name of sources) expect(readFileSync(new URL(name, directory), 'utf8').toLowerCase()).not.toContain('stealth');
});
