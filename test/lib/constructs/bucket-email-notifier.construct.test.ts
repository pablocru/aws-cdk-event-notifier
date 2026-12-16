import * as assertions from "aws-cdk-lib/assertions";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as cdk from "aws-cdk-lib/core";
import { describe, expect, it } from "vitest";
import {
  BucketEmailNotifier,
  type BucketEmailNotifierProps,
} from "../../../src/lib/constructs/bucket-email-notifier.construct";
import { INVALID_EMAIL_ADDRESSES } from "../../email-addresses";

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
    sender: "notifications@example.com",
    recipientList: ["owner@example.com"],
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
  it("verifies the sender and every recipient when they differ", () => {
    const template = synthesize({
      recipientList: ["owner@example.com", "second@example.com"],
    });

    template.resourceCountIs("AWS::SES::EmailIdentity", 3);
    for (const address of [
      "notifications@example.com",
      "owner@example.com",
      "second@example.com",
    ]) {
      template.hasResourceProperties("AWS::SES::EmailIdentity", {
        EmailIdentity: address,
      });
    }
  });

  it("verifies a single identity when every address matches the sender", () => {
    synthesize({
      recipientList: ["notifications@example.com"],
    }).resourceCountIs("AWS::SES::EmailIdentity", 1);
  });

  it("verifies two identities when the sender is also a recipient", () => {
    synthesize({
      recipientList: ["notifications@example.com", "owner@example.com"],
    }).resourceCountIs("AWS::SES::EmailIdentity", 2);
  });

  it("rejects a recipient repeated next to itself", () => {
    expect(() =>
      synthesize({
        recipientList: ["owner@example.com", "owner@example.com"],
      }),
    ).toThrow("recipientList[1] repeats recipientList[0]");
  });

  it("rejects a recipient repeated at the end", () => {
    expect(() =>
      synthesize({
        recipientList: [
          "owner@example.com",
          "second@example.com",
          "owner@example.com",
        ],
      }),
    ).toThrow("recipientList[2] repeats recipientList[0]");
  });

  it("rejects a recipient repeated before another", () => {
    expect(() =>
      synthesize({
        recipientList: [
          "owner@example.com",
          "second@example.com",
          "second@example.com",
        ],
      }),
    ).toThrow("recipientList[2] repeats recipientList[1]");
  });

  it("keeps the recipient identities stable when the list changes order", () => {
    const ids = (recipientList: string[]) =>
      Object.keys(
        synthesize({ recipientList }).findResources("AWS::SES::EmailIdentity"),
      ).sort();

    expect(ids(["owner@example.com", "second@example.com"])).toEqual(
      ids(["second@example.com", "owner@example.com"]),
    );
  });

  it("deploys one arm64 Node.js 24 function with the addresses and the template", () => {
    const template = synthesize({
      recipientList: ["owner@example.com", "second@example.com"],
    });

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
          NOTIFICATION_RECIPIENT_CSV: "owner@example.com,second@example.com",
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

  it.each(INVALID_EMAIL_ADDRESSES)("rejects the sender %s", (sender) => {
    expect(() => synthesize({ sender })).toThrow(
      "sender must be a valid email address",
    );
  });

  it.each(INVALID_EMAIL_ADDRESSES)("rejects the recipient %s", (recipient) => {
    expect(() => synthesize({ recipientList: [recipient] })).toThrow(
      "recipientList[0] must be a valid email address",
    );
  });

  it("rejects an empty recipient list", () => {
    expect(() => synthesize({ recipientList: [] })).toThrow(
      "recipientList must be a list of email addresses",
    );
  });

  it("allows sending the template only from the sender to the recipients", () => {
    const statement = statementFor(
      synthesize({
        recipientList: ["owner@example.com", "second@example.com"],
      }),
      "ses:SendTemplatedEmail",
    );

    expect(statement.Effect).toBe("Allow");
    expect(statement.Condition).toEqual({
      StringEquals: { "ses:FromAddress": "notifications@example.com" },
      "ForAllValues:StringEquals": {
        "ses:Recipients": ["owner@example.com", "second@example.com"],
      },
      Null: { "ses:Recipients": "false" },
    });

    const arns = resourceArns(statement);
    expect(arns).toHaveLength(4);
    expect(JSON.stringify(arns)).toContain(`template/${TEMPLATE_NAME}`);
  });

  it("allows sending from a single identity when the addresses match", () => {
    const statement = statementFor(
      synthesize({ recipientList: ["notifications@example.com"] }),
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
});
