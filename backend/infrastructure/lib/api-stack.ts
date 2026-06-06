import * as cdk from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as appsync from "aws-cdk-lib/aws-appsync";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import * as wafv2 from "aws-cdk-lib/aws-wafv2";
import { aws_lambda_nodejs as nodejs } from "aws-cdk-lib";
import { Tracing } from "aws-cdk-lib/aws-lambda";
import { Construct } from "constructs";
import * as path from "path";

interface ApiProps {
  usersTableName: string;
  conversationsTableName: string;
  messagesTableName: string;
  jwtSecretParameterName: string;
}

const lambdaBundling: nodejs.BundlingOptions = {
  minify: true,
  sourceMap: true,
  target: "es2020",
  format: nodejs.OutputFormat.ESM,
  mainFields: ["module", "main"],
  // esbuild ESM output breaks CommonJS deps (e.g. bcryptjs) that call require()
  // at runtime ("Dynamic require of X is not supported"). Provide a real
  // require() in the ESM scope via createRequire.
  banner:
    "import { createRequire as topLevelCreateRequire } from 'module'; const require = topLevelCreateRequire(import.meta.url);",
  esbuildArgs: {
    "--tree-shaking": "true",
    "--platform": "node",
  },
};

export class Api extends Construct {
  public readonly authApiEndpoint: string;
  public readonly graphQlApiEndpoint: string;
  public readonly graphQlRealtimeEndpoint: string;

