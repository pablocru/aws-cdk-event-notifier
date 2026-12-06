import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  Duration,
  aws_iam as iam,
  aws_lambda as lambda,
  aws_lambda_nodejs as nodejs,
  Stack,
  aws_s3 as s3,
  aws_s3_notifications as s3n,
  aws_ses as ses,
} from "aws-cdk-lib";
import { Construct } from "constructs";
import { assertEmailAddress } from "../../shared/email";
import { assertTemplateName } from "../../shared/ses";

export interface BucketEmailNotifierProps {
  readonly bucket: s3.IBucket;
  readonly notificationSender: string;
  readonly notificationRecipient: string;
}

const TEMPLATE_CHARSET: BufferEncoding = "utf8";

/**
 * Notifies the bucket events by email.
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

    const templateName = assertTemplateName(
      `${Stack.of(this).stackName}-bucket-events`,
      "templateName",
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

    const template = new ses.CfnTemplate(this, "Template", {
      template: {
        templateName,
        subjectPart: "S3 {{event.name}}: {{object.key}}",
        htmlPart: readFileSync(
          join(__dirname, "../templates/bucket-email-notifier.template.html"),
          TEMPLATE_CHARSET,
        ),
        textPart: readFileSync(
          join(__dirname, "../templates/bucket-email-notifier.template.txt"),
          TEMPLATE_CHARSET,
        ),
      },
    });

    const fn = new nodejs.NodejsFunction(this, "Function", {
      entry: join(__dirname, "../../lambda/handler.ts"),
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      timeout: Duration.seconds(10),
      environment: {
        NOTIFICATION_SENDER: notificationSender,
        NOTIFICATION_RECIPIENT: notificationRecipient,
        NOTIFICATION_TEMPLATE_NAME: templateName,
      },
    });

    // The policy holds the template ARN as a string, so nothing else tells
    // CloudFormation to create the template before the first invocation.
    fn.node.addDependency(template);

    // SES authorizes the send against the identities and the template, so the
    // role needs all of them; the conditions tie the send to the verified
    // pair.
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ses:SendTemplatedEmail"],
        resources: [
          ...verifiedIdentities.map(({ emailIdentityArn }) => emailIdentityArn),
          Stack.of(this).formatArn({
            service: "ses",
            resource: "template",
            resourceName: templateName,
          }),
        ],
        conditions: {
          StringEquals: { "ses:FromAddress": notificationSender },
          "ForAllValues:StringEquals": {
            "ses:Recipients": [notificationRecipient],
          },
          Null: { "ses:Recipients": "false" },
        },
      }),
    );

    // A template send never needs the plain or the raw action, so deny both
    // even if a later change grants them.
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.DENY,
        actions: ["ses:SendEmail", "ses:SendRawEmail"],
        resources: ["*"],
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
