import type { App } from "aws-cdk-lib/core";
import packageJson from "../../package.json";
import { parseEmailAddress, parseEmailAddressCsv } from "../shared/email";

export const SUPPORTED_ENVIRONMENT_LIST = ["dev", "prod"] as const;
export type Environment = (typeof SUPPORTED_ENVIRONMENT_LIST)[number];

export interface TagConfig {
  readonly environment: Environment;
  readonly packageName: string;
  readonly repository: string;
}

export interface AppConfig {
  readonly emailNotify: {
    readonly sender: string;
    readonly recipientList: string[];
  };
  readonly tagConfig: TagConfig;
}

function parseEnvironment(value: unknown): Environment {
  const environment = SUPPORTED_ENVIRONMENT_LIST.find(
    (supportedEnvironment) => supportedEnvironment === value,
  );

  if (environment === undefined) {
    throw new Error(
      `environment must be one of: ${SUPPORTED_ENVIRONMENT_LIST.join(", ")}`,
    );
  }

  return environment;
}

export function parseRepository(url: string): string {
  const { host, pathname } = new URL(url);
  return `${host}${pathname.replace(/\.git$/, "")}`;
}

export function loadConfig(app: App): AppConfig {
  return {
    emailNotify: {
      sender: parseEmailAddress(
        app.node.tryGetContext("notificationSender"),
        "notificationSender",
      ),
      recipientList: parseEmailAddressCsv(
        app.node.tryGetContext("notificationRecipientCsv"),
        "notificationRecipientCsv",
      ),
    },
    tagConfig: {
      environment: parseEnvironment(app.node.tryGetContext("environment")),
      packageName: packageJson.name,
      repository: parseRepository(packageJson.repository.url),
    },
  };
}