  constructor(scope: Construct, id: string, props: ApiProps) {
    super(scope, id);

    const { region, account } = cdk.Stack.of(this);

    const usersTableArn = `arn:aws:dynamodb:${region}:${account}:table/${props.usersTableName}`;
    const conversationsTableArn = `arn:aws:dynamodb:${region}:${account}:table/${props.conversationsTableName}`;
    const messagesTableArn = `arn:aws:dynamodb:${region}:${account}:table/${props.messagesTableName}`;
    const jwtParamArn = `arn:aws:ssm:${region}:${account}:parameter${props.jwtSecretParameterName}`;

    const jwtAuthorizerFunction = new nodejs.NodejsFunction(this, "JwtAuthorizerFunction", {
      functionName: "P2PChat-JwtAuthorizer",
      entry: path.join(__dirname, "../..", "src/lambdas/jwt-authorizer/handler.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      timeout: cdk.Duration.seconds(10),
      memorySize: 128,
      bundling: lambdaBundling,
      environment: {
        JWT_SECRET_PARAM: props.jwtSecretParameterName,
      },
      tracing: Tracing.ACTIVE,
    });

    jwtAuthorizerFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ssm:GetParameter"],
        resources: [jwtParamArn],
      })
    );

    const graphQlApi = new appsync.GraphqlApi(this, "GraphQLApi", {
      name: "P2PChat-GraphQLApi",
      definition: appsync.Definition.fromFile(
        path.join(__dirname, "..", "schema", "schema.graphql")
      ),
      authorizationConfig: {
        defaultAuthorization: {
          authorizationType: appsync.AuthorizationType.LAMBDA,
          lambdaAuthorizerConfig: {
            handler: jwtAuthorizerFunction,
            resultsCacheTtl: cdk.Duration.minutes(5),
          },
        },
        additionalAuthorizationModes: [
          {
            authorizationType: appsync.AuthorizationType.IAM,
          },
        ],
      },
      xrayEnabled: true,
    });

    const authHandlerFunction = new nodejs.NodejsFunction(this, "AuthHandlerFunction", {
      functionName: "P2PChat-AuthHandler",
      entry: path.join(__dirname, "../..", "src/lambdas/auth-handler/handler.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      timeout: cdk.Duration.seconds(15),
      memorySize: 256,
      bundling: lambdaBundling,
      environment: {
        USERS_TABLE: props.usersTableName,
        JWT_SECRET_PARAM: props.jwtSecretParameterName,
      },
      tracing: Tracing.ACTIVE,
    });

    authHandlerFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ssm:GetParameter"],
        resources: [jwtParamArn],
      })
    );
    authHandlerFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:Query", "dynamodb:UpdateItem", "dynamodb:Scan"],
        resources: [usersTableArn, `${usersTableArn}/index/*`],
      })
    );

    const p2pUserManagerFunction = new nodejs.NodejsFunction(this, "P2PUserManagerFunction", {
      functionName: "P2PChat-UserManager",
      entry: path.join(__dirname, "../..", "src/lambdas/p2p-user-manager/handler.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      timeout: cdk.Duration.seconds(30),
      memorySize: 256,
      bundling: lambdaBundling,
      environment: {
        USERS_TABLE: props.usersTableName,
        CONVERSATIONS_TABLE: props.conversationsTableName,
        MESSAGES_TABLE: props.messagesTableName,
        GRAPHQL_API_ENDPOINT: graphQlApi.graphqlUrl,
        JWT_SECRET_PARAM: props.jwtSecretParameterName,
      },
      tracing: Tracing.ACTIVE,
    });

    const p2pMessageRouterFunction = new nodejs.NodejsFunction(this, "P2PMessageRouterFunction", {
      functionName: "P2PChat-MessageRouter",
      entry: path.join(__dirname, "../..", "src/lambdas/p2p-message-router/handler.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      timeout: cdk.Duration.seconds(30),
      memorySize: 256,
      bundling: lambdaBundling,
      environment: {
        USERS_TABLE: props.usersTableName,
        CONVERSATIONS_TABLE: props.conversationsTableName,
        MESSAGES_TABLE: props.messagesTableName,
        GRAPHQL_API_ENDPOINT: graphQlApi.graphqlUrl,
        JWT_SECRET_PARAM: props.jwtSecretParameterName,
      },
      tracing: Tracing.ACTIVE,
    });

    const ddbReadTables = [usersTableArn, conversationsTableArn, messagesTableArn];
    const ddbIndexArns = ddbReadTables.map((t) => `${t}/index/*`);

    p2pUserManagerFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem", "dynamodb:Scan"],
        resources: [...ddbReadTables, ...ddbIndexArns],
      })
    );

    p2pMessageRouterFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:Query"],
        resources: [
          conversationsTableArn,
          `${conversationsTableArn}/index/*`,
          messagesTableArn,
          usersTableArn,
        ],
      })
    );

    const appsyncMutationResources = [
      `${graphQlApi.arn}/types/Mutation/fields/deliverMessage`,
      `${graphQlApi.arn}/types/Mutation/fields/updateMessageStatus`,
    ];

    p2pMessageRouterFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["appsync:GraphQL"],
        resources: appsyncMutationResources,
      })
    );

    graphQlApi.grantMutation(p2pMessageRouterFunction);

    const userManagerDs = graphQlApi.addLambdaDataSource(
      "P2PUserManagerDataSource",
      p2pUserManagerFunction
    );
    const messageRouterDs = graphQlApi.addLambdaDataSource(
      "P2PMessageRouterDataSource",
      p2pMessageRouterFunction
    );

    const queryFields = ["getMe", "getConversations", "getMessages", "searchUsers"];
    for (const field of queryFields) {
      userManagerDs.createResolver(`${field}Resolver`, {
        typeName: "Query",
        fieldName: field,
      });
    }

    userManagerDs.createResolver("createConversationResolver", {
      typeName: "Mutation",
      fieldName: "createConversation",
    });

    const routerMutations = ["sendMessage", "markAsRead", "updatePresence"];
    for (const field of routerMutations) {
      messageRouterDs.createResolver(`${field}Resolver`, {
        typeName: "Mutation",
        fieldName: field,
      });
    }

    const noneDs = graphQlApi.addNoneDataSource("InternalMutationDataSource");

    noneDs.createResolver("DeliverMessageResolver", {
      typeName: "Mutation",
      fieldName: "deliverMessage",
      requestMappingTemplate: appsync.MappingTemplate.fromString(
        '{"version": "2018-05-29", "payload": $util.toJson($ctx.args.message)}'
      ),
      responseMappingTemplate: appsync.MappingTemplate.fromString(
        "$util.toJson($ctx.args.message)"
      ),
    });

    noneDs.createResolver("UpdateMessageStatusResolver", {
      typeName: "Mutation",
      fieldName: "updateMessageStatus",
      requestMappingTemplate: appsync.MappingTemplate.fromString(
        `{
  "version": "2018-05-29",
  "payload": {
    "messageId": $util.toJson($ctx.args.messageId),
    "conversationId": $util.toJson($ctx.args.conversationId),
    "status": $util.toJson($ctx.args.status),
    "senderId": "",
    "senderName": "",
    "content": "",
    "type": "text",
    "timestamp": $util.toJson($util.time.nowISO8601()),
    "readBy": []
  }
}`
      ),
      responseMappingTemplate: appsync.MappingTemplate.fromString(
        `$util.toJson({
  "messageId": $ctx.args.messageId,
  "conversationId": $ctx.args.conversationId,
  "status": $ctx.args.status,
  "senderId": "",
  "senderName": "",
  "content": "",
  "type": "text",
  "timestamp": $util.time.nowISO8601(),
  "readBy": []
})`
      ),
    });

    const restApiLogGroup = new logs.LogGroup(this, "RestApiLogGroup", {
      logGroupName: "P2PChat-RestApiLogGroup",
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    const restApi = new apigateway.RestApi(this, "RestApi", {
      restApiName: "P2PChat-RestApi",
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
        accessLogDestination: new apigateway.LogGroupLogDestination(restApiLogGroup),
        accessLogFormat: apigateway.AccessLogFormat.jsonWithStandardFields(),
        loggingLevel: apigateway.MethodLoggingLevel.INFO,
        dataTraceEnabled: true,
        tracingEnabled: true,
      },
    });

    const authIntegration = new apigateway.LambdaIntegration(authHandlerFunction, {
      proxy: true,
    });

    const authResource = restApi.root.addResource("auth");
    authResource.addResource("register").addMethod("POST", authIntegration);
    authResource.addResource("login").addMethod("POST", authIntegration);

    const webAcl = new wafv2.CfnWebACL(this, "P2PChat-ApiGatewayWAF", {
      defaultAction: { allow: {} },
      scope: "REGIONAL",
      visibilityConfig: {
        cloudWatchMetricsEnabled: true,
        metricName: "P2PChat-ApiGatewayWAF",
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

    new wafv2.CfnWebACLAssociation(this, "WebAclAssociation", {
      resourceArn: restApi.deploymentStage.stageArn,
      webAclArn: webAcl.attrArn,
    });

    this.authApiEndpoint = `${restApi.url}auth`;
    this.graphQlApiEndpoint = graphQlApi.graphqlUrl;
    this.graphQlRealtimeEndpoint = graphQlApi.graphqlUrl.replace(
      "appsync-api",
      "appsync-realtime-api"
    );
  }
}
