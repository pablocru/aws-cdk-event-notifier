import { type SESClient, SendEmailCommand } from "@aws-sdk/client-ses";
import type { S3Event, S3EventRecord } from "aws-lambda";
import { assertEmailAddress } from "../shared/email";

interface NotificationConfig {
  readonly sender: string;
  readonly recipient: string;
}

interface NotificationMessage {
  readonly subject: string;
  readonly body: string;
}

export function loadConfig(env: NodeJS.ProcessEnv): NotificationConfig {
  return {
    sender: assertEmailAddress(env.NOTIFICATION_SENDER, "NOTIFICATION_SENDER"),
    recipient: assertEmailAddress(
      env.NOTIFICATION_RECIPIENT,
      "NOTIFICATION_RECIPIENT",
    ),
  };
}

function buildMessage(record: S3EventRecord): NotificationMessage {
  const {
    eventName,
    eventTime,
    s3: {
      object: { key, size },
      bucket: { name },
    },
  } = record;

  const keyDecoded = decodeURIComponent(key.replace(/\+/g, " "));
  const subject = `S3 ${eventName}: ${keyDecoded}`;

  const lines = [
    `Bucket: ${name}`,
    `Object: ${keyDecoded}`,
    `Event: ${eventName}`,
    `Time: ${eventTime}`,
  ];

  // S3 omits the size on removal events, though the types mark it required.
  if (size !== undefined) {
    lines.push(`Size: ${size} bytes`);
  }

  return { subject, body: lines.join("\n") };
}

export function createHandler(
  sesClient: SESClient,
  config: NotificationConfig,
): (event: S3Event) => Promise<void> {
  return async (event: S3Event) => {
    for (const record of event.Records) {
      const { subject, body } = buildMessage(record);

      await sesClient.send(
        new SendEmailCommand({
          Source: config.sender,
          Destination: { ToAddresses: [config.recipient] },
          Message: {
            Subject: { Data: subject, Charset: "UTF-8" },
            Body: { Text: { Data: body, Charset: "UTF-8" } },
          },
        }),
      );
    }
  };
}
