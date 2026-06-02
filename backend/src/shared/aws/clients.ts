import { DynamoDB } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocument } from "@aws-sdk/lib-dynamodb";
import { SQSClient } from "@aws-sdk/client-sqs";
import { SSMClient } from "@aws-sdk/client-ssm";

export const ddb = DynamoDBDocument.from(new DynamoDB());
export const sqsClient = new SQSClient();
export const ssmClient = new SSMClient();
