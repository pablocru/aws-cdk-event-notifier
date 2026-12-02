import { join } from "node:path";
import {
  Duration,
  aws_iam as iam,
  aws_lambda as lambda,
  aws_lambda_nodejs as nodejs,
  aws_s3 as s3,
  aws_s3_notifications as s3n,
  aws_ses as ses,
} from "aws-cdk-lib";
import { Construct } from "constructs";
import { assertEmailAddress } from "../../shared/email";

export interface BucketEmailNotifierProps {
  readonly bucket: s3.IBucket;
  readonly notificationSender: string;
  readonly notificationRecipient: string;
}

/**
 * Sends a plain-text email when an object is created in or removed from the
 * bucket.
 */
export class BucketEmailNotifier extends Construct {
  constructor(scope: Construct, id: string, props: BucketEmailNotifierProps) {
    super(scope, id);

    const notificationSender = assertEmailAddress(
      props.notificationSender,
      "notificationSender",
    );
    const notificationRecipient = assertEmailAddress(
      props.notificationRecipient,
      "notificationRecipient",
    );

    // Verifying both addresses is the practice we want, not only a sandbox
    // requirement: the policy below ties every send to this pair.
    const verifiedIdentities: ses.EmailIdentity[] = [
      new ses.EmailIdentity(this, "SenderIdentity", {
        identity: ses.Identity.email(notificationSender),
      }),
    ];

    // One identity covers both addresses when they match.
    if (notificationRecipient !== notificationSender) {
      verifiedIdentities.push(
        new ses.EmailIdentity(this, "RecipientIdentity", {
          identity: ses.Identity.email(notificationRecipient),
        }),
      );
    }

    const fn = new nodejs.NodejsFunction(this, "Function", {
      entry: join(__dirname, "../../lambda/handler.ts"),
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      timeout: Duration.seconds(10),
      environment: {
        NOTIFICATION_SENDER: notificationSender,
        NOTIFICATION_RECIPIENT: notificationRecipient,
      },
    });

    // SES authorizes the send against every identity involved, so the role
    // needs the recipient identity too; the conditions tie the send to the
    // verified pair.
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ses:SendEmail"],
        resources: verifiedIdentities.map(
          ({ emailIdentityArn }) => emailIdentityArn,
        ),
        conditions: {
          StringEquals: { "ses:FromAddress": notificationSender },
          "ForAllValues:StringEquals": {
            "ses:Recipients": [notificationRecipient],
          },
          Null: { "ses:Recipients": "false" },
        },
      }),
    );

    for (const event of [
      s3.EventType.OBJECT_CREATED,
      s3.EventType.OBJECT_REMOVED,
    ]) {
      props.bucket.addEventNotification(event, new s3n.LambdaDestination(fn));
    }
  }
}
