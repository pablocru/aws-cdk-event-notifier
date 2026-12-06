const TEMPLATE_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

/**
 * Checks the pattern that SES and CloudFormation enforce for template names.
 * https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-properties-ses-template-template.html
 */
export function isTemplateName(value: unknown): value is string {
  return typeof value === "string" && TEMPLATE_NAME_PATTERN.test(value);
}

export function assertTemplateName(value: unknown, name: string): string {
  if (!isTemplateName(value)) {
    throw new Error(`${name} must be a valid SES template name`);
  }

  return value;
}
