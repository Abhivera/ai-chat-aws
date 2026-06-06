import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import { Duration } from "aws-cdk-lib/core";
import { Construct } from "constructs";

export interface LambdaMonitorTarget {
  /** Stable construct id suffix (must not contain tokens) */
  id: string;
  /** Physical Lambda function name for CloudWatch dimensions */
  functionName: string;
}

interface ObservabilityProps {
  lambdaFunctions: LambdaMonitorTarget[];
}

export class Observability extends Construct {
  constructor(scope: Construct, id: string, props: ObservabilityProps) {
    super(scope, id);

    const dashboard = new cloudwatch.Dashboard(this, "Monitoring", {
      dashboardName: "P2PChat-Monitoring",
    });

    const METRIC_PERIOD = Duration.minutes(5);

    const errorMetrics = props.lambdaFunctions.map(
      (fn) =>
        new cloudwatch.Metric({
          namespace: "AWS/Lambda",
          metricName: "Errors",
          dimensionsMap: { FunctionName: fn.functionName },
          statistic: "Sum",
          period: METRIC_PERIOD,
        })
    );

    if (errorMetrics.length > 0) {
      dashboard.addWidgets(
        new cloudwatch.GraphWidget({
          title: "Lambda Errors",
          left: errorMetrics,
          width: 12,
        })
      );
    }

    for (const fn of props.lambdaFunctions) {
      const errors = new cloudwatch.Metric({
        namespace: "AWS/Lambda",
        metricName: "Errors",
        dimensionsMap: { FunctionName: fn.functionName },
        statistic: "Sum",
        period: METRIC_PERIOD,
      });

      new cloudwatch.Alarm(this, `${fn.id}ErrorAlarm`, {
        alarmName: `P2PChat-${fn.functionName}-Errors`,
        metric: errors,
        threshold: 5,
        evaluationPeriods: 2,
        comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      });
    }
  }
}
