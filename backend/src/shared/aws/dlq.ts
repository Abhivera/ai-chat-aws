import { SendMessageCommand } from "@aws-sdk/client-sqs";
import { ENV } from "../env";
import { log } from "../logger";
import { sqsClient } from "./clients";

export const sendToDLQ = async (messageData: unknown): Promise<void> => {
  try {
    await sqsClient.send(
      new SendMessageCommand({
        QueueUrl: ENV.dlqQueueUrl,
        MessageBody: JSON.stringify(messageData),
        MessageGroupId: "default",
      })
    );
  } catch (error) {
    log("error", "Error sending message to DLQ", { error: (error as Error)?.message });
    throw error;
  }
};
