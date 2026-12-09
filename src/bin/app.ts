import * as cdk from "aws-cdk-lib/core";
import { EventNotifierStack } from "../lib/stacks/event-notifier.stack";

const app = new cdk.App();
new EventNotifierStack(app, "EventNotifierStack");
