import type { SESClient, SendTemplatedEmailCommand } from "@aws-sdk/client-ses";
import type { S3Event, S3EventRecord } from "aws-lambda";
import { describe, expect, it, vi } from "vitest";
import { createHandler, loadConfig } from "../../src/lambda/notify";

const ENV: NodeJS.ProcessEnv = {
  NOTIFICATION_SENDER: "notifications@example.com",
  NOTIFICATION_RECIPIENT_CSV: "owner@example.com,second@example.com",
  NOTIFICATION_TEMPLATE_NAME: "TestStack-bucket-events",
};

const config = {
  sender: "notifications@example.com",
  recipientList: ["owner@example.com", "second@example.com"],
  templateName: "TestStack-bucket-events",
};

const SENDER_ERROR = "NOTIFICATION_SENDER must be a valid email address";
const LIST_ERROR =
  "NOTIFICATION_RECIPIENT_CSV must be a list of email addresses";

function s3Record(
  overrides: Partial<S3EventRecord> = {},
  object: Partial<S3EventRecord["s3"]["object"]> = {},
): S3EventRecord {
  return {
    eventVersion: "2.1",
    eventSource: "aws:s3",
    awsRegion: "eu-west-1",
    eventTime: "2026-12-01T10:00:00.000Z",
    eventName: "ObjectCreated:Put",
    userIdentity: { principalId: "AWS:EXAMPLE" },
    requestParameters: { sourceIPAddress: "192.0.2.1" },
    responseElements: {
      "x-amz-request-id": "EXAMPLE",
      "x-amz-id-2": "EXAMPLE",
    },
    s3: {
      s3SchemaVersion: "1.0",
      configurationId: "notifications",
      bucket: {
        name: "example-bucket",
        ownerIdentity: { principalId: "AWS:EXAMPLE" },
        arn: "arn:aws:s3:::example-bucket",
      },
      object: {
        key: "hello.txt",
        size: 16,
        eTag: "etag",
        sequencer: "sequencer",
        ...object,
      },
    },
    ...overrides,
  };
}

function event(...records: S3EventRecord[]): S3Event {
  return { Records: records };
}

function fakeSes() {
  const send =
    vi.fn<(command: SendTemplatedEmailCommand) => Promise<unknown>>();

  return { send, sesClient: { send } as unknown as SESClient };
}

function templateData(command: SendTemplatedEmailCommand) {
  return JSON.parse(command.input.TemplateData ?? "{}");
}

describe("loadConfig", () => {
  it("reads the notification settings from the environment", () => {
    expect(loadConfig(ENV)).toEqual(config);
  });

  it.each([
    ["NOTIFICATION_SENDER", SENDER_ERROR],
    ["NOTIFICATION_RECIPIENT_CSV", LIST_ERROR],
    [
      "NOTIFICATION_TEMPLATE_NAME",
      "NOTIFICATION_TEMPLATE_NAME must be a valid SES template name",
    ],
  ])("rejects a missing %s", (name, message) => {
    const env: NodeJS.ProcessEnv = { ...ENV };
    delete env[name];

    expect(() => loadConfig(env)).toThrow(message);
  });
});

describe("createHandler", () => {
  it("sends one templated email per record from the sender to the recipients", async () => {
    const { send, sesClient } = fakeSes();

    await createHandler(
      sesClient,
      config,
    )(
      event(
        s3Record(),
        s3Record({ eventName: "ObjectRemoved:Delete" }, { size: undefined }),
      ),
    );

    expect(send).toHaveBeenCalledTimes(2);

    const [created, removed] = send.mock.calls.map(([command]) => command);

    expect(created.input).toMatchObject({
      Source: "notifications@example.com",
      Destination: {
        ToAddresses: ["owner@example.com", "second@example.com"],
      },
      Template: "TestStack-bucket-events",
    });
    expect(templateData(created)).toEqual({
      event: { name: "ObjectCreated:Put", time: "2026-12-01T10:00:00.000Z" },
      bucket: { name: "example-bucket" },
      object: { key: "hello.txt", keyHtml: "hello.txt", size: "16 bytes" },
    });
    expect(templateData(removed)).toMatchObject({
      event: { name: "ObjectRemoved:Delete" },
      object: { size: "-" },
    });
  });

  it("decodes the URL-encoded key and escapes it for the HTML part", async () => {
    const { send, sesClient } = fakeSes();

    await createHandler(
      sesClient,
      config,
    )(event(s3Record({}, { key: "folder/my+file%20%3Ctag%3E.txt" })));

    expect(templateData(send.mock.calls[0][0])).toMatchObject({
      object: {
        key: "folder/my file <tag>.txt",
        keyHtml: "folder/my file &lt;tag&gt;.txt",
      },
    });
  });

  it("escapes markup characters in an anchor key", async () => {
    const { send, sesClient } = fakeSes();
    const anchor =
      '<a href="https://github.com/pablocru/aws-cdk-event-notifier">GitHub\'s repository & guide</a>';

    await createHandler(
      sesClient,
      config,
    )(event(s3Record({}, { key: encodeURIComponent(anchor) })));

    expect(templateData(send.mock.calls[0][0])).toMatchObject({
      object: {
        key: anchor,
        keyHtml:
          "&lt;a href=&quot;https://github.com/pablocru/aws-cdk-event-notifier&quot;&gt;GitHub&#39;s repository &amp; guide&lt;/a&gt;",
      },
    });
  });

  it("replaces control characters in the key", async () => {
    const { send, sesClient } = fakeSes();

    await createHandler(
      sesClient,
      config,
    )(event(s3Record({}, { key: "line%0Abreak.txt" })));

    const { object } = templateData(send.mock.calls[0][0]);

    expect(object.key).toBe("line break.txt");
    expect(object.key).not.toMatch(/\p{Cc}/u);
  });

  it("sends nothing when the event has no records", async () => {
    const { send, sesClient } = fakeSes();

    await createHandler(sesClient, config)({ Records: [] });

    expect(send).not.toHaveBeenCalled();
  });
});
