export type LogLevel = 'info' | 'warn' | 'error';
export type LogFields = Record<string, string | number | boolean | null>;
export type Log = (level: LogLevel, message: string, fields?: LogFields) => void;

/** Field names whose values are never written, whatever they hold. */
const SECRET_NAME = /key|token|secret|password/i;

/**
 * A logger that writes one JSON object per line: `time`, `level`, `message`
 * and the caller's fields. A field whose name suggests a credential is
 * written as "[redacted]", so a careless call cannot leak one.
 */
export function createLogger(write: (line: string) => void, now: () => Date = () => new Date()): Log {
  return (level, message, fields = {}) => {
    const safe: LogFields = {};
    for (const [name, value] of Object.entries(fields)) safe[name] = SECRET_NAME.test(name) ? '[redacted]' : value;
    // The logger's own fields come last so a caller's field cannot overwrite them.
    write(`${JSON.stringify({ ...safe, time: now().toISOString(), level, message })}\n`);
  };
}

/** The worker's log: structured lines on standard output. */
export const log: Log = createLogger((line) => void process.stdout.write(line));
