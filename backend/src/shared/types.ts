export type LogLevel = "info" | "warn" | "error";
export type Dict = Record<string, unknown>;

export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequestPayload {
  userName?: string;
  userMessage: string;
  conversationHistory?: ConversationTurn[];
}

export interface ChatResponsePayload {
  assistantMessage: string;
  generatedAt: string;
  status: "success" | "fallback";
}

export interface MessagePayload {
  messageId: string;
  userId: string;
  userName: string;
  userMessage: string;
  timestamp: string;
  bedrockResponse?: string;
  modelId?: string;
  conversationHistory?: ConversationTurn[];
}

export interface QueueEnvelope {
  message: MessagePayload;
}

export interface InstructorReplyPayload {
  userId: string;
  messageId: string;
  userMessage: string;
  assistantMessage: string;
  timestamp: string;
  modelId?: string;
  request?: ChatRequestPayload;
  response?: ChatResponsePayload;
}

export interface PromptConfig {
  systemPrompt: string;
  parameters: {
    maxTokens: number;
    temperature: number;
    topP: number;
  };
}

export interface PromptItem {
  modelId: string;
  config: PromptConfig;
}

export interface SqsRecord {
  body: string;
}

export interface LambdaEvent {
  Records?: SqsRecord[];
  info?: { fieldName?: string };
  arguments?: { message?: InstructorReplyPayload | MessagePayload };
  message?: MessagePayload;
}
