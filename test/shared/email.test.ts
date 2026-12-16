import { describe, expect, it } from "vitest";
import {
  parseEmailAddress,
  parseEmailAddressCsv,
  parseEmailAddressList,
} from "../../src/shared/email";

const VALID_EMAIL_ADDRESSES = [
  "notifications@example.com",
  "first.last+tag@sub.example.co.uk",
  "a@b.co",
  "user@example.xn--p1ai",
  `user@${"a".repeat(63)}.com`,
];

const INVALID_EMAIL_ADDRESSES = [
  "",
  "user",
  "user@",
  "@example.com",
  "user@example",
  "user@example.c",
  "user @example.com",
  "user@exa mple.com",
  "user..name@example.com",
  "user.@example.com",
  ".user@example.com",
  "user@example..com",
  "user@.example.com",
  "user@example.com.",
  "user@-example.com",
  "user@example-.com",
  `user@${"a".repeat(64)}.com`,
  `${"a".repeat(65)}@example.com`,
  `${"a".repeat(243)}@example.com`,
];

const NON_STRING_EMAIL_ADDRESSES = [undefined, null, 42, true];

describe("parseEmailAddress", () => {
  it.each(VALID_EMAIL_ADDRESSES)("returns %s", (value) => {
    expect(parseEmailAddress(value, "sender")).toBe(value);
  });

  it.each([...INVALID_EMAIL_ADDRESSES, ...NON_STRING_EMAIL_ADDRESSES])(
    "rejects %s",
    (value) => {
      expect(() => parseEmailAddress(value, "sender")).toThrow(
        "sender must be a valid email address",
      );
    },
  );
});

describe("parseEmailAddressList", () => {
  it("returns the addresses", () => {
    expect(
      parseEmailAddressList(VALID_EMAIL_ADDRESSES, "recipientList"),
    ).toEqual(VALID_EMAIL_ADDRESSES);
  });

  it("rejects a repeated address with its indices", () => {
    const [first, second] = VALID_EMAIL_ADDRESSES;

    expect(() =>
      parseEmailAddressList([first, second, first], "recipientList"),
    ).toThrow("recipientList[2] repeats recipientList[0]");
  });

  it("names the index of an invalid address", () => {
    const [first] = VALID_EMAIL_ADDRESSES;

    expect(() =>
      parseEmailAddressList([first, "not-an-email"], "recipientList"),
    ).toThrow("recipientList[1] must be a valid email address");
  });

  it("rejects an empty list", () => {
    expect(() => parseEmailAddressList([], "recipientList")).toThrow(
      "recipientList must be a list of email addresses",
    );
  });

  it("rejects a value that is not a list", () => {
    expect(() =>
      parseEmailAddressList("owner@example.com", "recipientList"),
    ).toThrow("recipientList must be a list of email addresses");
  });
});

describe("parseEmailAddressCsv", () => {
  it("splits and trims the addresses", () => {
    const [first, second] = VALID_EMAIL_ADDRESSES;

    expect(
      parseEmailAddressCsv(` ${first}, ${second} `, "recipientCsv"),
    ).toEqual([first, second]);
  });

  it("rejects a blank entry with its index", () => {
    const [first, second] = VALID_EMAIL_ADDRESSES;

    expect(() =>
      parseEmailAddressCsv(`${first},,${second}`, "recipientCsv"),
    ).toThrow("recipientCsv[1] must be a valid email address");
  });

  it("rejects a value that is not a string", () => {
    expect(() => parseEmailAddressCsv(42, "recipientCsv")).toThrow(
      "recipientCsv must be a list of email addresses",
    );
  });
});
