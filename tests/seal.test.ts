import { describe, expect, it } from 'vitest'
import { flipBit, open, seal, shakeHands } from '../src/engine/seal'

describe('sealing the order', () => {
  it('gives both sides the same secret, and never sends it', async () => {
    const { yourSecret, shopSecret, yourPublicKey, shopPublicKey } = await shakeHands()
    expect(yourSecret).toEqual(shopSecret)
    expect(yourPublicKey).not.toEqual(yourSecret)
    expect(shopPublicKey).not.toEqual(yourSecret)
  })

  it('opens untouched, and refuses any single changed bit', async () => {
    const { key } = await shakeHands()
    const order = new TextEncoder().encode('one lamp')
    const sealed = await seal(order, key)
    expect(await open(sealed, key)).toEqual(order)
    for (let bit = 0; bit < sealed.bytes.length * 8; bit++) expect(await open(flipBit(sealed, bit), key)).toBeNull()
  })

  it('cannot be opened with someone else’s key', async () => {
    const [mine, theirs] = await Promise.all([shakeHands(), shakeHands()])
    expect(await open(await seal(new Uint8Array([1]), mine.key), theirs.key)).toBeNull()
  })
})
