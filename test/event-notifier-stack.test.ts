import * as assertions from "aws-cdk-lib/assertions";
import * as cdk from "aws-cdk-lib/core";
import { describe, it } from "vitest";
import { EventNotifierStack } from "../src/lib/event-notifier-stack.js";

function synthesize() {
  const app = new cdk.App();
  return assertions.Template.fromStack(
    new EventNotifierStack(app, "TestStack"),
  );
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
});
