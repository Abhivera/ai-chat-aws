import { sendToDLQ } from "../../shared/aws/dlq";
import { log } from "../../shared/logger";
import type { InstructorReplyPayload, LambdaEvent, MessagePayload, QueueEnvelope } from "../../shared/types";
import { processMessage } from "./process-message";
import { handleInstructorReply } from "./instructor-reply";

export const handler = async (event: LambdaEvent): Promise<{ statusCode: number } | unknown> => {
  if (event.info?.fieldName === "instructorReply") {
    if (!event.arguments?.message) {
      throw new Error("Missing message argument for instructorReply");
    }
    return await handleInstructorReply(event.arguments.message as InstructorReplyPayload);
  }

  let messages: QueueEnvelope[] = [];
  if (Array.isArray(event.Records)) {
    messages = event.Records.map((record) => JSON.parse(record.body) as QueueEnvelope);
  } else {
    if (!event.message) {
      throw new Error("Missing message payload in event");
    }
    messages = [{ message: event.message as MessagePayload }];
  }

  try {
    await Promise.all(
      messages.map(async (msg) => {
        try {
          await processMessage(msg);
        } catch (error) {
          log("error", "Error processing message", { error: (error as Error)?.message });
          await sendToDLQ(msg);
        }
      })
    );
  } catch (error) {
    log("error", "Error processing batch", { error: (error as Error)?.message });
  }

  return { statusCode: 200 };
};
