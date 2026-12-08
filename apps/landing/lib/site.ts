/** The repository this page points to. */
export const REPO_URL = 'https://github.com/jacksonfdam/stilindex';

/** The commands that start STILINDEX on a fresh machine, in order. */
export const RUN_COMMANDS: { label: string; command: string }[] = [
  { label: 'Get the code', command: `git clone ${REPO_URL}.git` },
  { label: 'Go into it', command: 'cd stilindex' },
  { label: 'Start it', command: './run.sh' },
];

export const DOCKER_COMMAND = 'docker compose up --build';

export type StoreCheck = 'works' | 'partial' | 'blocked' | 'failed' | 'unverified';

/** What was checked against each live store, as docs/crawl-status.md records it. Keep the two in step. */
export const STORE_STATUS: { name: string; status: StoreCheck; note: string }[] = [
  { name: 'Zalando', status: 'works', note: 'Works' },
  { name: 'H&M', status: 'works', note: 'Works through Cloudflare' },
  { name: 'Kappahl', status: 'works', note: 'Works' },
  { name: 'Gina Tricot', status: 'partial', note: 'Womenswear knitwear only' },
  { name: 'Boozt', status: 'blocked', note: 'robots.txt disallows its categories' },
  { name: 'Carlings', status: 'blocked', note: 'Refused the crawl' },
  { name: 'Lindex', status: 'partial', note: 'No menswear; womenswear not inspected' },
  { name: 'Dressmann', status: 'unverified', note: 'Not inspected yet' },
  { name: 'Brothers', status: 'unverified', note: 'Not inspected yet' },
  { name: 'Jack & Jones', status: 'unverified', note: 'Not inspected yet' },
  { name: 'Uniqlo', status: 'unverified', note: 'Not inspected yet' },
];
