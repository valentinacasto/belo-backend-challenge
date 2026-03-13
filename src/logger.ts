const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const LOG_LEVEL = (process.env.LOG_LEVEL ?? "info").toLowerCase();
const currentLevel = LEVELS[LOG_LEVEL as keyof typeof LEVELS] ?? LEVELS.info;

function log(level: keyof typeof LEVELS, message: string, meta?: Record<string, unknown>): void {
  if (LEVELS[level] > currentLevel) return;
  const ts = new Date().toISOString();
  const metaStr = meta != null && Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : "";
  console.log(`${ts} [${level.toUpperCase()}] ${message}${metaStr}`);
}

export const logger = {
  info: (message: string, meta?: Record<string, unknown>) => log("info", message, meta),
  warn: (message: string, meta?: Record<string, unknown>) => log("warn", message, meta),
  error: (message: string, meta?: Record<string, unknown>) => log("error", message, meta),
  debug: (message: string, meta?: Record<string, unknown>) => log("debug", message, meta),
};
