import type { App } from "aws-cdk-lib/core";
import { assertEmailAddress, parseEmailAddressCsv } from "../shared/email";

export interface AppConfig {
  readonly emailNotify: {
    readonly sender: string;
    readonly recipientList: string[];
  };
}

export function loadConfig(app: App): AppConfig {
  return {
    emailNotify: {
      sender: assertEmailAddress(
        app.node.tryGetContext("notificationSender"),
        "notificationSender",
      ),
      recipientList: parseEmailAddressCsv(
        app.node.tryGetContext("notificationRecipientCsv"),
        "notificationRecipientCsv",
      ),
    },
  };
}
