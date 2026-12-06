import * as assertions from "aws-cdk-lib/assertions";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as cdk from "aws-cdk-lib/core";
import { describe, expect, it } from "vitest";
import {
  BucketEmailNotifier,
  type BucketEmailNotifierProps,
} from "../src/lib/constructs/bucket-email-notifier.construct";

const { Match } = assertions;

const TEMPLATE_NAME = "TestStack-bucket-events";

interface Statement {
  Action: string | string[];
  Effect: string;
  Resource: unknown;
  Condition?: unknown;
}

function synthesize(
  props: Partial<BucketEmailNotifierProps> = {},
  stackId = "TestStack",
) {
  const app = new cdk.App();
  const stack = new cdk.Stack(app, stackId);
  const bucket = new s3.Bucket(stack, "Bucket");

  new BucketEmailNotifier(stack, "Notifier", {
    bucket,
    notificationSender: "notifications@example.com",
    notificationRecipient: "owner@example.com",
    ...props,
  });

  return assertions.Template.fromStack(stack);
}

function policyStatements(template: assertions.Template): Statement[] {
  return Object.values(template.findResources("AWS::IAM::Policy")).flatMap(
    (policy) => policy.Properties.PolicyDocument.Statement as Statement[],
  );
}

function statementFor(template: assertions.Template, action: string) {
  const statement = policyStatements(template).find(({ Action }) =>
    Array.isArray(Action) ? Action.includes(action) : Action === action,
  );

  if (!statement) {
    throw new Error(`no ${action} statement`);
  }

  return statement;
}

function resourceArns(statement: Statement) {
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

  it("deploys one arm64 Node.js 24 function with the addresses and the template", () => {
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
          NOTIFICATION_TEMPLATE_NAME: TEMPLATE_NAME,
        }),
      },
    });
  });

  it("creates the template with the subject, the HTML part and the text part", () => {
    const template = synthesize();

    template.resourceCountIs("AWS::SES::Template", 1);
    template.hasResourceProperties("AWS::SES::Template", {
      Template: {
        TemplateName: TEMPLATE_NAME,
        SubjectPart: "S3 {{event.name}}: {{object.key}}",
        HtmlPart: Match.stringLikeRegexp("<h1"),
        TextPart: [
          "S3 bucket event: {{event.name}}",
          "Object: {{object.key}}",
          "Bucket: {{bucket.name}}",
          "Time: {{event.time}}",
          "Size: {{object.size}}",
          "",
        ].join("\n"),
      },
    });
  });

  it("escapes the object key in the HTML part", () => {
    synthesize().hasResourceProperties("AWS::SES::Template", {
      Template: {
        HtmlPart: Match.stringLikeRegexp("\\{\\{object\\.keyHtml\\}\\}"),
      },
    });
  });

  it("rejects a stack name that pushes the template name past the SES limit", () => {
    expect(() => synthesize({}, "A".repeat(60))).toThrow(
      "templateName must be a valid SES template name",
    );
  });

  it("allows sending the template only from the sender to the recipient", () => {
    const statement = statementFor(synthesize(), "ses:SendTemplatedEmail");

    expect(statement.Effect).toBe("Allow");
    expect(statement.Condition).toEqual({
      StringEquals: { "ses:FromAddress": "notifications@example.com" },
      "ForAllValues:StringEquals": {
        "ses:Recipients": ["owner@example.com"],
      },
      Null: { "ses:Recipients": "false" },
    });

    const arns = resourceArns(statement);
    expect(arns).toHaveLength(3);
    expect(JSON.stringify(arns)).toContain(`template/${TEMPLATE_NAME}`);
  });

  it("allows sending from a single identity when the addresses match", () => {
    const statement = statementFor(
      synthesize({ notificationRecipient: "notifications@example.com" }),
      "ses:SendTemplatedEmail",
    );

    expect(resourceArns(statement)).toHaveLength(2);
  });

  it("denies the plain and the raw send actions", () => {
    const statement = statementFor(synthesize(), "ses:SendEmail");

    expect(statement.Effect).toBe("Deny");
    expect(statement.Action).toEqual(["ses:SendEmail", "ses:SendRawEmail"]);
    expect(statement.Resource).toBe("*");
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
