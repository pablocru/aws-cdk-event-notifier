import { type App, Tags } from "aws-cdk-lib/core";
import type { TagConfig } from "./config";

type TagMap = Readonly<{
  CostCenter: string;
  Environment: string;
  Repository: string;
}>;

function buildTags(config: TagConfig): TagMap {
  return {
    CostCenter: `cc-${config.packageName}-${config.environment}`,
    Environment: config.environment,
    Repository: config.repository,
  };
}

export function tagApp(app: App, config: TagConfig): void {
  for (const [key, value] of Object.entries(buildTags(config))) {
    Tags.of(app).add(key, value);
  }
}
