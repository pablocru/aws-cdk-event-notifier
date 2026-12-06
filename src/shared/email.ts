const LOCAL_PART = /^[^\s@.]+(?:\.[^\s@.]+)*$/;
// Domain labels follow the RFC 5321 pattern published by RegexVault
// (https://regexvault.io/library/email-address-rfc-5321-practical/javascript),
// except for its letters-only last label, so punycode domains pass.
const DOMAIN =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])$/i;

/**
 * Checks the shape and the RFC 5321 length limits, without parsing the whole
 * grammar.
 */
export function isEmailAddress(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 254) {
    return false;
  }

  const parts = value.split("@");
  if (parts.length !== 2) {
    return false;
  }

  const [localPart, domain] = parts;
  return (
    localPart.length <= 64 && LOCAL_PART.test(localPart) && DOMAIN.test(domain)
  );
}

export function assertEmailAddress(value: unknown, name: string): string {
  if (!isEmailAddress(value)) {
    throw new Error(`${name} must be a valid email address`);
  }

  return value;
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
