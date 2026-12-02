import * as s3 from "aws-cdk-lib/aws-s3";
import * as cdk from "aws-cdk-lib/core";
import type { Construct } from "constructs";
import { BucketEmailNotifier } from "../constructs/bucket-email-notifier.construct";

export class EventNotifierStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const bucket = new s3.Bucket(this, "Bucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    new BucketEmailNotifier(this, "EmailNotifier", {
      bucket,
      notificationSender: this.node.tryGetContext("notificationSender"),
      notificationRecipient: this.node.tryGetContext("notificationRecipient"),
    });
  }
}
