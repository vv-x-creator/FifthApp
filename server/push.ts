import type { PushAddress } from '../src/notify/protocol.ts';

/** The Web Push standards: RFC 8291 (encryption), RFC 8188 (its format) and RFC 8292 (proof of sender). */
type Bytes = Uint8Array<ArrayBuffer>;
const text = (s: string) => new TextEncoder().encode(s) as Bytes;

export const toBase64Url = (bytes: Bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromBase64Url = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

function join(...parts: Bytes[]): Bytes {
  const all = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

async function hkdf(secret: Bytes, salt: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

const CURVE = { name: 'ECDH', namedCurve: 'P-256' };

/** Encrypts a message so that only the browser it's for can read it, not the push service in between. */
export async function encrypt(
  message: string,
  to: Pick<PushAddress, 'p256dh' | 'auth'>,
  // Given only by tests, to compare with the example in the standard.
  own?: CryptoKeyPair,
  salt = crypto.getRandomValues(new Uint8Array(16)),
): Promise<Bytes> {
  const pair = own ?? await crypto.subtle.generateKey(CURVE, true, ['deriveBits']) as CryptoKeyPair;
  const theirs = fromBase64Url(to.p256dh);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer);
  const publicKey = await crypto.subtle.importKey('raw', theirs, CURVE, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: publicKey }, pair.privateKey, 256));
  const secret = await hkdf(shared, fromBase64Url(to.auth), join(text('WebPush: info\0'), theirs, ours), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(secret, salt, text('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(secret, salt, text('Content-Encoding: nonce\0'), 12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(text(message), new Uint8Array([2]))));
  const recordSize = new Uint8Array([0, 0, 16, 0]);
  return join(salt, recordSize, new Uint8Array([ours.length]), ours, sealed);
}

const SIGNING = { name: 'ECDSA', namedCurve: 'P-256' };
export interface ServerKeys { publicKey: string; privateKey: JsonWebKey }

export async function newServerKeys(): Promise<ServerKeys> {
  const pair = await crypto.subtle.generateKey(SIGNING, true, ['sign', 'verify']) as CryptoKeyPair;
  return {
    publicKey: toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer)),
    privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey) as JsonWebKey,
  };
}

/** Proves to the push service that the message comes from the server the player said yes to. */
export async function authorization(endpoint: string, keys: ServerKeys, contact: string, now: number): Promise<string> {
  const part = (value: object) => toBase64Url(text(JSON.stringify(value)));
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: contact };
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`;
  const key = await crypto.subtle.importKey('jwk', keys.privateKey, SIGNING, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(unsigned)));
  return `vapid t=${unsigned}.${toBase64Url(signature)}, k=${keys.publicKey}`;
}
