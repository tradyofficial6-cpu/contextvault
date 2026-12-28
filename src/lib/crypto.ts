import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const PREFIX = "enc:v1:";

function deriveKey(): Buffer {
  const secret =
    process.env.BYOK_ENCRYPTION_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();

  if (!secret) {
    throw new Error(
      "Missing BYOK_ENCRYPTION_KEY on the server. Set a random secret in .env.local and Vercel Environment Variables."
    );
  }

  return crypto.createHash("sha256").update(`contextvault-byok:${secret}`).digest();
}

export function encryptSecret(plaintext: string): string {
  const key = deriveKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext.trim(), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload: string | null | undefined): string | null {
  if (!payload || !payload.startsWith(PREFIX)) return null;
  try {
    const rest = payload.slice(PREFIX.length);
    const [ivB64, tagB64, dataB64] = rest.split(":");
    if (!ivB64 || !tagB64 || !dataB64) return null;

    const key = deriveKey();
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const data = Buffer.from(dataB64, "base64url");

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 10) return "••••";
  return `${trimmed.slice(0, 6)}…${trimmed.slice(-4)}`;
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey.trim()).digest("hex");
}

export function generateVaultApiKey(): {
  plaintext: string;
  prefix: string;
  hash: string;
} {
  const random = crypto.randomBytes(24).toString("base64url");
  const plaintext = `cv_live_${random}`;
  const prefix = `${plaintext.slice(0, 14)}…`;
  const hash = hashApiKey(plaintext);
  return { plaintext, prefix, hash };
}
