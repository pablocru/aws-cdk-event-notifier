import * as assertions from "aws-cdk-lib/assertions";
import * as cdk from "aws-cdk-lib/core";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/lib/config";
import { EventNotifierStack } from "../../src/lib/stacks/event-notifier.stack";
import { tagApp } from "../../src/lib/tagging";

const CONTEXT = {
  "@aws-cdk/aws-lambda:useCdkManagedLogGroup": true,
  "@aws-cdk/core:explicitStackTags": true,
  environment: "dev",
  notificationSender: "notifications@example.com",
  notificationRecipientCsv: "owner@example.com",
};

const EXPECTED_TAGS = [
  { Key: "CostCenter", Value: "cc-aws-cdk-event-notifier-dev" },
  { Key: "Environment", Value: "dev" },
  { Key: "Repository", Value: "github.com/pablocru/aws-cdk-event-notifier" },
];

function synthesize() {
  const app = new cdk.App({ context: CONTEXT });
  const { emailNotify, tagConfig } = loadConfig(app);

  tagApp(app, tagConfig);

  return assertions.Template.fromStack(
    new EventNotifierStack(app, "TestStack", {
      sender: emailNotify.sender,
      recipientList: emailNotify.recipientList,
    }),
  );
}

describe("tagApp", () => {
  it("tags the resources the stack owns", () => {
    const template = synthesize();

    for (const type of [
      "AWS::S3::Bucket",
      "AWS::SES::EmailIdentity",
      "AWS::SES::Template",
      "AWS::Logs::LogGroup",
    ]) {
      const resources = Object.values(template.findResources(type));
      expect(resources.length).toBeGreaterThan(0);

      for (const resource of resources) {
        expect(resource.Properties?.Tags).toEqual(
          expect.arrayContaining(EXPECTED_TAGS),
        );
      }
    }

    // The custom-resource provider framework creates its own role and function
    // outside the app tags, so the notifier is the function that carries the
    // notification environment.
    const notifier = Object.values(
      template.findResources("AWS::Lambda::Function"),
    ).find(
      (resource) =>
        resource.Properties?.Environment?.Variables?.NOTIFICATION_SENDER !==
        undefined,
    );

    if (notifier === undefined) {
      throw new Error("the notifier function is missing");
    }

    expect(notifier.Properties?.Tags).toEqual(
      expect.arrayContaining(EXPECTED_TAGS),
    );

    const roleId = notifier.Properties?.Role?.["Fn::GetAtt"]?.[0];
    if (roleId === undefined) {
      throw new Error("the notifier function has no role");
    }

    expect(template.toJSON().Resources[roleId].Properties?.Tags).toEqual(
      expect.arrayContaining(EXPECTED_TAGS),
    );
  });
});
