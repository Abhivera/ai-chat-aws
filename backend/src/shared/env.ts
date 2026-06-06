/// <reference types="node" />

const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

/**
 * Lazily resolved so each Lambda only validates the variables it actually
 * uses. The auth handler and JWT authorizer, for example, never set the
 * conversation/message table vars, so eager validation would crash them on
 * cold start.
 */
export const ENV = {
  get usersTable(): string {
    return requireEnv("USERS_TABLE");
  },
  get conversationsTable(): string {
    return requireEnv("CONVERSATIONS_TABLE");
  },
  get messagesTable(): string {
    return requireEnv("MESSAGES_TABLE");
  },
  get graphqlApiEndpoint(): string {
    return requireEnv("GRAPHQL_API_ENDPOINT");
  },
  get jwtSecretParam(): string {
    return requireEnv("JWT_SECRET_PARAM");
  },
};
