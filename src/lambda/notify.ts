import { type SESClient, SendTemplatedEmailCommand } from "@aws-sdk/client-ses";
import type { S3Event, S3EventRecord } from "aws-lambda";
import { assertEmailAddress, parseEmailAddressCsv } from "../shared/email";
import { assertTemplateName } from "../shared/ses";

interface NotificationConfig {
  readonly sender: string;
  readonly recipientList: string[];
  readonly templateName: string;
}

interface TemplateData {
  readonly event: {
    readonly name: string;
    readonly time: string;
  };
  readonly bucket: {
    readonly name: string;
  };
  readonly object: {
    readonly key: string;
    readonly keyHtml: string;
    readonly size: string;
  };
}

export function loadConfig(env: NodeJS.ProcessEnv): NotificationConfig {
  return {
    sender: assertEmailAddress(env.NOTIFICATION_SENDER, "NOTIFICATION_SENDER"),
    recipientList: parseEmailAddressCsv(
      env.NOTIFICATION_RECIPIENT_CSV,
      "NOTIFICATION_RECIPIENT_CSV",
    ),
    templateName: assertTemplateName(
      env.NOTIFICATION_TEMPLATE_NAME,
      "NOTIFICATION_TEMPLATE_NAME",
    ),
  };
}

const HTML_ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * Escapes the characters that can break markup. SES inserts the template data
 * without escaping it.
 */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ENTITIES[character]);
}

function buildTemplateData(record: S3EventRecord): TemplateData {
  const {
    eventName,
    eventTime,
    s3: {
      object: { key, size },
      bucket: { name },
    },
  } = record;

  // S3 URL-encodes the key and sends a plus for a space; control characters
  // would break the subject line and the template.
  const objectKey = decodeURIComponent(key.replace(/\+/g, " ")).replace(
    /\p{Cc}/gu,
    " ",
  );

  return {
    event: { name: eventName, time: eventTime },
    bucket: { name },
    object: {
      key: objectKey,
      keyHtml: escapeHtml(objectKey),
      // S3 omits the size on removal events, though the types mark it required.
      size: Number.isFinite(size) ? `${size} bytes` : "-",
    },
  };
}

export function createHandler(
  sesClient: SESClient,
  config: NotificationConfig,
): (event: S3Event) => Promise<void> {
  return async (event: S3Event) => {
    for (const record of event.Records) {
      await sesClient.send(
        new SendTemplatedEmailCommand({
          Source: config.sender,
          Destination: { ToAddresses: config.recipientList },
          Template: config.templateName,
          TemplateData: JSON.stringify(buildTemplateData(record)),
        }),
      );
    }
  };
}
