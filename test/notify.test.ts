import type { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";
import type { S3Event } from "aws-lambda";
import { describe, expect, it, vi } from "vitest";
import { createHandler, loadConfig } from "../src/lambda/notify";
import { s3Record } from "./s3-record";

const config = {
  sender: "notifications@example.com",
  recipient: "owner@example.com",
};

function event(...records: ReturnType<typeof s3Record>[]): S3Event {
  return { Records: records };
}

function fakeSes() {
  const send = vi.fn<(command: SendEmailCommand) => Promise<unknown>>();

  return { send, sesClient: { send } as unknown as SESClient };
}

describe("loadConfig", () => {
  it("reads the notification addresses from the environment", () => {
    expect(
      loadConfig({
        NOTIFICATION_SENDER: "notifications@example.com",
        NOTIFICATION_RECIPIENT: "owner@example.com",
      }),
    ).toEqual({
      sender: "notifications@example.com",
      recipient: "owner@example.com",
    });
  });

  it.each(["NOTIFICATION_SENDER", "NOTIFICATION_RECIPIENT"])(
    "rejects a missing %s",
    (name) => {
      const env: NodeJS.ProcessEnv = {
        NOTIFICATION_SENDER: "notifications@example.com",
        NOTIFICATION_RECIPIENT: "owner@example.com",
      };
      delete env[name];

      expect(() => loadConfig(env)).toThrow(
        `${name} must be a valid email address`,
      );
    },
  );
});

describe("createHandler", () => {
  it("sends one plain-text email per record from the sender to the recipient", async () => {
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
    expect(send.mock.calls[0][0].input).toEqual({
      Source: "notifications@example.com",
      Destination: { ToAddresses: ["owner@example.com"] },
      Message: {
        Subject: { Data: "S3 ObjectCreated:Put: hello.txt", Charset: "UTF-8" },
        Body: {
          Text: {
            Data: [
              "Bucket: example-bucket",
              "Object: hello.txt",
              "Event: ObjectCreated:Put",
              "Time: 2026-12-01T10:00:00.000Z",
              "Size: 16 bytes",
            ].join("\n"),
            Charset: "UTF-8",
          },
        },
      },
    });
    expect(send.mock.calls[1][0].input.Message?.Subject?.Data).toBe(
      "S3 ObjectRemoved:Delete: hello.txt",
    );
  });

  it("decodes the URL-encoded key in the subject and the body", async () => {
    const { send, sesClient } = fakeSes();

    await createHandler(
      sesClient,
      config,
    )(event(s3Record({}, { key: "folder/my+file%20name.txt" })));

    expect(send.mock.calls[0][0].input.Message?.Subject?.Data).toBe(
      "S3 ObjectCreated:Put: folder/my file name.txt",
    );
    expect(send.mock.calls[0][0].input.Message?.Body?.Text?.Data).toContain(
      "Object: folder/my file name.txt",
    );
  });

  it("omits the size when S3 does not send one", async () => {
    const { send, sesClient } = fakeSes();

    await createHandler(
      sesClient,
      config,
    )(
      event(
        s3Record({ eventName: "ObjectRemoved:Delete" }, { size: undefined }),
      ),
    );

    expect(send.mock.calls[0][0].input.Message?.Body?.Text?.Data).not.toContain(
      "Size:",
    );
  });

  it("sends nothing when the event has no records", async () => {
    const { send, sesClient } = fakeSes();

    await createHandler(sesClient, config)({ Records: [] });

    expect(send).not.toHaveBeenCalled();
  });
});
