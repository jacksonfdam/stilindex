/** The repository this page points to. */
export const REPO_URL = 'https://github.com/jacksonfdam/stilindex';

/** The commands that start STILINDEX on a fresh machine, in order. */
export const RUN_COMMANDS: { label: string; command: string }[] = [
  { label: 'Get the code', command: `git clone ${REPO_URL}.git` },
  { label: 'Go into it', command: 'cd stilindex' },
  { label: 'Start it', command: './run.sh' },
];

export const DOCKER_COMMAND = 'docker compose up --build';

export type StoreCheck = 'works' | 'partial' | 'blocked' | 'unverified';

/** What was checked against each live store, as docs/crawl-status.md records it. Keep the two in step. */
export const STORE_STATUS: { name: string; status: StoreCheck; note: string }[] = [
  { name: 'Kappahl', status: 'works', note: 'Works' },
  { name: 'Gina Tricot', status: 'partial', note: 'Knitwear only so far' },
  { name: 'H&M', status: 'blocked', note: 'Refused the crawl' },
  { name: 'Zalando', status: 'unverified', note: 'Not verified yet' },
  { name: 'Boozt', status: 'unverified', note: 'Not verified yet' },
  { name: 'Carlings', status: 'unverified', note: 'Not verified yet' },
  { name: 'Lindex', status: 'unverified', note: 'Not verified yet' },
];
