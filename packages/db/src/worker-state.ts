import { RunnerStatusSchema, type RunnerStatus } from '@stilindex/core';
import type { Db } from './connection';

export interface WorkerState {
  /** True while the worker's last heartbeat is recent enough. */
  online: boolean;
  heartbeatAt: string | null;
  /** The backends the worker found at its last heartbeat. */
  runners: RunnerStatus[];
}

const OFFLINE: WorkerState = { online: false, heartbeatAt: null, runners: [] };

/** Records that the worker is alive, and which backends it can use right now. */
export function beat(db: Db, runners: RunnerStatus[], now: Date = new Date()): void {
  db.prepare(
    `INSERT INTO worker_state (id, heartbeat_at, data) VALUES (1, ?, ?)
     ON CONFLICT (id) DO UPDATE SET heartbeat_at = excluded.heartbeat_at, data = excluded.data`,
  ).run(now.toISOString(), JSON.stringify(RunnerStatusSchema.array().parse(runners)));
}

/** What the web app knows about the worker. Anything unreadable counts as offline. */
export function readWorkerState(db: Db, maxAgeMs: number, now: Date = new Date()): WorkerState {
  const row = db.prepare('SELECT heartbeat_at, data FROM worker_state WHERE id = 1').get() as
    | { heartbeat_at: string; data: string }
    | undefined;
  if (!row) return OFFLINE;

  const beatAt = Date.parse(row.heartbeat_at);
  if (Number.isNaN(beatAt)) return OFFLINE;

  let runners: RunnerStatus[] = [];
  try {
    const parsed = RunnerStatusSchema.array().safeParse(JSON.parse(row.data));
    if (parsed.success) runners = parsed.data;
  } catch {
    // Unreadable runner data: report the heartbeat, with no runners.
  }
  return { online: now.getTime() - beatAt <= maxAgeMs, heartbeatAt: new Date(beatAt).toISOString(), runners };
}
