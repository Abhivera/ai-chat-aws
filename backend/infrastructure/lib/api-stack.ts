import * as cdk from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as appsync from "aws-cdk-lib/aws-appsync";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import * as sqs from "aws-cdk-lib/aws-sqs";
import * as wafv2 from "aws-cdk-lib/aws-wafv2";
import { aws_lambda_nodejs as nodejs } from "aws-cdk-lib";
import { Construct } from "constructs";
import { Tracing } from "aws-cdk-lib/aws-lambda";
import * as path from "path";

interface ApiProps extends cdk.NestedStackProps {
  stackName: string;
  messagesTableName: string;
  promptStoreTableName: string;
  promptSwitchParameterName: string;
}

export class Api extends cdk.NestedStack {
  public readonly restApiEndpoint: string;
  public readonly graphQlApiEndpoint: string;
  public readonly appSyncApiKey: string;
  public readonly deadLetterQueueName: string;

  constructor(scope: Construct, id: string, props: ApiProps) {
    super(scope, id, props);

    // SQS FIFO Dead Letter Queue
    const deadLetterQueue = new sqs.Queue(this, "DeadLetterQueue", {
      queueName: "InstructorChat-DeadLetterQueue.fifo",
      fifo: true,
      contentBasedDeduplication: true,
      deduplicationScope: sqs.DeduplicationScope.MESSAGE_GROUP,
      fifoThroughputLimit: sqs.FifoThroughputLimit.PER_MESSAGE_GROUP_ID,
      retentionPeriod: cdk.Duration.days(14),
    });

    // SQS FIFO Queue
    const messageQueue = new sqs.Queue(this, "MessageQueue", {
      queueName: "InstructorChat-MessageQueue.fifo",
      fifo: true,
      contentBasedDeduplication: true,
      deduplicationScope: sqs.DeduplicationScope.MESSAGE_GROUP,
      fifoThroughputLimit: sqs.FifoThroughputLimit.PER_MESSAGE_GROUP_ID,
      deliveryDelay: cdk.Duration.seconds(0), // No delay
      visibilityTimeout: cdk.Duration.seconds(300), // 5 minutes
      retentionPeriod: cdk.Duration.days(14),
      deadLetterQueue: {
        queue: deadLetterQueue,
        maxReceiveCount: 3,
      },
    });

    // REST API CloudWatch Log Group
    const restApiLogGroup = new logs.LogGroup(this, "RestApiLogGroup", {
      logGroupName: "InstructorChat-RestApiLogGroup",
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // REST API CORS
    const restApi = new apigateway.RestApi(this, "RestApi", {
      restApiName: "InstructorChat-RestApi",
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS,
        allowMethods: apigateway.Cors.ALL_METHODS,
        allowHeaders: [
          "Content-Type",
          "X-Amz-Date",
          "Authorization",
          "X-Api-Key",
          "X-Amz-Security-Token",
        ],
        allowCredentials: true,
      },
      deployOptions: {
        accessLogDestination: new apigateway.LogGroupLogDestination(
          restApiLogGroup
        ),
        accessLogFormat: apigateway.AccessLogFormat.jsonWithStandardFields(),
        loggingLevel: apigateway.MethodLoggingLevel.INFO,
        dataTraceEnabled: true,
        tracingEnabled: true,
      },
    });

    // REST API and SQS Integration
    const sqsIntegration = new apigateway.AwsIntegration({
      service: "sqs",
      path: `${this.account}/${messageQueue.queueName}`,
      integrationHttpMethod: "POST",
      options: {
        credentialsRole: new iam.Role(this, "ApiGatewayToSQSRole", {
          assumedBy: new iam.ServicePrincipal("apigateway.amazonaws.com"),
          inlinePolicies: {
            SQSSendMessagePolicy: new iam.PolicyDocument({
              statements: [
                new iam.PolicyStatement({
                  actions: ["sqs:SendMessage"],
                  resources: [messageQueue.queueArn],
                }),
              ],
            }),
          },
        }),
        requestParameters: {
          "integration.request.header.Content-Type":
            "'application/x-www-form-urlencoded'",
        },
        requestTemplates: {
          "application/json":
            "Action=SendMessage&MessageBody=$input.body&MessageGroupId=$input.json('$.message.messageId').substring(0, 5)",
        },
        integrationResponses: [
          {
            statusCode: "200",
            responseParameters: {
              "method.response.header.Access-Control-Allow-Origin": "'*'",
            },
            responseTemplates: {
              "application/json":
                '{"status":"accepted","message":"Message queued for processing","messageId":"$input.json(\'$.message.messageId\')","requestId":"$context.requestId"}',
            },
          },
        ],
      },
    });

    const validator = new apigateway.RequestValidator(
      this,
      "InstructorChatValidator",
      {
        restApi: restApi,
        validateRequestBody: true,
        validateRequestParameters: true,
      }
    );

    const messageModel = restApi.addModel("MessageModel", {
      contentType: "application/json",
      modelName: "MessageModel",
      schema: {
        type: apigateway.JsonSchemaType.OBJECT,
        required: ["message"],
        properties: {
          message: {
            type: apigateway.JsonSchemaType.OBJECT,
            required: [
              "messageId",
              "userId",
              "userName",
              "userMessage",
              "timestamp",
            ],
            properties: {
              messageId: { type: apigateway.JsonSchemaType.STRING },
              userId: { type: apigateway.JsonSchemaType.STRING },
              userName: { type: apigateway.JsonSchemaType.STRING },
              userMessage: { type: apigateway.JsonSchemaType.STRING },
              timestamp: { type: apigateway.JsonSchemaType.STRING },
              conversationHistory: {
                type: apigateway.JsonSchemaType.ARRAY,
                items: {
                  type: apigateway.JsonSchemaType.OBJECT,
                  properties: {
                    role: { type: apigateway.JsonSchemaType.STRING },
                    content: { type: apigateway.JsonSchemaType.STRING },
                  },
                },
              },
            },
          },
        },
      },
    });

    // REST API Resource and Method
    const messagesResource = restApi.root.addResource("messages");
    messagesResource.addMethod("POST", sqsIntegration, {
      methodResponses: [
        {
          statusCode: "200",
          responseParameters: {
            "method.response.header.Access-Control-Allow-Origin": true,
          },
        },
      ],
      requestValidator: validator,
      requestModels: {
        "application/json": messageModel,
      },
    });

    // REST API WAF WebACL
    const webAcl = new wafv2.CfnWebACL(this, "InstructorChat-ApiGatewayWAF", {
      defaultAction: { allow: {} },
      scope: "REGIONAL",
      visibilityConfig: {
        cloudWatchMetricsEnabled: true,
        metricName: "InstructorChat-ApiGatewayWAF",
        sampledRequestsEnabled: true,
      },
      rules: [
        {
          name: "LimitRequests100",
          priority: 1,
          action: { block: {} },
          visibilityConfig: {
            cloudWatchMetricsEnabled: true,
            metricName: "LimitRequests100",
            sampledRequestsEnabled: true,
          },
          statement: {
            rateBasedStatement: {
              limit: 100,
              aggregateKeyType: "IP",
            },
          },
        },
        {
          name: "AWSManagedRulesCommonRuleSet",
          priority: 2,
          overrideAction: { none: {} },
          visibilityConfig: {
            cloudWatchMetricsEnabled: true,
            metricName: "AWSManagedRulesCommonRuleSet",
            sampledRequestsEnabled: true,
          },
          statement: {
            managedRuleGroupStatement: {
              vendorName: "AWS",
              name: "AWSManagedRulesCommonRuleSet",
            },
          },
        },
      ],
    });

    // Associate WAF WebACL with API Gateway stage
    new wafv2.CfnWebACLAssociation(this, "WebAclAssociation", {
      resourceArn: restApi.deploymentStage.stageArn,
      webAclArn: webAcl.attrArn,
    });

    // AppSync GraphQL API
    const graphQlApi = new appsync.GraphqlApi(this, "GraphQLApi", {
      name: "InstructorChat-GraphQLApi",
      definition: appsync.Definition.fromFile(
        path.join(__dirname, "..", "schema", "schema.graphql")
      ),
      authorizationConfig: {
        defaultAuthorization: {
          authorizationType: appsync.AuthorizationType.API_KEY,
          apiKeyConfig: {
            expires: cdk.Expiration.after(cdk.Duration.days(365)),
          },
        },
      },
      xrayEnabled: true,
    });

    // AppSync GraphQL API Key
    const appSyncApiKey = graphQlApi.apiKey || "";

    // Lambda Function Role
    const lambdaRole = new iam.Role(this, "ApiLambdaRole", {
      roleName: "InstructorChat-Api-LambdaRole",
      assumedBy: new iam.ServicePrincipal("lambda.amazonaws.com"),
      inlinePolicies: {
        ["InstructorChat-Api-DynamoDBReadPolicy"]: new iam.PolicyDocument({
          statements: [
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: ["dynamodb:DescribeTable", "dynamodb:GetItem"],
              resources: [
                `arn:aws:dynamodb:${this.region}:${this.account}:table/${props.promptStoreTableName}`,
              ],
            }),
          ],
        }),
        ["InstructorChat-Api-DynamoDBWritePolicy"]: new iam.PolicyDocument({
          statements: [
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: ["dynamodb:DescribeTable", "dynamodb:PutItem"],
              resources: [
                `arn:aws:dynamodb:${this.region}:${this.account}:table/${props.messagesTableName}`,
              ],
            }),
          ],
        }),
        ["InstructorChat-Api-BedrockModelPolicy"]: new iam.PolicyDocument({
          statements: [
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: [
                "bedrock:ListFoundationModels",
                "bedrock:InvokeModel",
                "bedrock:GetInferenceProfile",
                "bedrock:ListInferenceProfiles"
              ],
              resources: [
                `arn:aws:bedrock:${this.region}:*:foundation-model/amazon.titan-text-premier-v1:0`,
                `arn:aws:bedrock:${this.region}:*:foundation-model/anthropic.claude-3-haiku-20240307-v1:0`,
                `arn:aws:bedrock:${this.region}:*:foundation-model/meta.llama3-8b-instruct-v1:0`,
                `arn:aws:bedrock:${this.region}:*:foundation-model/amazon.nova-micro-v1:0`,
                // first '*' used instead of ${this.region} to allow internal cross-region inference
                // second '*' used before [model-id] to include both [model-id] and [region].[model-id]
                `arn:aws:bedrock:*:*:foundation-model/*anthropic.claude-3-5-haiku-20241022-v1:0`,
                `arn:aws:bedrock:*:*:inference-profile/*anthropic.claude-3-5-haiku-20241022-v1:0`,
              ],
            }),
          ],
        }),
        ["InstructorChat-Api-SSMPolicy"]: new iam.PolicyDocument({
          statements: [
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: ["ssm:GetParameter"],
              resources: [
                `arn:aws:ssm:${this.region}:${this.account}:parameter${props.promptSwitchParameterName}`,
              ],
            }),
          ],
        }),
        ["InstructorChat-Api-SQSPolicy"]: new iam.PolicyDocument({
          statements: [
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: [
                "sqs:SendMessage",
                "sqs:ReceiveMessage",
                "sqs:DeleteMessage",
                "sqs:GetQueueAttributes",
              ],
              resources: [messageQueue.queueArn, deadLetterQueue.queueArn],
            }),
          ],
        }),
        ["InstructorChat-Api-AppSyncPolicy"]: new iam.PolicyDocument({
          statements: [
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: ["appsync:GraphQL"],
              resources: [
                `${graphQlApi.arn}/types/Mutation/fields/instructorReply`,
              ],
            }),
          ],
        }),
        ["InstructorChat-Api-CloudWatch"]: new iam.PolicyDocument({
          statements: [
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: [
                "cloudwatch:PutMetricData",
                "logs:CreateLogGroup",
                "logs:CreateLogStream",
                "logs:PutLogEvents",
              ],
              resources: ["*"],
            }),
          ],
        }),
        ["InstructorChat-Api-Xray"]: new iam.PolicyDocument({
          statements: [
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: [
                "xray:PutTraceSegments",
                "xray:PutTelemetryRecords",
                "xray:GetSamplingRules",
                "xray:GetSamplingTargets",
              ],
              resources: ["*"],
            }),
          ],
        }),
      },
    });

    // Lambda Function
    const messageProcessorFunction = new nodejs.NodejsFunction(
      this,
      "MessageProcessorFunction",
      {
        functionName: "InstructorChat-MessageProcessor",
        entry: path.join(
          __dirname,
          "../..",
          "src",
          "lambdas",
          "message-processor",
          "handler.ts"
        ),
        handler: "handler",
        runtime: lambda.Runtime.NODEJS_20_X,
        timeout: cdk.Duration.seconds(30),
        memorySize: 256,
        role: lambdaRole,
        bundling: {
          minify: true,
          sourceMap: true,
          target: "es2020",
          format: nodejs.OutputFormat.ESM,
          mainFields: ["module", "main"],
          esbuildArgs: {
            "--tree-shaking": "true",
            "--platform": "node",
          },
        },
        environment: {
          MESSAGES_TABLE: props.messagesTableName,
          PROMPT_TABLE: props.promptStoreTableName,
          SSM_PARAMETER_NAME: props.promptSwitchParameterName,
          DLQ_QUEUE_URL: deadLetterQueue.queueUrl,
          GRAPHQL_API_ENDPOINT: graphQlApi.graphqlUrl,
          APPSYNC_API_KEY: graphQlApi.apiKey || "",
        },
        tracing: Tracing.ACTIVE,
      }
    );

    // Lambda and SQS Event Source Mapping
    new lambda.EventSourceMapping(this, "SQSEventSourceMapping", {
      target: messageProcessorFunction,
      batchSize: 10,
      eventSourceArn: messageQueue.queueArn,
    });

    // AppSync Lambda Data Source
    const lambdaDataSource = graphQlApi.addLambdaDataSource(
      "InstructorChatLambdaDataSource",
      messageProcessorFunction
    );

    // AppSync Resolvers
    lambdaDataSource.createResolver("InstructorReplyResolver", {
      typeName: "Mutation",
      fieldName: "instructorReply",
      requestMappingTemplate: appsync.MappingTemplate.lambdaRequest(),
      responseMappingTemplate: appsync.MappingTemplate.lambdaResult(),
    });

    // Outputs
    this.restApiEndpoint = `${restApi.url}messages`;
    new cdk.CfnOutput(this, "RestApiEndpoint", {
      value: this.restApiEndpoint,
      description: "REST API Endpoint",
      exportName: `${cdk.Stack.of(this).stackName}-RestApiEndpoint`,
    });
    this.graphQlApiEndpoint = graphQlApi.graphqlUrl;
    new cdk.CfnOutput(this, "GraphQlApiEndpoint", {
      value: this.graphQlApiEndpoint,
      description: "GraphQL Api Endpoint",
      exportName: `${cdk.Stack.of(this).stackName}-GraphQlApiEndpoint`,
    });
    this.appSyncApiKey = graphQlApi.apiKey || "";
    new cdk.CfnOutput(this, "AppSyncApiKey", {
      value: this.appSyncApiKey,
      description: "AppSync API Key",
      exportName: `${cdk.Stack.of(this).stackName}-AppSyncApiKey`,
    });
    this.deadLetterQueueName = deadLetterQueue.queueName;
    new cdk.CfnOutput(this, "DeadLetterQueueName", {
      value: this.deadLetterQueueName,
      description: "Dead Letter Queue Name",
      exportName: `${cdk.Stack.of(this).stackName}-DeadLetterQueueName`,
    });
  }
}
