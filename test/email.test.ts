import { describe, expect, it } from "vitest";
import {
  assertEmailAddress,
  escapeHtml,
  isEmailAddress,
} from "../src/shared/email";

describe("isEmailAddress", () => {
  it.each([
    "notifications@example.com",
    "first.last+tag@sub.example.co.uk",
    "a@b.co",
    "user@example.xn--p1ai",
    `user@${"a".repeat(63)}.com`,
  ])("accepts %s", (value) => {
    expect(isEmailAddress(value)).toBe(true);
  });

  it.each([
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
  ])("rejects %s", (value) => {
    expect(isEmailAddress(value)).toBe(false);
  });

  it("rejects values that are not strings", () => {
    expect(isEmailAddress(undefined)).toBe(false);
    expect(isEmailAddress(null)).toBe(false);
    expect(isEmailAddress(42)).toBe(false);
  });
});

describe("assertEmailAddress", () => {
  it("returns a valid address", () => {
    expect(
      assertEmailAddress("notifications@example.com", "notificationSender"),
    ).toBe("notifications@example.com");
  });

  it("names the value in the error", () => {
    expect(() => assertEmailAddress("nope", "notificationSender")).toThrow(
      "notificationSender must be a valid email address",
    );
  });
});

describe("escapeHtml", () => {
  it("escapes the characters that can break markup", () => {
    expect(escapeHtml(`<a href="x">Tom & Jerry's</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;",
    );
  });

  it("leaves a plain value untouched", () => {
    expect(escapeHtml("folder/hello world.txt")).toBe("folder/hello world.txt");
  });
});
