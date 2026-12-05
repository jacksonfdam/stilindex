import { expect, it } from 'vitest';
import { openDb } from './connection';
import { beat, readWorkerState } from './worker-state';

it('is offline before the first heartbeat and after it goes stale', () => {
  const db = openDb(':memory:');
  expect(readWorkerState(db, 15_000)).toEqual({ online: false, heartbeatAt: null, runners: [] });

  const runners = [{ id: 'agent-browser' as const, available: true, reason: '', version: '0.45.0' }];
  beat(db, runners, new Date('2026-12-05T10:00:00Z'));
  expect(readWorkerState(db, 15_000, new Date('2026-12-05T10:00:05Z'))).toEqual({
    online: true, heartbeatAt: '2026-12-05T10:00:00.000Z', runners,
  });
  expect(readWorkerState(db, 15_000, new Date('2026-12-05T10:00:30Z')).online).toBe(false);
});

it('keeps only the latest heartbeat', () => {
  const db = openDb(':memory:');
  beat(db, [], new Date('2026-12-05T10:00:00Z'));
  beat(db, [], new Date('2026-12-05T10:00:05Z'));
  expect(db.prepare('SELECT count(*) AS n FROM worker_state').get()).toEqual({ n: 1 });
  expect(readWorkerState(db, 15_000, new Date('2026-12-05T10:00:06Z')).heartbeatAt).toBe('2026-12-05T10:00:05.000Z');
});

it('reads a corrupt state as offline with no runners', () => {
  const db = openDb(':memory:');
  db.exec("INSERT INTO worker_state (id, heartbeat_at, data) VALUES (1, 'not a date', '{broken')");
  expect(readWorkerState(db, 15_000)).toEqual({ online: false, heartbeatAt: null, runners: [] });
});
