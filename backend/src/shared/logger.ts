import type { Dict, LogLevel } from "./types";
import { SERVICE_NAME } from "./constants";

export const log = (level: LogLevel, message: string, meta: Dict = {}): void => {
  const payload = {
    level,
    message,
    service: SERVICE_NAME,
    timestamp: new Date().toISOString(),
    ...meta,
  };
  const line = JSON.stringify(payload);
  if (level === "error" || level === "warn") {
    console.error(line);
    return;
  }
  console.log(line);
};
