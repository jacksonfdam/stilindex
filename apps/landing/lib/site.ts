/**
 * The repository this page points to. A placeholder until the real address is
 * known: replace it before deploying the page.
 */
export const REPO_URL = 'https://github.com/your-account/stilindex';

/** The commands that start STILINDEX on a fresh machine, in order. */
export const RUN_COMMANDS: { label: string; command: string }[] = [
  { label: 'Get the code', command: `git clone ${REPO_URL}.git` },
  { label: 'Go into it', command: 'cd stilindex' },
  { label: 'Start it', command: './run.sh' },
];

export const DOCKER_COMMAND = 'docker compose up --build';
