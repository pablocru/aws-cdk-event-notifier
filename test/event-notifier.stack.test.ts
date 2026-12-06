import * as assertions from "aws-cdk-lib/assertions";
import * as cdk from "aws-cdk-lib/core";
import { describe, expect, it } from "vitest";
import { EventNotifierStack } from "../src/lib/stacks/event-notifier.stack";

const CONTEXT = {
  notificationSender: "notifications@example.com",
  notificationRecipient: "owner@example.com",
};

const templates = new Map<string, assertions.Template>();

function synthesize(context: Record<string, string> = CONTEXT) {
  const key = JSON.stringify(context);
  const cached = templates.get(key);
  if (cached) {
    return cached;
  }

  const app = new cdk.App({ context });
  const template = assertions.Template.fromStack(
    new EventNotifierStack(app, "TestStack"),
  );
  templates.set(key, template);

  return template;
}

describe("EventNotifierStack", () => {
  it("creates a single bucket", () => {
    synthesize().resourceCountIs("AWS::S3::Bucket", 1);
  });

  it("blocks all public access", () => {
    synthesize().hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });
  });

  it("encrypts objects with S3-managed keys", () => {
    synthesize().hasResourceProperties("AWS::S3::Bucket", {
      BucketEncryption: {
        ServerSideEncryptionConfiguration: [
          { ServerSideEncryptionByDefault: { SSEAlgorithm: "AES256" } },
        ],
      },
    });
  });

  it("denies requests that do not use TLS", () => {
    synthesize().hasResourceProperties("AWS::S3::BucketPolicy", {
      PolicyDocument: {
        Statement: assertions.Match.arrayWith([
          assertions.Match.objectLike({
            Effect: "Deny",
            Condition: { Bool: { "aws:SecureTransport": "false" } },
          }),
        ]),
      },
    });
  });

  it("can be destroyed with its objects", () => {
    const template = synthesize();
    template.hasResource("AWS::S3::Bucket", {
      DeletionPolicy: "Delete",
      UpdateReplacePolicy: "Delete",
    });
    template.resourceCountIs("Custom::S3AutoDeleteObjects", 1);
  });

  it("lets CloudFormation generate a globally unique name", () => {
    synthesize().hasResourceProperties("AWS::S3::Bucket", {
      BucketName: assertions.Match.absent(),
    });
  });

  it("notifies the bucket events by email", () => {
    const template = synthesize();

    template.resourceCountIs("AWS::SES::EmailIdentity", 2);
    template.resourceCountIs("AWS::SES::Template", 1);
    template.resourceCountIs("AWS::Lambda::Permission", 1);
    template.hasResourceProperties("AWS::Lambda::Function", {
      Environment: {
        Variables: {
          NOTIFICATION_SENDER: "notifications@example.com",
          NOTIFICATION_RECIPIENT: "owner@example.com",
          NOTIFICATION_TEMPLATE_NAME: "TestStack-bucket-events",
        },
      },
    });
  });

  it("reads the addresses from the CDK context", () => {
    synthesize({
      ...CONTEXT,
      notificationSender: "other@example.com",
    }).hasResourceProperties("AWS::Lambda::Function", {
      Environment: {
        Variables: {
          NOTIFICATION_SENDER: "other@example.com",
          NOTIFICATION_RECIPIENT: "owner@example.com",
        },
      },
    });
  });

  it("fails when the context has no addresses", () => {
    expect(() => synthesize({})).toThrow(
      "notificationSender must be a valid email address",
    );
  });
});
