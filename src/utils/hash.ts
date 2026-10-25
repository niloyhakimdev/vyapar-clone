import CryptoJS from 'crypto-js';

const PIN_SALT = 'hisabghor_secure_salt_v1';

export function legacyHashSecret(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a:${(hash >>> 0).toString(16)}`;
}

export function hashSecret(value: string): string {
  const salted = `${PIN_SALT}:${value}`;
  const digest = CryptoJS.SHA256(salted).toString(CryptoJS.enc.Hex);
  return `sha256:${digest}`;
}

export function verifySecret(inputPin: string, storedHash: string): boolean {
  if (storedHash.startsWith('sha256:')) {
    return hashSecret(inputPin) === storedHash;
  }
  if (storedHash.startsWith('fnv1a:')) {
    return legacyHashSecret(inputPin) === storedHash;
  }
  return inputPin === storedHash;
}
