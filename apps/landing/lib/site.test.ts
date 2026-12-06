import { describe, expect, it } from 'vitest';
import { DOCKER_COMMAND, REPO_URL, RUN_COMMANDS, STORE_STATUS } from './site';

describe('landing commands', () => {
  it('clones the repository named in one place, then runs the script', () => {
    expect(RUN_COMMANDS.map((step) => step.command)).toEqual([`git clone ${REPO_URL}.git`, 'cd stilindex', './run.sh']);
  });

  it('points at a GitHub repository over https', () => {
    expect(new URL(REPO_URL).origin).toBe('https://github.com');
  });

  it('offers the Docker command the README documents', () => {
    expect(DOCKER_COMMAND).toBe('docker compose up --build');
  });
});

describe('store status on the landing page', () => {
  it('lists all seven stores with what was checked live, as docs/crawl-status.md records it', () => {
    expect(STORE_STATUS.map((store) => store.name)).toEqual(['Kappahl', 'Gina Tricot', 'H&M', 'Zalando', 'Boozt', 'Carlings', 'Lindex']);
    expect(STORE_STATUS.filter((store) => store.status === 'works').map((store) => store.name)).toEqual(['Kappahl']);
    expect(STORE_STATUS.find((store) => store.name === 'Gina Tricot')?.status).toBe('partial');
    expect(STORE_STATUS.find((store) => store.name === 'H&M')?.status).toBe('blocked');
    expect(STORE_STATUS.filter((store) => store.status === 'unverified')).toHaveLength(4);
  });
});
