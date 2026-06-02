/// <reference types="node" />

const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

export const ENV = {
  ssmParameterName: requireEnv("SSM_PARAMETER_NAME"),
  messagesTable: requireEnv("MESSAGES_TABLE"),
  promptTable: requireEnv("PROMPT_TABLE"),
  dlqQueueUrl: requireEnv("DLQ_QUEUE_URL"),
  graphqlApiEndpoint: requireEnv("GRAPHQL_API_ENDPOINT"),
  appsyncApiKey: requireEnv("APPSYNC_API_KEY"),
};
