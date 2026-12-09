import type { App } from "aws-cdk-lib/core";
import { assertEmailAddress } from "../shared/email";

export interface AppConfig {
  readonly emailNotify: {
    readonly sender: string;
    readonly recipient: string;
  };
}

// The CDK context is untyped, so validate it once here and hand the stack
// typed values.
export function loadConfig(app: App): AppConfig {
  return {
    emailNotify: {
      sender: assertEmailAddress(
        app.node.tryGetContext("notificationSender"),
        "notificationSender",
      ),
      recipient: assertEmailAddress(
        app.node.tryGetContext("notificationRecipient"),
        "notificationRecipient",
      ),
    },
  };
}
