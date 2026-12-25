import { describe, expect, it } from 'vitest'
import { bounce, countPresses } from '../src/engine/bounce'
import { buy, buyTogether, openShop } from '../src/engine/checkout'
import { decodeName, encodeAnswer, encodeQuery } from '../src/engine/dns'
import { runEventLoop, slice, type Task } from '../src/engine/eventLoop'
import { simulateFleet, type Policy } from '../src/engine/loadBalancer'

describe('contact bounce', () => {
  it('always settles closed, and a long enough lockout reports one press', () => {
    for (let seed = 0; seed < 200; seed++) {
      const edges = bounce(seed, 1500)
      expect(edges[edges.length - 1].closed).toBe(true)
      expect(countPresses(edges, 1500)).toBe(1)
      expect(countPresses(edges, 0)).toBeGreaterThan(3)
    }
  })
})

describe('checkout', () => {
  const click = { buyer: 'you', idempotencyKey: 'k1' }

  it('makes one order from two clicks only when keys are used', () => {
    const twice = (useKeys: boolean) => buy(buy(openShop(5), click, useKeys).shop, click, useKeys)
    expect(twice(true).shop.orders).toHaveLength(1)
    expect(twice(true).reply).toEqual({ status: 'repeated', orderId: 1 })
    expect(twice(false).shop.orders).toHaveLength(2)
  })

  it('sells the last item twice without a row lock', () => {
    const rivals = [click, { buyer: 'them', idempotencyKey: 'k2' }]
    expect(buyTogether(openShop(1), rivals, true).shop.orders).toHaveLength(1)
    expect(buyTogether(openShop(1), rivals, false).shop.orders).toHaveLength(2)
  })
})

describe('dns', () => {
  it('encodes a query byte for byte', () => {
    const hex = Buffer.from(encodeQuery('example.com', 0x1234).bytes).toString('hex')
    expect(hex).toBe('123401000001000000000000076578616d706c6503636f6d0000010001')
  })

  it('follows the compression pointer in an answer and labels every byte', () => {
    const { bytes, fields } = encodeAnswer('shop.example.com', 1, '192.0.2.7', 300)
    const pointer = fields.filter(({ name }) => name === 'Name')[1]
    expect(decodeName(bytes, pointer.start)).toEqual({ name: 'shop.example.com', next: pointer.end })
    expect([...bytes.slice(-4)]).toEqual([192, 0, 2, 7])
    expect(fields.reduce((sum, field) => sum + field.end - field.start, 0)).toBe(bytes.length)
  })
})

describe('event loop', () => {
  const task = (id: string, arrives: number, duration: number, priority: Task['priority'] = 'normal'): Task => ({
    id, label: id, arrives, duration, priority,
  })

  it('makes a click wait for a running task, then puts it first', () => {
    const ran = runEventLoop([task('long', 0, 200), task('timer', 5, 10), task('click', 50, 4, 'input')])
    expect(ran.map(({ id }) => id)).toEqual(['long', 'click', 'timer'])
    expect(ran[1].waited).toBe(150)
  })

  it('answers sooner when the long task yields', () => {
    const ran = runEventLoop([...slice(task('long', 0, 200), 16), task('click', 50, 4, 'input')])
    expect(ran.find(({ id }) => id === 'click')!.waited).toBeLessThanOrEqual(16)
    expect(ran.reduce((sum, { duration }) => sum + duration, 0)).toBe(204)
  })
})

describe('load balancer', () => {
  const average = (policy: Policy) => {
    const runs = Array.from({ length: 40 }, (_, seed) =>
      simulateFleet({ servers: 20, steps: 400, arrivalsPerStep: 9, finishChance: 0.5, policy, seed }).worstQueue)
    return runs.reduce((a, b) => a + b) / runs.length
  }

  it('gets much shorter queues from two choices than from one', () => {
    expect(average('two-choices')).toBeLessThan(average('random') / 2)
  })

  it('sends nothing to a dead server', () => {
    const { history } = simulateFleet({ servers: 4, steps: 50, arrivalsPerStep: 2, finishChance: 0.6, policy: 'round-robin', seed: 1, kill: { server: 2, step: 20 } })
    expect(history.slice(20).every((queues) => queues[2] === 0)).toBe(true)
  })
})
