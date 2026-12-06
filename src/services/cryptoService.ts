const ITERATIONS = 150_000;
const VERIFIER_PLAINTEXT = 'FALINE_VERIFIER_V1';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getSubtle(): SubtleCrypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API indisponível neste ambiente.');
  }
  return globalThis.crypto.subtle;
}

export function generateSalt(length = 16): Uint8Array {
  const salt = new Uint8Array(length);
  globalThis.crypto.getRandomValues(salt);
  return salt;
}

export async function deriveAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const subtle = getSubtle();
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptTextWithKey(plainText: string, key: CryptoKey): Promise<string> {
  const subtle = getSubtle();
  const iv = generateSalt(12);
  const encoded = new TextEncoder().encode(plainText);
  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encoded,
  );
  const combined = new Uint8Array(iv.length + cipherBuffer.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipherBuffer), iv.length);
  return toBase64(combined);
}

export async function decryptTextWithKey(payloadBase64: string, key: CryptoKey): Promise<string> {
  const subtle = getSubtle();
  const combined = fromBase64(payloadBase64);
  if (combined.length < 13) {
    throw new Error('Dados cifrados inválidos.');
  }
  const iv = combined.slice(0, 12);
  const ciphertext = combined.slice(12);
  const plainBuffer = await subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource,
  );
  return new TextDecoder().decode(plainBuffer);
}

export async function createPasswordVerifier(password: string): Promise<{
  saltBase64: string;
  verifierBase64: string;
}> {
  const salt = generateSalt(16);
  const key = await deriveAesKey(password, salt);
  const verifierBase64 = await encryptTextWithKey(VERIFIER_PLAINTEXT, key);
  return {
    saltBase64: toBase64(salt),
    verifierBase64,
  };
}

export async function verifyPasswordAndDeriveKey(
  password: string,
  saltBase64: string,
  verifierBase64: string,
): Promise<CryptoKey | null> {
  try {
    const salt = fromBase64(saltBase64);
    const key = await deriveAesKey(password, salt);
    const decrypted = await decryptTextWithKey(verifierBase64, key);
    if (decrypted !== VERIFIER_PLAINTEXT) return null;
    return key;
  } catch {
    return null;
  }
}

export interface EncryptedBackupEnvelope {
  app: 'Faline';
  version: 1;
  algorithm: 'PBKDF2-SHA256-AES-GCM';
  createdAt: string;
  salt: string;
  payload: string;
}

export async function encryptBackupWithPassword(
  jsonContent: string,
  password: string,
): Promise<EncryptedBackupEnvelope> {
  const salt = generateSalt(16);
  const key = await deriveAesKey(password, salt);
  const payload = await encryptTextWithKey(jsonContent, key);
  return {
    app: 'Faline',
    version: 1,
    algorithm: 'PBKDF2-SHA256-AES-GCM',
    createdAt: new Date().toISOString(),
    salt: toBase64(salt),
    payload,
  };
}

export async function decryptBackupWithPassword(
  envelope: EncryptedBackupEnvelope,
  password: string,
): Promise<string> {
  if (
    !envelope ||
    envelope.app !== 'Faline' ||
    envelope.version !== 1 ||
    !envelope.salt ||
    !envelope.payload
  ) {
    throw new Error('Arquivo de backup inválido ou incompatível.');
  }
  const salt = fromBase64(envelope.salt);
  const key = await deriveAesKey(password, salt);
  try {
    return await decryptTextWithKey(envelope.payload, key);
  } catch {
    throw new Error('Senha incorreta ou arquivo de backup corrompido.');
  }
}
