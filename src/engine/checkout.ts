/** Two safeguards every shop needs: one order per click, and one buyer per item. */

export interface Request {
  buyer: string
  idempotencyKey: string
}

export interface Shop {
  stock: number
  orders: { id: number; buyer: string }[]
  seen: Record<string, number>
}

export type Reply = { status: 'created' | 'repeated'; orderId: number } | { status: 'sold-out' }

export const openShop = (stock: number): Shop => ({ stock, orders: [], seen: {} })

const place = (shop: Shop, request: Request, stockAsRead: number): { shop: Shop; reply: Reply } => {
  if (stockAsRead <= 0) return { shop, reply: { status: 'sold-out' } }
  const orderId = shop.orders.length + 1
  return {
    shop: {
      stock: stockAsRead - 1,
      orders: [...shop.orders, { id: orderId, buyer: request.buyer }],
      seen: { ...shop.seen, [request.idempotencyKey]: orderId },
    },
    reply: { status: 'created', orderId },
  }
}

export const buy = (shop: Shop, request: Request, useKeys: boolean) => {
  const earlier = shop.seen[request.idempotencyKey]
  if (useKeys && earlier) return { shop, reply: { status: 'repeated', orderId: earlier } as Reply }
  return place(shop, request, shop.stock)
}

/** Requests that arrive one after another. */
export const buyInTurn = (shop: Shop, requests: Request[], useKeys: boolean) =>
  requests.reduce<{ shop: Shop; replies: Reply[] }>(
    (state, request) => {
      const { shop: next, reply } = buy(state.shop, request, useKeys)
      return { shop: next, replies: [...state.replies, reply] }
    },
    { shop, replies: [] },
  )

export interface Move {
  buyer: string
  does: 'reads' | 'waits' | 'writes' | 'leaves'
  /** The stock on the row once this move is over. */
  stock: number
}

/** Requests that arrive together and take turns, one move each. A row lock is held from a buyer's read to their write. */
export const buyTogether = (opening: Shop, requests: Request[], lockRow: boolean) => {
  const read = new Map<Request, number>()
  const replies = new Map<Request, Reply>()
  const moves: Move[] = []
  let shop = opening
  let holder: Request | null = null

  const act = (request: Request): Move['does'] => {
    if (lockRow && holder && holder !== request) return 'waits'
    if (!read.has(request)) {
      holder = request
      read.set(request, shop.stock)
      return 'reads'
    }
    const placed = place(shop, request, read.get(request)!)
    shop = placed.shop
    holder = null
    replies.set(request, placed.reply)
    return placed.reply.status === 'sold-out' ? 'leaves' : 'writes'
  }

  while (replies.size < requests.length) {
    for (const request of requests.filter((each) => !replies.has(each))) {
      const does = act(request)
      moves.push({ buyer: request.buyer, does, stock: shop.stock })
    }
  }
  return { shop, replies: requests.map((request) => replies.get(request)!), moves }
}
