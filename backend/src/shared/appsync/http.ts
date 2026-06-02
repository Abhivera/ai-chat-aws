import * as https from "https";
import type { IncomingMessage } from "http";
import { URL } from "url";

export const makeHttpRequest = (
  url: string,
  options: { method: string; headers?: Record<string, string> },
  body?: unknown
): Promise<unknown> => {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const requestOptions: https.RequestOptions = {
      ...options,
      hostname: urlObj.hostname,
      path: urlObj.pathname,
      port: 443,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    };

    const req = https.request(requestOptions, (res: IncomingMessage) => {
      let data = "";
      res.on("data", (chunk: Buffer | string) => (data += chunk));
      res.on("end", () => {
        if (res.statusCode !== undefined && res.statusCode >= 200 && res.statusCode < 300) {
          try {
            resolve(JSON.parse(data));
          } catch {
            reject(new Error("Failed to parse response"));
          }
        } else {
          reject(new Error(`Request failed with status ${res.statusCode}`));
        }
      });
    });

    req.on("error", reject);

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
};
