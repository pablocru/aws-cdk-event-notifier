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

/**
 * Validates a list of addresses received from outside the type system and
 * names the entry that fails.
 */
export function assertEmailAddressList(value: unknown, name: string): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`${name} must be a list of email addresses`);
  }

  const addresses: string[] = [];
  const firstIndex = new Map<string, number>();
  value.forEach((entry, index) => {
    const currentAddressName = `${name}[${index}]`;
    const address = assertEmailAddress(entry, currentAddressName);

    const first = firstIndex.get(address);
    if (first !== undefined) {
      throw new Error(`${currentAddressName} repeats ${name}[${first}]`);
    }
    firstIndex.set(address, index);

    addresses.push(address);
  });

  return addresses;
}

/**
 * Parses the comma-separated list that the CDK context and the environment
 * share. An address cannot contain a comma, so the format needs no quoting;
 * a blank or repeated entry is a mistake and fails validation instead of
 * vanishing.
 */
export function parseEmailAddressCsv(value: unknown, name: string): string[] {
  const entries =
    typeof value === "string"
      ? value.split(",").map((entry) => entry.trim())
      : [];

  return assertEmailAddressList(entries, name);
}
