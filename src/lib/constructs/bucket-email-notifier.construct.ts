import { createHash } from "node:crypto";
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
import { assertEmailAddress, assertEmailAddressList } from "../../shared/email";
import { assertTemplateName } from "../../shared/ses";

export interface BucketEmailNotifierProps {
  readonly bucket: s3.IBucket;
  readonly sender: string;
  readonly recipientList: string[];
}

const TEMPLATE_CHARSET: BufferEncoding = "utf8";

/**
 * Derives the construct id from the address, so the identity survives a change
 * in the order or the length of the list. The full digest avoids collisions,
 * and the generated logical id stays well below the 255-character limit of a
 * CloudFormation logical id.
 */
function recipientIdentityId(address: string): string {
  const hash = createHash("sha256").update(address).digest("hex");
  return `RecipientIdentity${hash}`;
}

export class BucketEmailNotifier extends Construct {
  constructor(scope: Construct, id: string, props: BucketEmailNotifierProps) {
    super(scope, id);

    const { bucket, sender, recipientList } = this.assertProps(props);

    const templateName = assertTemplateName(
      `${Stack.of(this).stackName}-bucket-events`,
      "templateName",
    );

    // Verifying the addresses is the practice we want, not only a sandbox
    // requirement: the policy below ties every send to them.
    const verifiedIdentities: ses.EmailIdentity[] = [
      new ses.EmailIdentity(this, "SenderIdentity", {
        identity: ses.Identity.email(sender),
      }),
      ...recipientList
        .filter((address) => address !== sender)
        .map(
          (address) =>
            new ses.EmailIdentity(this, recipientIdentityId(address), {
              identity: ses.Identity.email(address),
            }),
        ),
    ];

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
        NOTIFICATION_SENDER: sender,
        NOTIFICATION_RECIPIENT_CSV: recipientList.join(","),
        NOTIFICATION_TEMPLATE_NAME: templateName,
      },
    });

    // The policy holds the template ARN as a string, so nothing else tells
    // CloudFormation to create the template before the first invocation.
    fn.node.addDependency(template);

    // SES authorizes the send against the identities and the template, so the
    // role needs all of them; the conditions tie the send to the sender and
    // the recipients.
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
          StringEquals: { "ses:FromAddress": sender },
          "ForAllValues:StringEquals": {
            "ses:Recipients": recipientList,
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
      bucket.addEventNotification(event, new s3n.LambdaDestination(fn));
    }
  }

  private assertProps(
    props: BucketEmailNotifierProps,
  ): BucketEmailNotifierProps {
    return {
      ...props,
      sender: assertEmailAddress(props.sender, "sender"),
      recipientList: assertEmailAddressList(
        props.recipientList,
        "recipientList",
      ),
    };
  }
}
