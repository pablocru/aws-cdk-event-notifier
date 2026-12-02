import * as assertions from "aws-cdk-lib/assertions";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as cdk from "aws-cdk-lib/core";
import { describe, expect, it } from "vitest";
import {
  BucketEmailNotifier,
  type BucketEmailNotifierProps,
} from "../src/lib/constructs/bucket-email-notifier.construct";

const { Match } = assertions;

function synthesize(props: Partial<BucketEmailNotifierProps> = {}) {
  const app = new cdk.App();
  const stack = new cdk.Stack(app, "TestStack");
  const bucket = new s3.Bucket(stack, "Bucket");

  new BucketEmailNotifier(stack, "Notifier", {
    bucket,
    notificationSender: "notifications@example.com",
    notificationRecipient: "owner@example.com",
    ...props,
  });

  return assertions.Template.fromStack(stack);
}

function sendEmailStatement(template: assertions.Template) {
  for (const policy of Object.values(
    template.findResources("AWS::IAM::Policy"),
  )) {
    const statement = (
      policy.Properties.PolicyDocument.Statement as Array<{
        Action: string;
        Resource: unknown;
      }>
    ).find(({ Action }) => Action === "ses:SendEmail");

    if (statement) {
      return statement;
    }
  }

  throw new Error("no ses:SendEmail statement");
}

function resourceArns(statement: { Resource: unknown }) {
  return Array.isArray(statement.Resource)
    ? statement.Resource
    : [statement.Resource];
}

function notificationConfigurations(template: assertions.Template) {
  const [handler] = Object.values(
    template.findResources("Custom::S3BucketNotifications"),
  );

  return handler.Properties.NotificationConfiguration
    .LambdaFunctionConfigurations as Array<{
    Events: string[];
    LambdaFunctionArn: unknown;
  }>;
}

describe("BucketEmailNotifier", () => {
  it("verifies the sender and the recipient when they differ", () => {
    const template = synthesize();

    template.resourceCountIs("AWS::SES::EmailIdentity", 2);
    template.hasResourceProperties("AWS::SES::EmailIdentity", {
      EmailIdentity: "notifications@example.com",
    });
    template.hasResourceProperties("AWS::SES::EmailIdentity", {
      EmailIdentity: "owner@example.com",
    });
  });

  it("verifies a single identity when the addresses match", () => {
    synthesize({
      notificationRecipient: "notifications@example.com",
    }).resourceCountIs("AWS::SES::EmailIdentity", 1);
  });

  it("deploys one arm64 Node.js 24 function with the addresses", () => {
    const template = synthesize();

    expect(
      Object.keys(
        template.findResources("AWS::Lambda::Function", {
          Properties: { Runtime: "nodejs24.x" },
        }),
      ),
    ).toHaveLength(1);
    template.hasResourceProperties("AWS::Lambda::Function", {
      Runtime: "nodejs24.x",
      Architectures: ["arm64"],
      Environment: {
        Variables: Match.exact({
          NOTIFICATION_SENDER: "notifications@example.com",
          NOTIFICATION_RECIPIENT: "owner@example.com",
        }),
      },
    });
  });

  it("allows sending only from the sender to the recipient", () => {
    const template = synthesize();

    template.hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: {
        Statement: [
          {
            Action: "ses:SendEmail",
            Effect: "Allow",
            Condition: {
              StringEquals: { "ses:FromAddress": "notifications@example.com" },
              "ForAllValues:StringEquals": {
                "ses:Recipients": ["owner@example.com"],
              },
              Null: { "ses:Recipients": "false" },
            },
          },
        ],
      },
    });
    expect(resourceArns(sendEmailStatement(template))).toHaveLength(2);
  });

  it("allows sending from a single identity when the addresses match", () => {
    const template = synthesize({
      notificationRecipient: "notifications@example.com",
    });

    expect(resourceArns(sendEmailStatement(template))).toHaveLength(1);
  });

  it("subscribes the function to created and removed objects", () => {
    const template = synthesize();
    const configurations = notificationConfigurations(template);

    expect(configurations.map(({ Events }) => Events)).toEqual([
      ["s3:ObjectCreated:*"],
      ["s3:ObjectRemoved:*"],
    ]);
    expect(configurations[0].LambdaFunctionArn).toEqual(
      configurations[1].LambdaFunctionArn,
    );
    template.resourceCountIs("AWS::Lambda::Permission", 1);
  });

  it.each(["notificationSender", "notificationRecipient"])(
    "rejects an invalid %s",
    (name) => {
      expect(() => synthesize({ [name]: "not-an-address" })).toThrow(
        `${name} must be a valid email address`,
      );
    },
  );
});
