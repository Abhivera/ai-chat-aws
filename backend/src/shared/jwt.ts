import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import jwt from "jsonwebtoken";
import type { P2PUser } from "./types";

const ssm = new SSMClient({});
let cachedSecret: string | null = null;

export const getJwtSecret = async (paramName: string): Promise<string> => {
  if (cachedSecret) return cachedSecret;
  const result = await ssm.send(
    new GetParameterCommand({ Name: paramName, WithDecryption: true })
  );
  const value = result.Parameter?.Value;
  if (!value) {
    throw new Error(`JWT secret not found at ${paramName}`);
  }
  cachedSecret = value;
  return value;
};

export interface JwtPayload {
  sub: string;
  username: string;
  displayName: string;
  iat?: number;
  exp?: number;
}

export const signToken = async (
  paramName: string,
  user: Pick<P2PUser, "userId" | "username" | "displayName">
): Promise<string> => {
  const secret = await getJwtSecret(paramName);
  return jwt.sign(
    {
      sub: user.userId,
      username: user.username,
      displayName: user.displayName,
    },
    secret,
    { expiresIn: "7d" }
  );
};

export const verifyToken = async (
  paramName: string,
  token: string
): Promise<JwtPayload> => {
  const secret = await getJwtSecret(paramName);
  return jwt.verify(token, secret) as JwtPayload;
};
