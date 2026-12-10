import { describe, expect, it } from "vitest";
import {
  assertEmailAddress,
  assertEmailAddressList,
  isEmailAddress,
  parseEmailAddressCsv,
} from "../src/shared/email";
import {
  INVALID_EMAIL_ADDRESSES,
  NON_STRING_EMAIL_ADDRESSES,
  VALID_EMAIL_ADDRESSES,
} from "./email-addresses";

describe("isEmailAddress", () => {
  it.each(VALID_EMAIL_ADDRESSES)("accepts %s", (value) => {
    expect(isEmailAddress(value)).toBe(true);
  });

  it.each([...INVALID_EMAIL_ADDRESSES, ...NON_STRING_EMAIL_ADDRESSES])(
    "rejects %s",
    (value) => {
      expect(isEmailAddress(value)).toBe(false);
    },
  );
});

describe("assertEmailAddress", () => {
  it.each(VALID_EMAIL_ADDRESSES)("returns %s", (value) => {
    expect(assertEmailAddress(value, "sender")).toBe(value);
  });

  it.each([...INVALID_EMAIL_ADDRESSES, ...NON_STRING_EMAIL_ADDRESSES])(
    "rejects %s",
    (value) => {
      expect(() => assertEmailAddress(value, "sender")).toThrow(
        "sender must be a valid email address",
      );
    },
  );
});

describe("assertEmailAddressList", () => {
  it("returns the addresses", () => {
    expect(
      assertEmailAddressList(VALID_EMAIL_ADDRESSES, "recipientList"),
    ).toEqual(VALID_EMAIL_ADDRESSES);
  });

  it("rejects a repeated address", () => {
    const [first, second] = VALID_EMAIL_ADDRESSES;

    expect(() =>
      assertEmailAddressList([first, second, first], "recipientList"),
    ).toThrow("recipientList[2] repeats recipientList[0]");
  });

  it("reports a repeat before a later invalid address", () => {
    const [first] = VALID_EMAIL_ADDRESSES;

    expect(() =>
      assertEmailAddressList([first, first, "user"], "recipientList"),
    ).toThrow("recipientList[1] repeats recipientList[0]");
  });

  it("reports an invalid address before a later repeat", () => {
    const [first] = VALID_EMAIL_ADDRESSES;

    expect(() =>
      assertEmailAddressList(["user", first, first], "recipientList"),
    ).toThrow("recipientList[0] must be a valid email address");
  });

  it.each(INVALID_EMAIL_ADDRESSES)("rejects %s", (value) => {
    expect(() => assertEmailAddressList([value], "recipientList")).toThrow(
      "recipientList[0] must be a valid email address",
    );
  });

  it("rejects an empty list", () => {
    expect(() => assertEmailAddressList([], "recipientList")).toThrow(
      "recipientList must be a list of email addresses",
    );
  });

  it.each(["owner@example.com", ...NON_STRING_EMAIL_ADDRESSES])(
    "rejects %s as a list",
    (value) => {
      expect(() => assertEmailAddressList(value, "recipientList")).toThrow(
        "recipientList must be a list of email addresses",
      );
    },
  );
});

describe("parseEmailAddressCsv", () => {
  it("returns the addresses trimmed", () => {
    const [first, second] = VALID_EMAIL_ADDRESSES;

    expect(
      parseEmailAddressCsv(` ${first}, ${second} `, "recipientCsv"),
    ).toEqual([first, second]);
  });

  it.each([
    ["first@example.com,first@example.com", 1, 0],
    ["first@example.com,second@example.com,second@example.com", 2, 1],
    ["first@example.com,second@example.com,first@example.com", 2, 0],
    [" first@example.com , second@example.com , first@example.com ", 2, 0],
  ])("rejects the repeated address in %s", (csv, index, first) => {
    expect(() => parseEmailAddressCsv(csv, "recipientCsv")).toThrow(
      `recipientCsv[${index}] repeats recipientCsv[${first}]`,
    );
  });

  it("parses every valid address", () => {
    expect(
      parseEmailAddressCsv(VALID_EMAIL_ADDRESSES.join(","), "recipientCsv"),
    ).toEqual(VALID_EMAIL_ADDRESSES);
  });

  it.each(INVALID_EMAIL_ADDRESSES)("rejects %s", (value) => {
    expect(() => parseEmailAddressCsv(value, "recipientCsv")).toThrow(
      "recipientCsv[0] must be a valid email address",
    );
  });

  it("rejects a blank entry between addresses", () => {
    const [first, second] = VALID_EMAIL_ADDRESSES;

    expect(() =>
      parseEmailAddressCsv(`${first},,${second}`, "recipientCsv"),
    ).toThrow("recipientCsv[1] must be a valid email address");
  });

  it.each(NON_STRING_EMAIL_ADDRESSES)("rejects %s as a list", (value) => {
    expect(() => parseEmailAddressCsv(value, "recipientCsv")).toThrow(
      "recipientCsv must be a list of email addresses",
    );
  });
});
