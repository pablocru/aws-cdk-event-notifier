import * as assertions from "aws-cdk-lib/assertions";
import type * as cdk from "aws-cdk-lib/core";

export function createTemplateCache() {
  const templates = new Map<string, assertions.Template>();

  return {
    get(input: object, build: () => cdk.Stack): assertions.Template {
      const key = JSON.stringify(input) ?? "";
      const cached = templates.get(key);

      if (cached) {
        return cached;
      }

      const template = assertions.Template.fromStack(build());
      templates.set(key, template);

      return template;
    },
  };
}
