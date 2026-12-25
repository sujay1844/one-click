import { describe, expect, it } from 'vitest'
import { buyInTurn, buyTogether, openShop } from '../src/engine/checkout'

const clicks = (...keys: string[]) => keys.map((idempotencyKey) => ({ buyer: 'you', idempotencyKey }))

describe('two clicks', () => {
  it('make one order only when they carry the same key', () => {
    expect(buyInTurn(openShop(9), clicks('a', 'a'), true).shop.orders).toHaveLength(1)
    expect(buyInTurn(openShop(9), clicks('a', 'b'), true).shop.orders).toHaveLength(2)
    expect(buyInTurn(openShop(9), clicks('a', 'a'), false).shop.orders).toHaveLength(2)
  })

  it('get the first order back on a repeat', () => {
    expect(buyInTurn(openShop(9), clicks('a', 'a', 'a'), true).replies.at(-1)).toEqual({ status: 'repeated', orderId: 1 })
  })
})

describe('two buyers and one lamp', () => {
  const rivals = [{ buyer: 'you', idempotencyKey: 'a' }, { buyer: 'them', idempotencyKey: 'b' }]
  const race = (lockRow: boolean) => {
    const { moves, ...rest } = buyTogether(openShop(1), rivals, lockRow)
    return { ...rest, moves: moves.map(({ buyer, does, stock }) => `${buyer} ${does} ${stock}`) }
  }

  it('both read 1 and both write 0 without a lock', () => {
    const { shop, moves } = race(false)
    expect(moves).toEqual(['you reads 1', 'them reads 1', 'you writes 0', 'them writes 0'])
    expect(shop.orders).toHaveLength(2)
  })

  it('take turns with a lock, so the second finds none', () => {
    const { replies, moves } = race(true)
    expect(moves).toEqual(['you reads 1', 'them waits 1', 'you writes 0', 'them reads 0', 'them leaves 0'])
    expect(replies.map(({ status }) => status)).toEqual(['created', 'sold-out'])
  })
})
