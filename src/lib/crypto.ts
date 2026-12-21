export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function safeId(prefix: string): string {
  return `${prefix}_${generateUuid().replace(/-/g, '').slice(0, 16)}`;
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const enc = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic non-cryptographic hash only for environments without SubtleCrypto
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(16, '0');
}

/**
 * Generates an opaque, digitally fingerprinted QR token that NEVER exposes NIS or student PII.
 * Format: AIX1.<opaqueId>.<signature16>
 */
export async function generateOpaqueQrToken(studentId: string): Promise<{
  token: string;
  tokenHash: string;
}> {
  const opaqueId = generateUuid().replace(/-/g, '').slice(0, 16).toUpperCase();
  const sigFull = await sha256Hex(`ALIKHLAS_QR_V1:${opaqueId}:${studentId}`);
  const signature = sigFull.slice(0, 16).toUpperCase();
  const token = `AIX1.${opaqueId}.${signature}`;
  const tokenHash = await sha256Hex(token);
  return { token, tokenHash };
}

export function isValidQrTokenFormat(raw: string): boolean {
  return /^AIX1\.[A-F0-9]{16}\.[A-F0-9]{16}$/.test(raw.trim());
}

export function getOrCreateDeviceId(): string {
  const key = 'al_ikhlas_device_id';
  try {
    let existing = localStorage.getItem(key);
    if (!existing || !/^[a-zA-Z0-9_\-]{6,64}$/.test(existing)) {
      existing = `dev-${generateUuid().replace(/-/g, '').slice(0, 12)}`;
      localStorage.setItem(key, existing);
    }
    return existing;
  } catch {
    return 'dev-browser-temp';
  }
}
