/**
 * Pure deterministic PIN hashing and profile key derivation.
 * Runs synchronously across both HTTPS and plain-HTTP local origins
 * (where Web Crypto `crypto.subtle` may be unavailable).
 */
function fnv1a64Hex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function normalizeStudentName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function hashPin(studentName: string, pin: string): string {
  const norm = normalizeStudentName(studentName);
  return fnv1a64Hex(`medtrack:pin:v2:${norm}:${pin}`);
}

export function computeProfileKey(studentName: string, pinHash: string): string {
  const norm = normalizeStudentName(studentName) || 'student';
  const slug = norm.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'student';
  const shortHash = fnv1a64Hex(`${norm}:${pinHash}`).slice(0, 8);
  return `${slug}-${shortHash}`;
}

export function createUniqueStudentId(studentName: string): string {
  const slug =
    normalizeStudentName(studentName)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 12) || 'stu';
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${slug}-${rand}`;
}

export function fastDigest(input: string): string {
  return fnv1a64Hex(input);
}
