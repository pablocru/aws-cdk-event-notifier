import type { S3EventRecord } from "aws-lambda";

export function s3Record(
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
