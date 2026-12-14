import * as cdk from "aws-cdk-lib/core";
import { loadConfig } from "../lib/config";
import { EventNotifierStack } from "../lib/stacks/event-notifier.stack";

const app = new cdk.App();
const { emailNotify } = loadConfig(app);

new EventNotifierStack(app, "EventNotifierStack", {
  sender: emailNotify.sender,
  recipientList: emailNotify.recipientList,
});
