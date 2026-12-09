import * as cdk from "aws-cdk-lib/core";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/bin/config";

const CONTEXT: Record<string, unknown> = {
  notificationSender: "notifications@example.com",
  notificationRecipient: "owner@example.com",
};

function load(context: Record<string, unknown> = CONTEXT) {
  return loadConfig(new cdk.App({ context }));
}

describe("loadConfig", () => {
  it("reads the notification settings from the context", () => {
    expect(load()).toEqual({
      emailNotify: {
        sender: "notifications@example.com",
        recipient: "owner@example.com",
      },
    });
  });

  it.each(["notificationSender", "notificationRecipient"])(
    "rejects a missing %s",
    (name) => {
      const context: Record<string, unknown> = { ...CONTEXT };
      delete context[name];

      expect(() => load(context)).toThrow(
        `${name} must be a valid email address`,
      );
    },
  );

  it("rejects an invalid address", () => {
    expect(() =>
      load({ ...CONTEXT, notificationSender: "not-an-address" }),
    ).toThrow("notificationSender must be a valid email address");
  });

  it.each(["notificationSender", "notificationRecipient"])(
    "rejects a non-string %s",
    (name) => {
      expect(() => load({ ...CONTEXT, [name]: true })).toThrow(
        `${name} must be a valid email address`,
      );
    },
  );

  it("rejects a list of addresses in the single-recipient config", () => {
    expect(() =>
      load({ ...CONTEXT, notificationRecipient: ["owner@example.com"] }),
    ).toThrow("notificationRecipient must be a valid email address");
  });
});
