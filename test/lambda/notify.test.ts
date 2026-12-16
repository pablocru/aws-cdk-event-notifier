import type { SESClient, SendTemplatedEmailCommand } from "@aws-sdk/client-ses";
import type { S3Event } from "aws-lambda";
import { describe, expect, it, vi } from "vitest";
import { createHandler, escapeHtml, loadConfig } from "../../src/lambda/notify";
import {
  INVALID_EMAIL_ADDRESSES,
  VALID_EMAIL_ADDRESSES,
} from "../email-addresses";
import { s3Record } from "../s3-record";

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

function envWith(overrides: Record<string, unknown>): NodeJS.ProcessEnv {
  return { ...ENV, ...overrides } as NodeJS.ProcessEnv;
}

function event(...records: ReturnType<typeof s3Record>[]): S3Event {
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
  ])("rejects a missing %s", (name, message) => {
    const env: NodeJS.ProcessEnv = { ...ENV };
    delete env[name];

    expect(() => loadConfig(env)).toThrow(message);
  });

  it("rejects a missing template name", () => {
    const env: NodeJS.ProcessEnv = { ...ENV };
    delete env.NOTIFICATION_TEMPLATE_NAME;

    expect(() => loadConfig(env)).toThrow(
      "NOTIFICATION_TEMPLATE_NAME must be a valid SES template name",
    );
  });

  it.each(VALID_EMAIL_ADDRESSES)("accepts the sender %s", (sender) => {
    expect(loadConfig(envWith({ NOTIFICATION_SENDER: sender })).sender).toBe(
      sender,
    );
  });

  it.each([...INVALID_EMAIL_ADDRESSES, true, null])(
    "rejects the sender %s",
    (sender) => {
      expect(() =>
        loadConfig(envWith({ NOTIFICATION_SENDER: sender })),
      ).toThrow(SENDER_ERROR);
    },
  );

  it.each(VALID_EMAIL_ADDRESSES)("accepts the recipient %s", (recipient) => {
    expect(
      loadConfig(envWith({ NOTIFICATION_RECIPIENT_CSV: recipient }))
        .recipientList,
    ).toEqual([recipient]);
  });

  it.each(INVALID_EMAIL_ADDRESSES)("rejects the recipient %s", (recipient) => {
    expect(() =>
      loadConfig(envWith({ NOTIFICATION_RECIPIENT_CSV: recipient })),
    ).toThrow("NOTIFICATION_RECIPIENT_CSV[0] must be a valid email address");
  });

  it("rejects a blank entry between recipients", () => {
    expect(() =>
      loadConfig(
        envWith({
          NOTIFICATION_RECIPIENT_CSV: "owner@example.com,,second@example.com",
        }),
      ),
    ).toThrow("NOTIFICATION_RECIPIENT_CSV[1] must be a valid email address");
  });

  it.each([
    ["owner@example.com,owner@example.com", 1, 0],
    ["owner@example.com,second@example.com,second@example.com", 2, 1],
    ["owner@example.com,second@example.com,owner@example.com", 2, 0],
  ])("rejects the repeated recipient in %s", (csv, index, first) => {
    expect(() =>
      loadConfig(envWith({ NOTIFICATION_RECIPIENT_CSV: csv })),
    ).toThrow(
      `NOTIFICATION_RECIPIENT_CSV[${index}] repeats NOTIFICATION_RECIPIENT_CSV[${first}]`,
    );
  });

  it.each([[true], [["owner@example.com"]]])(
    "rejects %s as the recipient CSV",
    (value) => {
      expect(() =>
        loadConfig(envWith({ NOTIFICATION_RECIPIENT_CSV: value })),
      ).toThrow(LIST_ERROR);
    },
  );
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

  it("escapes an anchor key in the HTML part", async () => {
    const { send, sesClient } = fakeSes();
    const anchor =
      '<a href="https://github.com/pablocru/aws-cdk-event-notifier">GitHub repository</a>';

    await createHandler(
      sesClient,
      config,
    )(event(s3Record({}, { key: encodeURIComponent(anchor) })));

    expect(templateData(send.mock.calls[0][0])).toMatchObject({
      object: {
        key: anchor,
        keyHtml:
          "&lt;a href=&quot;https://github.com/pablocru/aws-cdk-event-notifier&quot;&gt;GitHub repository&lt;/a&gt;",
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

describe("escapeHtml", () => {
  it("escapes the characters that can break markup", () => {
    expect(escapeHtml(`<a href="x">Tom & Jerry's</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;",
    );
  });

  it("leaves a plain value untouched", () => {
    expect(escapeHtml("folder/hello world.txt")).toBe("folder/hello world.txt");
  });
});
