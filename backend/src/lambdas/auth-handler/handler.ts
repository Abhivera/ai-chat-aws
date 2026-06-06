import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import type { AuthLoginBody, AuthRegisterBody } from "../../shared/types";
import { signToken } from "../../shared/jwt";
import {
  createUser,
  getUserByUsername,
  randomAvatarColor,
  toPublicUser,
  updateUserPresence,
} from "../../shared/users";
import { log } from "../../shared/logger";

const JWT_SECRET_PARAM = process.env.JWT_SECRET_PARAM ?? "/P2PChat/JwtSecret";

const jsonResponse = (statusCode: number, body: unknown): APIGatewayProxyResult => ({
  statusCode,
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
  },
  body: JSON.stringify(body),
});

const parseBody = <T>(raw: string | null | undefined): T | null => {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

const validateUsername = (username: string): boolean =>
  /^[a-z0-9_]{3,32}$/.test(username);

export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  const path = event.path ?? "";
  const method = event.httpMethod ?? "";

  if (method === "OPTIONS") {
    return jsonResponse(200, { ok: true });
  }

  if (method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" });
  }

  try {
    if (path.endsWith("/register")) {
      return await handleRegister(event);
    }
    if (path.endsWith("/login")) {
      return await handleLogin(event);
    }
    return jsonResponse(404, { error: "Not found" });
  } catch (error) {
    log("error", "Auth handler error", { error: (error as Error)?.message });
    return jsonResponse(500, { error: "Internal server error" });
  }
};

const handleRegister = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  const body = parseBody<AuthRegisterBody>(event.body);
  if (!body?.username || !body?.displayName || !body?.password) {
    return jsonResponse(400, { error: "username, displayName, and password are required" });
  }

  const username = body.username.trim().toLowerCase();
  const displayName = body.displayName.trim();

  if (!validateUsername(username)) {
    return jsonResponse(400, {
      error: "Username must be 3-32 chars (lowercase letters, numbers, underscore)",
    });
  }

  if (body.password.length < 6) {
    return jsonResponse(400, { error: "Password must be at least 6 characters" });
  }

  const existing = await getUserByUsername(username);
  if (existing) {
    return jsonResponse(409, { error: "Username already taken" });
  }

  const userId = randomUUID();
  const passwordHash = await bcrypt.hash(body.password, 10);
  const now = new Date().toISOString();
  const avatarColor = randomAvatarColor();

  await createUser({
    userId,
    username,
    displayName,
    passwordHash,
    avatarColor,
    isOnline: true,
    lastSeen: now,
    createdAt: now,
  });

  const user = toPublicUser({
    userId,
    username,
    displayName,
    avatarColor,
    isOnline: true,
    lastSeen: now,
  });

  const token = await signToken(JWT_SECRET_PARAM, user);
  return jsonResponse(201, { token, user });
};

const handleLogin = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  const body = parseBody<AuthLoginBody>(event.body);
  if (!body?.username || !body?.password) {
    return jsonResponse(400, { error: "username and password are required" });
  }

  const username = body.username.trim().toLowerCase();
  const record = await getUserByUsername(username);
  if (!record?.passwordHash) {
    return jsonResponse(401, { error: "Invalid credentials" });
  }

  const valid = await bcrypt.compare(body.password, record.passwordHash as string);
  if (!valid) {
    return jsonResponse(401, { error: "Invalid credentials" });
  }

  const user = await updateUserPresence(record.userId as string, true);
  const token = await signToken(JWT_SECRET_PARAM, user);
  return jsonResponse(200, { token, user });
};
