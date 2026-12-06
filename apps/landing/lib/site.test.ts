import { describe, expect, it } from 'vitest';
import { DOCKER_COMMAND, REPO_URL, RUN_COMMANDS } from './site';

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
