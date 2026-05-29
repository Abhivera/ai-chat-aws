const getEnv = (key) => {
  const value = process.env[key];
  if (value !== undefined && value !== "") {
    return value;
  }
  throw new Error(
    `[CONFIG] Missing required environment variable: ${key}. Check your environment files.`
  );
};

export const REST_API_ENDPOINT = getEnv("REACT_APP_REST_API_ENDPOINT");
export const GRAPHQL_API_ENDPOINT = getEnv("REACT_APP_GRAPHQL_API_ENDPOINT");
export const GRAPHQL_REAL_TIME_API_ENDPOINT = getEnv(
  "REACT_APP_GRAPHQL_REAL_TIME_API_ENDPOINT"
);
export const APPSYNC_API_KEY = getEnv("REACT_APP_APPSYNC_API_KEY");

