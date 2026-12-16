import * as assertions from "aws-cdk-lib/assertions";
import * as cdk from "aws-cdk-lib/core";
import { describe, expect, it } from "vitest";
import { loadConfig, type TagConfig } from "../../src/lib/config";
import { EventNotifierStack } from "../../src/lib/stacks/event-notifier.stack";
import { buildTags, tagApp } from "../../src/lib/tagging";

const CONTEXT = {
  "@aws-cdk/core:explicitStackTags": true,
  environment: "dev",
  notificationSender: "notifications@example.com",
  notificationRecipientCsv: "owner@example.com",
};

const TAG_CONFIG: TagConfig = {
  environment: "dev",
  packageName: "aws-cdk-event-notifier",
  repository: "github.com/owner/name",
};

const TAGGED_RESOURCE_TYPES = [
  "AWS::S3::Bucket",
  "AWS::SES::EmailIdentity",
  "AWS::SES::Template",
];

const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/;
const LOWER_KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REPOSITORY_SLUG = /^[a-z0-9.-]+(?:\/[a-z0-9._-]+)+$/;

function synthesize() {
  const app = new cdk.App({ context: CONTEXT });
  const { emailNotify, tagConfig } = loadConfig(app);

  tagApp(app, tagConfig);

  const template = assertions.Template.fromStack(
    new EventNotifierStack(app, "TestStack", {
      sender: emailNotify.sender,
      recipientList: emailNotify.recipientList,
    }),
  );

  return { tags: buildTags(tagConfig), template };
}

describe("buildTags", () => {
  it("builds the tag map from the tag configuration", () => {
    expect(buildTags(TAG_CONFIG)).toEqual({
      CostCenter: "cc-aws-cdk-event-notifier-dev",
      Environment: "dev",
      Repository: "github.com/owner/name",
    });
  });

  it("uses PascalCase keys and lower-kebab-case values", () => {
    const tags = buildTags(TAG_CONFIG);

    expect(Object.keys(tags)).toEqual([
      "CostCenter",
      "Environment",
      "Repository",
    ]);

    for (const [key, value] of Object.entries(tags)) {
      expect(key).toMatch(PASCAL_CASE);
      expect(value).toMatch(
        key === "Repository" ? REPOSITORY_SLUG : LOWER_KEBAB,
      );
    }
  });
});

describe("tagApp", () => {
  it("tags the resources the stack owns", () => {
    const { tags, template } = synthesize();
    const expected = Object.entries(tags).map(([Key, Value]) => ({
      Key,
      Value,
    }));

    for (const type of TAGGED_RESOURCE_TYPES) {
      const resources = template.findResources(type);
      expect(Object.keys(resources).length).toBeGreaterThan(0);

      for (const resource of Object.values(resources)) {
        expect(resource.Properties?.Tags).toEqual(
          expect.arrayContaining(expected),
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

    expect(notifier?.Properties?.Tags).toEqual(
      expect.arrayContaining(expected),
    );

    const roleId = notifier?.Properties?.Role?.["Fn::GetAtt"]?.[0];
    if (roleId === undefined) {
      throw new Error("the notifier function has no role");
    }

    expect(template.toJSON().Resources[roleId].Properties?.Tags).toEqual(
      expect.arrayContaining(expected),
    );
  });
});
