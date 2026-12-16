import * as cdk from "aws-cdk-lib/core";
import { describe, expect, it } from "vitest";
import packageJson from "../../package.json";
import { loadConfig, parseRepository } from "../../src/lib/config";
import {
  INVALID_EMAIL_ADDRESSES,
  VALID_EMAIL_ADDRESSES,
} from "../email-addresses";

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
        packageName: packageJson.name,
        repository: parseRepository(packageJson.repository.url),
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

describe("parseRepository", () => {
  it.each([
    ["https://github.com/owner/name.git", "github.com/owner/name"],
    ["git+https://github.com/owner/name.git", "github.com/owner/name"],
    [
      "https://gitlab.com/group/subgroup/name",
      "gitlab.com/group/subgroup/name",
    ],
  ])("turns %s into %s", (url, expected) => {
    expect(parseRepository(url)).toBe(expected);
  });
});
