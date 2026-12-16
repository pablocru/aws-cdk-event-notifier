import * as assertions from "aws-cdk-lib/assertions";
import * as cdk from "aws-cdk-lib/core";
import { describe, it } from "vitest";
import {
  EventNotifierStack,
  type EventNotifierStackProps,
} from "../../../src/lib/stacks/event-notifier.stack";

const STACK_PROPS: EventNotifierStackProps = {
  sender: "notifications@example.com",
  recipientList: ["owner@example.com"],
};

const templates = new Map<string, assertions.Template>();

function synthesize(props: EventNotifierStackProps = STACK_PROPS) {
  const key = JSON.stringify(props);
  const cached = templates.get(key);
  if (cached) {
    return cached;
  }

  const app = new cdk.App();
  const template = assertions.Template.fromStack(
    new EventNotifierStack(app, "TestStack", props),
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
          NOTIFICATION_RECIPIENT_CSV: "owner@example.com",
          NOTIFICATION_TEMPLATE_NAME: "TestStack-bucket-events",
        },
      },
    });
  });

  it("verifies two identities when the sender is also a recipient", () => {
    const template = synthesize({
      sender: "notification-sender@example.com",
      recipientList: [
        "notification-sender@example.com",
        "notification-recipient@example.com",
      ],
    });

    template.resourceCountIs("AWS::SES::EmailIdentity", 2);
    template.resourceCountIs("AWS::SES::Template", 1);
  });
});
