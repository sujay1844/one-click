import { FIGURES } from './figures'

export interface Leaf {
  kind: 'leaf'
  id: number
  keys: number[]
}

export interface Branch {
  kind: 'branch'
  id: number
  keys: number[]
  children: Node[]
}

export type Node = Leaf | Branch

export interface Tree {
  root: Node
  order: number
  nextId: number
}

export interface Step {
  nodeId: number
  comparisons: number
  childIndex: number | null
}

/** `order` is the most keys a page can hold before it splits. */
export const createTree = (order: number): Tree => ({
  root: { kind: 'leaf', id: 0, keys: [] },
  order,
  nextId: 1,
})

/** Binary search for the first key greater than `key`, counting comparisons. */
const upperBound = (keys: number[], key: number) => {
  let low = 0
  let high = keys.length
  let comparisons = 0
  while (low < high) {
    const mid = (low + high) >> 1
    comparisons++
    if (key < keys[mid]) high = mid
    else low = mid + 1
  }
  return { index: low, comparisons }
}

export const search = (tree: Tree, key: number): { found: boolean; path: Step[] } => {
  const path: Step[] = []
  let node = tree.root
  while (node.kind === 'branch') {
    const { index, comparisons } = upperBound(node.keys, key)
    path.push({ nodeId: node.id, comparisons, childIndex: index })
    node = node.children[index]
  }
  const { index, comparisons } = upperBound(node.keys, key)
  path.push({ nodeId: node.id, comparisons, childIndex: null })
  return { found: node.keys[index - 1] === key, path }
}

interface Inserted {
  node: Node
  split: { key: number; right: Node } | null
  nextId: number
  splitIds: number[]
}

const insertInto = (node: Node, key: number, order: number, nextId: number): Inserted => {
  const { index } = upperBound(node.keys, key)

  if (node.kind === 'leaf') {
    if (node.keys[index - 1] === key) return { node, split: null, nextId, splitIds: [] }
    const keys = node.keys.toSpliced(index, 0, key)
    if (keys.length <= order) return { node: { ...node, keys }, split: null, nextId, splitIds: [] }
    const middle = keys.length >> 1
    const right: Leaf = { kind: 'leaf', id: nextId, keys: keys.slice(middle) }
    return {
      node: { ...node, keys: keys.slice(0, middle) },
      split: { key: right.keys[0], right },
      nextId: nextId + 1,
      splitIds: [node.id, right.id],
    }
  }

  const child = insertInto(node.children[index], key, order, nextId)
  const replaced = node.children.with(index, child.node)
  if (!child.split) return { ...child, node: { ...node, children: replaced } }

  const keys = node.keys.toSpliced(index, 0, child.split.key)
  const children = replaced.toSpliced(index + 1, 0, child.split.right)
  if (keys.length <= order) {
    return { node: { ...node, keys, children }, split: null, nextId: child.nextId, splitIds: child.splitIds }
  }

  const middle = keys.length >> 1
  const right: Branch = {
    kind: 'branch',
    id: child.nextId,
    keys: keys.slice(middle + 1),
    children: children.slice(middle + 1),
  }
  return {
    node: { ...node, keys: keys.slice(0, middle), children: children.slice(0, middle + 1) },
    split: { key: keys[middle], right },
    nextId: child.nextId + 1,
    splitIds: [...child.splitIds, node.id, right.id],
  }
}

export const insert = (tree: Tree, key: number): { tree: Tree; splitIds: number[] } => {
  const { node, split, nextId, splitIds } = insertInto(tree.root, key, tree.order, tree.nextId)
  if (!split) return { tree: { ...tree, root: node, nextId }, splitIds }
  const root: Branch = { kind: 'branch', id: nextId, keys: [split.key], children: [node, split.right] }
  return { tree: { ...tree, root, nextId: nextId + 1 }, splitIds: [...splitIds, root.id] }
}

export const levels = (tree: Tree): Node[][] => {
  const rows: Node[][] = [[tree.root]]
  while (rows[rows.length - 1][0].kind === 'branch') {
    rows.push(rows[rows.length - 1].flatMap((node) => (node.kind === 'branch' ? node.children : [])))
  }
  return rows
}

/** Pages read to reach one row, given how many keys fit on a page. */
export const depthFor = (rows: number, fanOut: number) =>
  rows <= 1 ? 1 : Math.max(1, Math.ceil(Math.log(rows) / Math.log(fanOut) - 1e-9))

/** A PostgreSQL index on 64-bit numbers, with its default page size and fill. */
export const FULL_SIZE = { pageBytes: 8192, leafEntries: FIGURES.leafEntries.value, innerEntries: FIGURES.innerEntries.value }

export interface Stop {
  /** How many pages this level has, and which of them is on the route. */
  pages: number
  page: number
  /** How many entries that page holds, and which of them to follow. */
  entries: number
  slot: number
}

const stopsAbove = (total: number, index: number, capacity: number): Stop[] => {
  const pages = Math.ceil(total / capacity)
  const page = Math.floor(index / capacity)
  const stop = { pages, page, entries: Math.min(capacity, total - page * capacity), slot: index % capacity }
  return pages === 1 ? [stop] : [...stopsAbove(pages, page, FULL_SIZE.innerEntries), stop]
}

/** The route from the root to one row of a full-size index, found by counting so a billion rows need not be stored. */
export const routeTo = (rows: number, row: number) => stopsAbove(rows, row, FULL_SIZE.leafEntries)
