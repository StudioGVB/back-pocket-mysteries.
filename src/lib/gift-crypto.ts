import crypto from 'crypto';

const CROCKFORD_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generates a cryptographically strong 256-bit URL-safe claim token (43 chars).
 */
export function generateGiftClaimToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Generates a high-entropy human-friendly backup gift code (e.g. BPM-7K4M-9X2P-Q8R3).
 * Uses unambiguous Crockford Base32 characters (~60 bits of entropy, rate-limited + hashed).
 */
export function generateGiftBackupCode(): string {
  const bytes = crypto.randomBytes(12);
  let chars = '';
  for (let i = 0; i < 12; i++) {
    chars += CROCKFORD_ALPHABET[bytes[i] % CROCKFORD_ALPHABET.length];
  }
  return `BPM-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/**
 * Normalizes a human-typed backup code (strips spaces/hyphens, uppercases, ensures BPM- prefix if 12 chars).
 */
export function normalizeGiftCodeInput(raw: string): string {
  const trimmed = String(raw || '').trim();
  // If it looks like a 43-char base64url claim token, keep exact case!
  if (trimmed.length >= 32 && !trimmed.toUpperCase().startsWith('BPM-')) {
    return trimmed;
  }
  const clean = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = clean.startsWith('BPM') ? clean.slice(3) : clean;
  if (body.length === 12) {
    return `BPM-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
  }
  return trimmed;
}

/**
 * Computes a deterministic SHA-256 hex digest for secure DB storage & lookup.
 * Raw claim tokens and backup codes are NEVER stored in plaintext in Postgres.
 */
export function hashGiftSecret(secret: string): string {
  const pepper = process.env.GIFT_TOKEN_PEPPER || process.env.STRIPE_WEBHOOK_SECRET || 'bpm-gift-v1-pepper';
  return crypto
    .createHmac('sha256', pepper)
    .update(secret.trim())
    .digest('hex');
}

/**
 * Generates a 6-digit numeric OTP for cross-email claim verification.
 */
export function generateGiftOtp(): string {
  const n = crypto.randomInt(100000, 999999);
  return String(n);
}

/**
 * Derives a 32-byte AES-256 key for encrypting scheduled claim tokens until dispatch.
 */
function getAesKey(): Buffer {
  const master =
    process.env.GIFT_TOKEN_ENCRYPTION_KEY ||
    process.env.STRIPE_WEBHOOK_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'back-pocket-mysteries-dev-gift-aes-key-v1';
  return crypto.createHash('sha256').update(master).digest();
}

/**
 * Encrypts a raw claim token using authenticated AES-256-GCM so scheduled emails can
 * dispatch the magic link on a future date (e.g., Dec 25), then wipe the ciphertext immediately.
 */
export function encryptGiftSecretForSchedule(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

/**
 * Decrypts a scheduled gift token ciphertext produced by encryptGiftSecretForSchedule.
 */
export function decryptGiftSecretFromSchedule(ciphertext?: string | null): string | null {
  if (!ciphertext || !ciphertext.includes('.')) return null;
  try {
    const parts = ciphertext.split('.');
    if (parts.length !== 3) return null;
    const iv = Buffer.from(parts[0], 'base64url');
    const authTag = Buffer.from(parts[1], 'base64url');
    const encrypted = Buffer.from(parts[2], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getAesKey(), iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

/**
 * Masks an email address for safe public preview on the unwrap screen (e.g. s***h@gmail.com).
 */
export function maskEmailForPreview(email: string): string {
  const clean = String(email || '').trim();
  const [local, domain] = clean.split('@');
  if (!local || !domain) return '***';
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local[0]}${'*'.repeat(Math.min(5, local.length - 2))}${local[local.length - 1]}@${domain}`;
}
