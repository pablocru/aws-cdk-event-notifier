import * as cdk from "aws-cdk-lib/core";
import { EventNotifierStack } from "../lib/event-notifier-stack.js";

const app = new cdk.App();
new EventNotifierStack(app, "EventNotifierStack");
