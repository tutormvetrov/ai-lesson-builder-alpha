type LogLevel = "info" | "warn" | "error";

export interface Logger {
  info(event: string, data?: Record<string, unknown>): void;
  warn(event: string, data?: Record<string, unknown>): void;
  error(event: string, data?: Record<string, unknown>): void;
}

function writeLog(level: LogLevel, event: string, data: Record<string, unknown> = {}) {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    event,
    data
  };
  const line = JSON.stringify(payload);

  if (level === "error") {
    console.error(line);
    return;
  }

  if (level === "warn") {
    console.warn(line);
    return;
  }

  console.log(line);
}

export function createLogger(): Logger {
  return {
    info(event, data) {
      writeLog("info", event, data);
    },
    warn(event, data) {
      writeLog("warn", event, data);
    },
    error(event, data) {
      writeLog("error", event, data);
    }
  };
}
