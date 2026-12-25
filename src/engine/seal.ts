/** A real key exchange and real authenticated encryption, using the browser's own cryptography. */

export interface Handshake {
  curve: string
  yourPublicKey: Uint8Array
  shopPublicKey: Uint8Array
  yourSecret: Uint8Array
  shopSecret: Uint8Array
  key: CryptoKey
}

export interface Sealed {
  nonce: Uint8Array<ArrayBuffer>
  bytes: Uint8Array<ArrayBuffer>
}

type Curve = AlgorithmIdentifier | EcKeyGenParams

const CURVES: { name: string; algorithm: Curve }[] = [
  { name: 'X25519', algorithm: { name: 'X25519' } },
  { name: 'P-256', algorithm: { name: 'ECDH', namedCurve: 'P-256' } },
]

const agree = async (algorithm: Curve, name: string): Promise<Handshake> => {
  const makeKeys = async () => (await crypto.subtle.generateKey(algorithm, true, ['deriveBits'])) as CryptoKeyPair
  const [you, shop] = await Promise.all([makeKeys(), makeKeys()])
  const derive = async (mine: CryptoKey, theirs: CryptoKey) =>
    new Uint8Array(await crypto.subtle.deriveBits({ name: mine.algorithm.name, public: theirs }, mine, 256))
  const publicBytes = async (key: CryptoKey) => new Uint8Array(await crypto.subtle.exportKey('raw', key))
  const yourSecret = await derive(you.privateKey, shop.publicKey)
  const material = await crypto.subtle.importKey('raw', yourSecret, 'HKDF', false, ['deriveKey'])
  return {
    curve: name,
    yourPublicKey: await publicBytes(you.publicKey),
    shopPublicKey: await publicBytes(shop.publicKey),
    yourSecret,
    shopSecret: await derive(shop.privateKey, you.publicKey),
    key: await crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: new TextEncoder().encode('one click') },
      material, { name: 'AES-GCM', length: 128 }, false, ['encrypt', 'decrypt'],
    ),
  }
}

/** X25519 where the browser has it, P-256 where it does not. TLS 1.3 allows either. */
export const shakeHands = () =>
  agree(CURVES[0].algorithm, CURVES[0].name).catch(() => agree(CURVES[1].algorithm, CURVES[1].name))

export const seal = async (plain: Uint8Array<ArrayBuffer>, key: CryptoKey): Promise<Sealed> => {
  const nonce = crypto.getRandomValues(new Uint8Array(12))
  return { nonce, bytes: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain)) }
}

export const flipBit = ({ nonce, bytes }: Sealed, bit: number): Sealed => ({
  nonce,
  bytes: bytes.map((byte, index) => (index === bit >> 3 ? byte ^ (1 << (bit & 7)) : byte)),
})

/** The opened bytes, or null if anything was altered on the way. */
export const open = async ({ nonce, bytes }: Sealed, key: CryptoKey) =>
  crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, bytes).then((plain) => new Uint8Array(plain), () => null)

export const toHex = (bytes: ArrayLike<number>) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'))
