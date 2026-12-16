import { describe, expect, it } from "vitest";
import { parseTemplateName } from "../../src/shared/ses";

const VALID_TEMPLATE_NAMES = [
  "a",
  "EventNotifierStack-bucket-events",
  "My_Template-01",
  "a".repeat(64),
];

const INVALID_TEMPLATE_NAMES = [
  "",
  "two words",
  "dot.name",
  "slash/name",
  "ñ",
  "a".repeat(65),
  undefined,
  42,
];

describe("parseTemplateName", () => {
  it.each(VALID_TEMPLATE_NAMES)("returns %s", (value) => {
    expect(parseTemplateName(value, "templateName")).toBe(value);
  });

  it.each(INVALID_TEMPLATE_NAMES)("rejects %s", (value) => {
    expect(() => parseTemplateName(value, "templateName")).toThrow(
      "templateName must be a valid SES template name",
    );
  });

  it("names the value in the error", () => {
    expect(() =>
      parseTemplateName("not a name", "NOTIFICATION_TEMPLATE_NAME"),
    ).toThrow("NOTIFICATION_TEMPLATE_NAME must be a valid SES template name");
  });
});
