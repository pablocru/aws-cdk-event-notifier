export const VALID_EMAIL_ADDRESSES = [
  "notifications@example.com",
  "first.last+tag@sub.example.co.uk",
  "a@b.co",
  "user@example.xn--p1ai",
  `user@${"a".repeat(63)}.com`,
];

export const INVALID_EMAIL_ADDRESSES = [
  "",
  "user",
  "user@",
  "@example.com",
  "user@example",
  "user@example.c",
  "user @example.com",
  "user@exa mple.com",
  "user..name@example.com",
  "user.@example.com",
  ".user@example.com",
  "user@example..com",
  "user@.example.com",
  "user@example.com.",
  "user@-example.com",
  "user@example-.com",
  `user@${"a".repeat(64)}.com`,
  `${"a".repeat(65)}@example.com`,
  `${"a".repeat(243)}@example.com`,
];

export const NON_STRING_EMAIL_ADDRESSES = [undefined, null, 42, true];
