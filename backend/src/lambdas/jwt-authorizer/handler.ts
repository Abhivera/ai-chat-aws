import type { AppSyncAuthorizerEvent, AppSyncAuthorizerResult } from "aws-lambda";
import { verifyToken } from "../../shared/jwt";
import { log } from "../../shared/logger";

const JWT_SECRET_PARAM = process.env.JWT_SECRET_PARAM ?? "/P2PChat/JwtSecret";

const extractBearer = (authorizationToken?: string): string | null => {
  if (!authorizationToken) return null;
  const match = authorizationToken.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : authorizationToken;
};

export const handler = async (
  event: AppSyncAuthorizerEvent
): Promise<AppSyncAuthorizerResult<Record<string, string>>> => {
  try {
    const token = extractBearer(event.authorizationToken);
    if (!token) {
      return { isAuthorized: false };
    }

    const payload = await verifyToken(JWT_SECRET_PARAM, token);
    if (!payload.sub) {
      return { isAuthorized: false };
    }

    return {
      isAuthorized: true,
      resolverContext: {
        userId: payload.sub,
        username: payload.username,
        displayName: payload.displayName,
      },
    };
  } catch (error) {
    log("warn", "JWT authorization failed", {
      error: (error as Error)?.message,
    });
    return { isAuthorized: false };
  }
};
