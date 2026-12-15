import { canonicalBytes } from './canonical-json.mjs';

// WebCrypto is available in Node 20+, Deno, Bun and every current
// browser, so the same code verifies records in a CLI or a web page.

function subtle() {
  const crypto = globalThis.crypto;

  if (!crypto?.subtle) {
    throw new Error('WebCrypto (globalThis.crypto.subtle) is not available');
  }

  return crypto.subtle;
}

export const HEX_DIGEST = /^[a-f0-9]{64}$/;

export function toHex(bytes) {
  let hex = '';

  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0');
  }

  return hex;
}

export function fromHex(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || !/^[a-f0-9]*$/.test(hex)) {
    throw new TypeError('Expected lowercase hexadecimal');
  }

  const bytes = new Uint8Array(hex.length / 2);

  for (let index = 0; index < bytes.length; index++) {
    bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }

  return bytes;
}

export async function sha256(bytes) {
  return new Uint8Array(await subtle().digest('SHA-256', bytes));
}

export async function sha256Hex(bytes) {
  return toHex(await sha256(bytes));
}

// SHA-256 of the RFC 8785 canonical form, as lowercase hex.
export async function digestJson(value) {
  return sha256Hex(canonicalBytes(value));
}
