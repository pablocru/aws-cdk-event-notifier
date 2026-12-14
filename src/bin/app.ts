import * as cdk from "aws-cdk-lib/core";
import { loadConfig } from "../lib/config";
import { EventNotifierStack } from "../lib/stacks/event-notifier.stack";
import { tagApp } from "../lib/tagging";

const app = new cdk.App();
const { emailNotify, tagConfig } = loadConfig(app);

tagApp(app, tagConfig);

new EventNotifierStack(app, "EventNotifierStack", {
  sender: emailNotify.sender,
  recipientList: emailNotify.recipientList,
});
