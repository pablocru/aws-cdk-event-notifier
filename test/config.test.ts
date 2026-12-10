import * as cdk from "aws-cdk-lib/core";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/bin/config";
import {
  INVALID_EMAIL_ADDRESSES,
  VALID_EMAIL_ADDRESSES,
} from "./email-addresses";

const CONTEXT: Record<string, unknown> = {
  notificationSender: "notifications@example.com",
  notificationRecipientCsv: "owner@example.com,second@example.com",
};

const SENDER_ERROR = "notificationSender must be a valid email address";
const LIST_ERROR = "notificationRecipientCsv must be a list of email addresses";

function load(context: Record<string, unknown> = CONTEXT) {
  return loadConfig(new cdk.App({ context }));
}

describe("loadConfig", () => {
  it("reads the notification settings from the context", () => {
    expect(load()).toEqual({
      emailNotify: {
        sender: "notifications@example.com",
        recipientList: ["owner@example.com", "second@example.com"],
      },
    });
  });

  it.each([
    ["notificationSender", SENDER_ERROR],
    ["notificationRecipientCsv", LIST_ERROR],
  ])("rejects a missing %s", (name, message) => {
    const context: Record<string, unknown> = { ...CONTEXT };
    delete context[name];

    expect(() => load(context)).toThrow(message);
  });

  it.each(VALID_EMAIL_ADDRESSES)("accepts the sender %s", (sender) => {
    expect(
      load({ ...CONTEXT, notificationSender: sender }).emailNotify.sender,
    ).toBe(sender);
  });

  it.each([...INVALID_EMAIL_ADDRESSES, true, null])(
    "rejects the sender %s",
    (sender) => {
      expect(() => load({ ...CONTEXT, notificationSender: sender })).toThrow(
        SENDER_ERROR,
      );
    },
  );

  it.each(VALID_EMAIL_ADDRESSES)("accepts the recipient %s", (recipient) => {
    expect(
      load({ ...CONTEXT, notificationRecipientCsv: recipient }).emailNotify
        .recipientList,
    ).toEqual([recipient]);
  });

  it.each(INVALID_EMAIL_ADDRESSES)("rejects the recipient %s", (recipient) => {
    expect(() =>
      load({ ...CONTEXT, notificationRecipientCsv: recipient }),
    ).toThrow("notificationRecipientCsv[0] must be a valid email address");
  });

  it("rejects a blank entry between recipients", () => {
    expect(() =>
      load({
        ...CONTEXT,
        notificationRecipientCsv: "owner@example.com,,second@example.com",
      }),
    ).toThrow("notificationRecipientCsv[1] must be a valid email address");
  });

  it.each([[true], [["owner@example.com"]]])(
    "rejects %s as the recipient CSV",
    (value) => {
      expect(() =>
        load({ ...CONTEXT, notificationRecipientCsv: value }),
      ).toThrow(LIST_ERROR);
    },
  );

  it.each([
    ["owner@example.com,owner@example.com", 1, 0],
    ["owner@example.com,second@example.com,second@example.com", 2, 1],
    ["owner@example.com,second@example.com,owner@example.com", 2, 0],
    [" owner@example.com , second@example.com , owner@example.com ", 2, 0],
  ])("rejects the repeated recipient in %s", (csv, index, first) => {
    expect(() => load({ ...CONTEXT, notificationRecipientCsv: csv })).toThrow(
      `notificationRecipientCsv[${index}] repeats notificationRecipientCsv[${first}]`,
    );
  });

  it("trims the recipient addresses", () => {
    expect(
      load({
        ...CONTEXT,
        notificationRecipientCsv: " owner@example.com, second@example.com ",
      }).emailNotify.recipientList,
    ).toEqual(["owner@example.com", "second@example.com"]);
  });
});
