import * as cdk from "aws-cdk-lib";
import { Construct } from "constructs";
import { Database } from "./database-stack";
import { Secrets } from "./secrets-stack";
import { Api } from "./api-stack";
import { FrontEnd } from "./front-end-stack";
import { Observability } from "./observability-stack";

export interface MainStackProps extends cdk.StackProps {
  env?: {
    region?: string;
    account?: string;
  };
}

export class MainStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: MainStackProps) {
    super(scope, id, props);

    const database = new Database(this, "Database");

    const secrets = new Secrets(this, "Secrets");

    const api = new Api(this, "Api", {
      usersTableName: database.usersTableName,
      conversationsTableName: database.conversationsTableName,
      messagesTableName: database.messagesTableName,
      jwtSecretParameterName: secrets.jwtSecretParameterName,
    });

    const frontEnd = new FrontEnd(this, "FrontEnd");

    new Observability(this, "Observability", {
      lambdaFunctions: [
        { id: "MessageRouter", functionName: "P2PChat-MessageRouter" },
        { id: "UserManager", functionName: "P2PChat-UserManager" },
        { id: "AuthHandler", functionName: "P2PChat-AuthHandler" },
        { id: "JwtAuthorizer", functionName: "P2PChat-JwtAuthorizer" },
      ],
    });

    new cdk.CfnOutput(this, "UsersTableName", {
      value: database.usersTableName,
      description: "DynamoDB Users Table Name",
    });
    new cdk.CfnOutput(this, "ConversationsTableName", {
      value: database.conversationsTableName,
      description: "DynamoDB Conversations Table Name",
    });
    new cdk.CfnOutput(this, "MessagesTableName", {
      value: database.messagesTableName,
      description: "DynamoDB Messages Table Name",
    });
    new cdk.CfnOutput(this, "JwtSecretParameterName", {
      value: secrets.jwtSecretParameterName,
      description: "SSM Parameter Name for JWT signing secret",
    });
    new cdk.CfnOutput(this, "AuthApiEndpoint", {
      value: api.authApiEndpoint,
      description: "Auth REST API base path",
    });
    new cdk.CfnOutput(this, "GraphQlApiEndpoint", {
      value: api.graphQlApiEndpoint,
      description: "GraphQL API Endpoint",
    });
    new cdk.CfnOutput(this, "GraphQlRealtimeEndpoint", {
      value: api.graphQlRealtimeEndpoint,
      description: "GraphQL Realtime Endpoint",
    });
    new cdk.CfnOutput(this, "S3BucketStaticAssetsName", {
      value: frontEnd.s3BucketStaticAssetsName,
      description: "S3 Bucket Static Assets Name",
    });
    new cdk.CfnOutput(this, "S3BucketStaticAssetsDomainName", {
      value: frontEnd.s3BucketStaticAssetsDomainName,
      description: "S3 Bucket Static Assets Domain Name",
    });
    new cdk.CfnOutput(this, "CloudFrontDistributionId", {
      value: frontEnd.cloudFrontDistributionId,
      description: "CloudFront Distribution ID",
    });
    new cdk.CfnOutput(this, "CloudFrontDistributionDomain", {
      value: frontEnd.cloudFrontDistributionDomain,
      description: "CloudFront Distribution Domain",
    });
  }
}
