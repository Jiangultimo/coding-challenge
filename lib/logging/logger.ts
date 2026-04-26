import pino from "pino";

type LogValue = undefined | null | string | number | boolean | Error | LogContext | LogValue[];

export interface LogContext {
  [key: string]: LogValue;
}

interface PinoLike {
  info(context: LogContext, message: string): void;
  warn(context: LogContext, message: string): void;
  error(context: LogContext, message: string): void;
}

interface LoggerOptions {
  pinoLogger?: PinoLike;
  now?: () => number;
}

export interface AppLogger {
  info(event: string, context?: LogContext): void;
  warn(event: string, context?: LogContext): void;
  error(event: string, context?: LogContext): void;
  now(): number;
}

const SECRET_KEY_PATTERN = /(api[-_]?key|authorization|token|secret|password|service[-_]?role)/i;

const basePinoLogger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: undefined,
  timestamp: pino.stdTimeFunctions.isoTime,
});

export const logger = createLogger();

export function createLogger(options: LoggerOptions = {}): AppLogger {
  const pinoLogger = options.pinoLogger ?? basePinoLogger;
  const now = options.now ?? Date.now;

  return {
    info(event, context = {}) {
      writeLog(pinoLogger, "info", event, context);
    },
    warn(event, context = {}) {
      writeLog(pinoLogger, "warn", event, context);
    },
    error(event, context = {}) {
      writeLog(pinoLogger, "error", event, context);
    },
    now,
  };
}

export async function timed<T>(
  appLogger: AppLogger,
  event: string,
  context: LogContext,
  operation: () => Promise<T>,
): Promise<T> {
  const startedAt = appLogger.now();

  try {
    const result = await operation();
    appLogger.info(`${event}.completed`, {
      ...context,
      durationMs: appLogger.now() - startedAt,
    });
    return result;
  } catch (error) {
    appLogger.error(`${event}.failed`, {
      ...context,
      durationMs: appLogger.now() - startedAt,
      error: describeError(error),
    });
    throw error;
  }
}

export function redactLogContext(context: LogContext): LogContext {
  return Object.fromEntries(
    Object.entries(context)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, redactValue(key, value)]),
  );
}

export function describeError(error: unknown): string {
  if (error instanceof Error) {
    const cause = error.cause;
    const code =
      typeof cause === "object" && cause !== null && "code" in cause && typeof cause.code === "string"
        ? ` (${cause.code})`
        : "";
    return `${error.message}${code}`;
  }

  return "Unknown error";
}

function writeLog(pinoLogger: PinoLike, level: "info" | "warn" | "error", event: string, context: LogContext): void {
  pinoLogger[level](
    {
      event,
      ...redactLogContext(context),
    },
    event,
  );
}

function redactValue(key: string, value: LogValue): LogValue {
  if (SECRET_KEY_PATTERN.test(key)) {
    return "[redacted]";
  }

  if (value instanceof Error) {
    return describeError(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactValue(key, item));
  }

  if (typeof value === "object" && value !== null) {
    return redactLogContext(value);
  }

  return value;
}
