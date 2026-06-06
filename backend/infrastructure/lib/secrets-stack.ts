import * as cdk from "aws-cdk-lib";
import * as ssm from "aws-cdk-lib/aws-ssm";
import { Construct } from "constructs";

export class Secrets extends Construct {
  public readonly jwtSecretParameterName: string;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    this.jwtSecretParameterName = "/P2PChat/JwtSecret";

    // CloudFormation early validation only allows String / StringList (not SecureString).
    const jwtSecretParameter = new ssm.StringParameter(this, "JwtSecretParameter", {
      parameterName: this.jwtSecretParameterName,
      stringValue: "CHANGE_ME_RUN_set-jwt-secret_script",
      description:
        "JWT signing secret (String). Overwrite after deploy with scripts/set-jwt-secret.bash",
    });

    jwtSecretParameter.applyRemovalPolicy(cdk.RemovalPolicy.DESTROY);
  }
}
