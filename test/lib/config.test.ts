import * as cdk from "aws-cdk-lib/core";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/lib/config";

const CONTEXT: Record<string, unknown> = {
  environment: "dev",
  notificationSender: "notifications@example.com",
  notificationRecipientCsv: "owner@example.com,second@example.com",
};

const SENDER_ERROR = "notificationSender must be a valid email address";
const LIST_ERROR = "notificationRecipientCsv must be a list of email addresses";
const ENVIRONMENT_ERROR = "environment must be one of: dev, prod";

function load(context: Record<string, unknown> = CONTEXT) {
  return loadConfig(new cdk.App({ context }));
}

describe("loadConfig", () => {
  it("reads the notification settings and the tag configuration", () => {
    expect(load()).toEqual({
      emailNotify: {
        sender: "notifications@example.com",
        recipientList: ["owner@example.com", "second@example.com"],
      },
      tagConfig: {
        environment: "dev",
        packageName: "aws-cdk-event-notifier",
        repository: "github.com/pablocru/aws-cdk-event-notifier",
      },
    });
  });

  it.each([
    ["notificationSender", SENDER_ERROR],
    ["notificationRecipientCsv", LIST_ERROR],
    ["environment", ENVIRONMENT_ERROR],
  ])("rejects a missing %s", (name, message) => {
    const context: Record<string, unknown> = { ...CONTEXT };
    delete context[name];

    expect(() => load(context)).toThrow(message);
  });

  it.each([undefined, null, "", "qa", "staging", "DEV"])(
    "rejects the environment %s",
    (environment) => {
      expect(() => load({ ...CONTEXT, environment })).toThrow(
        ENVIRONMENT_ERROR,
      );
    },
  );

  it("accepts a valid sender", () => {
    expect(
      load({ ...CONTEXT, notificationSender: "owner@example.com" }).emailNotify
        .sender,
    ).toBe("owner@example.com");
  });

  it("rejects an invalid sender", () => {
    expect(() =>
      load({ ...CONTEXT, notificationSender: "not-an-email" }),
    ).toThrow(SENDER_ERROR);
  });

  it("accepts a valid recipient CSV", () => {
    expect(
      load({
        ...CONTEXT,
        notificationRecipientCsv: "owner@example.com, second@example.com",
      }).emailNotify.recipientList,
    ).toEqual(["owner@example.com", "second@example.com"]);
  });

  it("rejects an invalid recipient CSV", () => {
    expect(() =>
      load({ ...CONTEXT, notificationRecipientCsv: "not-an-email" }),
    ).toThrow("notificationRecipientCsv[0] must be a valid email address");
  });
});
