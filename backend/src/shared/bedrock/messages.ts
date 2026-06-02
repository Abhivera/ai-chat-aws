import { MAX_HISTORY_TURNS } from "../constants";
import type { ConversationTurn } from "../types";

export const normalizeHistory = (history: ConversationTurn[] | undefined): ConversationTurn[] => {
  if (!history?.length) return [];
  return history
    .filter((t) => t.role === "user" || t.role === "assistant")
    .filter((t) => typeof t.content === "string" && t.content.trim().length > 0)
    .slice(-MAX_HISTORY_TURNS);
};

export const buildBedrockMessages = (
  modelId: string,
  systemPrompt: string,
  history: ConversationTurn[],
  userMessage: string
): { role: string; content: { text: string }[] }[] => {
  const turns: { role: string; content: { text: string }[] }[] = history.map((turn) => ({
    role: turn.role,
    content: [{ text: turn.content }],
  }));

  if (modelId.startsWith("amazon")) {
    const historyText =
      history.length > 0
        ? history.map((t) => `${t.role === "user" ? "Student" : "Instructor"}: ${t.content}`).join("\n\n")
        : "";
    const combined = [systemPrompt, historyText, `Student: ${userMessage}`].filter(Boolean).join("\n\n");
    return [{ role: "user", content: [{ text: combined }] }];
  }

  turns.push({ role: "user", content: [{ text: userMessage }] });
  return turns;
};
