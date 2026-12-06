/**
 * Prints which crawl backends this machine can use and what to do about the
 * missing ones. Always exits 0: a missing backend is information, not an error.
 */
import { createRunners, detectRunners } from '@stilindex/parsers';
import { readEnv } from './env';
import { runnerPaths } from './paths';
import { formatBackendReport } from './report';

const env = readEnv(process.env);
const statuses = await detectRunners(createRunners(env.values, runnerPaths()));
console.log(formatBackendReport(statuses));
