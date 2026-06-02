import * as cdk from "aws-cdk-lib";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import { Construct } from "constructs";

interface DatabaseProps extends cdk.NestedStackProps {
  stackName: string;
}

export class Database extends cdk.NestedStack {
  public readonly messagesTableName: string;
  public readonly promptStoreTableName: string;

  constructor(scope: Construct, id: string, props: DatabaseProps) {
    super(scope, id, props);

    // DynamoDB Messages Table
    // Access pattern:
    // - list conversation turns for a user ordered by timestamp
    // - lookup a specific turn by messageId
    const messagesTable = new dynamodb.Table(
      this,
      "MessagesTable",
      {
        tableName: "InstructorChat-MessagesTable",
        partitionKey: {
          name: "userId",
          type: dynamodb.AttributeType.STRING,
        },
        sortKey: {
          name: "timestamp",
          type: dynamodb.AttributeType.STRING,
        },
        billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
        removalPolicy: cdk.RemovalPolicy.DESTROY,
        pointInTimeRecoverySpecification: {
          pointInTimeRecoveryEnabled: true,
        },
      }
    );

    messagesTable.addGlobalSecondaryIndex({
      indexName: "ByMessageId",
      partitionKey: {
        name: "messageId",
        type: dynamodb.AttributeType.STRING,
      },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // DynamoDB Prompt Store Table
    const promptStoreTable = new dynamodb.Table(this, "PromptStoreTable", {
      tableName: "InstructorChat-PromptStoreTable",
      partitionKey: {
        name: "promptId",
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      pointInTimeRecoverySpecification: {
        pointInTimeRecoveryEnabled: true,
      },
    });

    // Outputs
    this.messagesTableName = messagesTable.tableName;
    new cdk.CfnOutput(this, "MessagesTableName", {
      value: this.messagesTableName,
      description: "DynamoDB Messages Table Name",
    });
    this.promptStoreTableName = promptStoreTable.tableName;
    new cdk.CfnOutput(this, "PromptStoreTableName", {
      value: this.promptStoreTableName,
      description: "DynamoDB Prompt Store Table Name",
    });
  }
}
