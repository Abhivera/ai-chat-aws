import * as cdk from "aws-cdk-lib";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import { Construct } from "constructs";

export class Database extends Construct {
  public readonly usersTableName: string;
  public readonly conversationsTableName: string;
  public readonly messagesTableName: string;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    const usersTable = new dynamodb.Table(this, "UsersTable", {
      tableName: "P2PChat-UsersTable",
      partitionKey: {
        name: "userId",
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      pointInTimeRecoverySpecification: {
        pointInTimeRecoveryEnabled: true,
      },
    });

    usersTable.addGlobalSecondaryIndex({
      indexName: "ByUsername",
      partitionKey: {
        name: "username",
        type: dynamodb.AttributeType.STRING,
      },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    const conversationsTable = new dynamodb.Table(this, "ConversationsTable", {
      tableName: "P2PChat-ConversationsTable",
      partitionKey: {
        name: "conversationId",
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: "participantUserId",
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      pointInTimeRecoverySpecification: {
        pointInTimeRecoveryEnabled: true,
      },
    });

    conversationsTable.addGlobalSecondaryIndex({
      indexName: "ByParticipant",
      partitionKey: {
        name: "participantUserId",
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: "updatedAt",
        type: dynamodb.AttributeType.STRING,
      },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    const messagesTable = new dynamodb.Table(this, "MessagesTable", {
      tableName: "P2PChat-MessagesTable",
      partitionKey: {
        name: "conversationId",
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: "sortKey",
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      pointInTimeRecoverySpecification: {
        pointInTimeRecoveryEnabled: true,
      },
    });

    this.usersTableName = usersTable.tableName;
    this.conversationsTableName = conversationsTable.tableName;
    this.messagesTableName = messagesTable.tableName;
  }
}
