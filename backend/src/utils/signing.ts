import crypto from "node:crypto";

const PREFIX = "whsec_";

/** Creates a secret in the Standard Webhooks format: whsec_ plus base64 of 24 random bytes. */
export const generateSigningSecret = () =>
  `${PREFIX}${crypto.randomBytes(24).toString("base64")}`;

/** Signs as Standard Webhooks specifies: the key is the secret's base64-decoded bytes. */
export function signPayload(
  secret: string,
  messageId: string,
  timestamp: string,
  rawBody: string,
): string {
  const key = Buffer.from(
    secret.startsWith(PREFIX) ? secret.slice(PREFIX.length) : secret,
    "base64",
  );
  const signature = crypto
    .createHmac("sha256", key)
    .update(`${messageId}.${timestamp}.${rawBody}`)
    .digest("base64");
  return `v1,${signature}`;
}

/** Checks a signature header, which may hold several space-separated signatures. */
export function matchesSignature(
  header: string,
  secrets: string[],
  messageId: string,
  timestamp: string,
  rawBody: string,
): boolean {
  const received = header.split(" ").map((part) => Buffer.from(part));
  return secrets.some((secret) => {
    const expected = Buffer.from(signPayload(secret, messageId, timestamp, rawBody));
    return received.some(
      (part) =>
        part.length === expected.length && crypto.timingSafeEqual(part, expected),
    );
  });
}
