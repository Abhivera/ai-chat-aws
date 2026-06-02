import { log } from "../../shared/logger";
import type { InstructorReplyPayload } from "../../shared/types";

export const handleInstructorReply = async (
  message: InstructorReplyPayload
): Promise<InstructorReplyPayload> => {
  const requiredFields: (keyof InstructorReplyPayload)[] = [
    "messageId",
    "userId",
    "userMessage",
    "assistantMessage",
    "timestamp",
  ];
  for (const field of requiredFields) {
    if (!message[field]) {
      log("error", "Missing required field", { field, action: "instructorReply" });
      throw new Error(`Missing required field: ${field}`);
    }
  }
  return message;
};
