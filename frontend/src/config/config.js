const getEnv = (key) => {
  const value = process.env[key];
  if (value !== undefined && value !== "") {
    return value;
  }
  throw new Error(
    `[CONFIG] Missing required environment variable: ${key}. Check your environment files.`
  );
};

/** AppSync realtime subscriptions require wss://, not https:// */
export const toWebSocketUrl = (url) => {
  if (!url) return url;
  if (url.startsWith("wss://") || url.startsWith("ws://")) {
    return url;
  }
  return url.replace(/^https:\/\//i, "wss://").replace(/^http:\/\//i, "ws://");
};

export const getAppSyncHost = (graphqlEndpoint) =>
  graphqlEndpoint.replace(/^https?:\/\//i, "").replace(/\/graphql\/?$/i, "");

export const AUTH_API_ENDPOINT = getEnv("REACT_APP_AUTH_API_ENDPOINT");
export const GRAPHQL_API_ENDPOINT = getEnv("REACT_APP_GRAPHQL_API_ENDPOINT");
export const GRAPHQL_REAL_TIME_API_ENDPOINT = toWebSocketUrl(
  getEnv("REACT_APP_GRAPHQL_REAL_TIME_API_ENDPOINT")
);
export const APPSYNC_HOST = getAppSyncHost(GRAPHQL_API_ENDPOINT);

export const TOKEN_STORAGE_KEY = "p2p_token";
