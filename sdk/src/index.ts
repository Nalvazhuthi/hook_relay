import crypto from "node:crypto";

export class WebhookVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebhookVerificationError";
  }
}

export type VerifyWebhookOptions = {
  payload: string | Buffer;
  headers: Record<string, string | string[] | undefined>;
  secret: string;
  toleranceSeconds?: number;
};

function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) {
      return Array.isArray(value) ? value[0] : value;
    }
  }
  return undefined;
}

const SECRET_PREFIX = "whsec_";

/** The signing key is the base64-decoded part after "whsec_", as Standard Webhooks defines. */
function signingKey(secret: string): Buffer {
  const encoded = secret.startsWith(SECRET_PREFIX)
    ? secret.slice(SECRET_PREFIX.length)
    : secret;
  const key = Buffer.from(encoded, "base64");
  if (key.length === 0) {
    throw new WebhookVerificationError("Invalid signing secret");
  }
  return key;
}

/** Throws a WebhookVerificationError unless the webhook is genuine and recent. */
export function verifyWebhookSignature({
  payload,
  headers,
  secret,
  toleranceSeconds = 300,
}: VerifyWebhookOptions): void {
  if (!secret) {
    throw new WebhookVerificationError("Missing signing secret");
  }

  const webhookId = getHeader(headers, "webhook-id");
  const timestamp = getHeader(headers, "webhook-timestamp");
  const signatureHeader = getHeader(headers, "webhook-signature");

  if (!webhookId || !timestamp || !signatureHeader) {
    throw new WebhookVerificationError("Missing required webhook headers");
  }

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) {
    throw new WebhookVerificationError("Invalid webhook-timestamp header");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - tsNum) > toleranceSeconds) {
    throw new WebhookVerificationError("Webhook timestamp outside tolerance");
  }

  const expected = crypto
    .createHmac("sha256", signingKey(secret))
    .update(`${webhookId}.${timestamp}.`)
    .update(payload)
    .digest("base64");

  const expectedBuf = Buffer.from(expected, "utf8");
  const candidates = signatureHeader
    .split(/\s+/)
    .map((part) => part.trim())
    .filter((part) => part.startsWith("v1,"))
    .map((part) => part.slice(3));

  const matched = candidates.some((sig) => {
    const actualBuf = Buffer.from(sig, "utf8");
    return (
      actualBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, actualBuf)
    );
  });

  if (!matched) {
    throw new WebhookVerificationError("Invalid webhook signature");
  }
}
