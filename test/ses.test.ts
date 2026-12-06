import { describe, expect, it } from "vitest";
import { assertTemplateName, isTemplateName } from "../src/shared/ses";

describe("isTemplateName", () => {
  it.each([
    "a",
    "EventNotifierStack-bucket-events",
    "My_Template-01",
    "a".repeat(64),
  ])("accepts %s", (value) => {
    expect(isTemplateName(value)).toBe(true);
  });

  it.each(["", "two words", "dot.name", "slash/name", "ñ", "a".repeat(65)])(
    "rejects %s",
    (value) => {
      expect(isTemplateName(value)).toBe(false);
    },
  );

  it("rejects values that are not strings", () => {
    expect(isTemplateName(undefined)).toBe(false);
    expect(isTemplateName(42)).toBe(false);
  });
});

describe("assertTemplateName", () => {
  it("returns a valid name", () => {
    expect(assertTemplateName("My_Template-01", "templateName")).toBe(
      "My_Template-01",
    );
  });

  it("names the value in the error", () => {
    expect(() =>
      assertTemplateName("not a name", "NOTIFICATION_TEMPLATE_NAME"),
    ).toThrow("NOTIFICATION_TEMPLATE_NAME must be a valid SES template name");
  });
});
