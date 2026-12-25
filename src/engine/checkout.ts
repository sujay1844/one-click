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

/** Requests that arrive together. Without a row lock they all read the stock before any of them writes it. */
export const buyTogether = (shop: Shop, requests: Request[], lockRow: boolean) => {
  const stockEveryoneRead = shop.stock
  return requests.reduce<{ shop: Shop; replies: Reply[] }>(
    (state, request) => {
      const { shop: next, reply } = place(state.shop, request, lockRow ? state.shop.stock : stockEveryoneRead)
      return { shop: next, replies: [...state.replies, reply] }
    },
    { shop, replies: [] },
  )
}
