import crypto from "node:crypto";

const deriveKey = (raw: string) =>
  crypto.createHash("sha256").update(raw).digest();

function currentKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY;
  if (!raw) throw new Error("ENCRYPTION_KEY is not defined");
  return deriveKey(raw);
}

export function encryptSecret(plainText: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", currentKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptWithKey(encrypted: string, key: Buffer): string {
  const [ivHex, tagHex, dataHex] = encrypted.split(":");
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex"),
    { authTagLength: 16 },
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}

export function decryptSecret(encrypted: string): string {
  return decryptWithKey(encrypted, currentKey());
}

/**
 * Moves a stored secret to the current ENCRYPTION_KEY. Returns null if it already uses
 * it. A wrong key can't produce a wrong secret: AES-GCM detects it and throws.
 */
export function reencryptSecret(encrypted: string, oldKeys: string[]): string | null {
  try {
    decryptSecret(encrypted);
    return null;
  } catch {
    // Not encrypted with the current key, so try the older ones.
  }
  for (const oldKey of oldKeys) {
    try {
      return encryptSecret(decryptWithKey(encrypted, deriveKey(oldKey)));
    } catch {
      // Try the next key.
    }
  }
  throw new Error("No configured key can decrypt this secret");
}
