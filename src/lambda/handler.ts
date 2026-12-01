import { SESClient } from "@aws-sdk/client-ses";
import { createHandler, loadConfig } from "./notify";

export const handler = createHandler(
  new SESClient({}),
  loadConfig(process.env),
);
