import * as cdk from "aws-cdk-lib/core";
import { EventNotifierStack } from "../lib/stacks/event-notifier.stack";
import { loadConfig } from "./config";

const app = new cdk.App();
const { emailNotify } = loadConfig(app);

new EventNotifierStack(app, "EventNotifierStack", {
  sender: emailNotify.sender,
  recipientList: emailNotify.recipientList,
});
