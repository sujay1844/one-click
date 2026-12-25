import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createTree, FULL_SIZE, insert, levels, routeTo, search, type Node, type Stop, type Tree } from '../engine/btree'
import { createRandom } from '../engine/random'
import { progressOf, useProgress } from '../state/scroll'
import { Chapter } from '../ui/Chapter'
import { Action, Choice, Result, Slider } from '../ui/controls'
import './Page.css'

type Point = [x: number, y: number]

const LAMP = 500
const ORDER = 4
const FIRST = 22
const MOST = 62
const WIDTH = 480
const CELL = 50
const GAP = 12
const OPEN_WIDTH = ORDER * CELL + (ORDER + 1) * GAP
const HEIGHT = 64
const CELL_TOP = 16
const CAPTION_Y = 622

/** New products arrive all over the catalog, and every other one lands near the lamp. */
const PRODUCTS = (() => {
  const random = createRandom(4)
  const drawn = Array.from({ length: MOST * 3 }, (_, index) =>
    index > FIRST && index % 2 ? LAMP - 40 + Math.floor(random() * 80) : 100 + Math.floor(random() * 900))
  return [...new Set([LAMP, ...drawn])].slice(0, MOST)
})()

const grow = (tree: Tree, keys: number[]) =>
  keys.reduce((grown, key) => {
    const { tree: next, splitIds } = insert(grown.tree, key)
    return { tree: next, splitIds: [...grown.splitIds, ...splitIds] }
  }, { tree, splitIds: [] as number[] })

const lengthOf = ([a, b]: [Point, Point]) => Math.hypot(b[0] - a[0], b[1] - a[1])

/** The part of a route covered so far. */
const walk = (points: Point[], share: number): Point[] => {
  const legs = points.slice(1).map((point, index): [Point, Point] => [points[index], point])
  const total = legs.reduce((sum, leg) => sum + lengthOf(leg), 0)
  const covered = legs.reduce((state, leg) => {
    const length = lengthOf(leg)
    const part = length === 0 ? 0 : Math.min(1, state.left / length)
    if (part === 0) return state
    const [[ax, ay], [bx, by]] = leg
    return { left: state.left - length * part, points: [...state.points, [ax + (bx - ax) * part, ay + (by - ay) * part] as Point] }
  }, { left: total * share, points: [points[0]] })
  return covered.points
}

/** Moves the click along one leg of the route per level, and says what it is doing there. */
const useRoute = (legs: Point[][], captions: string[]) => {
  const trail = useRef<SVGPolylineElement>(null)
  const dot = useRef<SVGCircleElement>(null)
  const caption = useRef<SVGTextElement>(null)
  const arrival = useRef<SVGGElement>(null)

  const draw = (progress: number) => {
    const at = Math.min(1, progress / 0.92) * legs.length
    const level = Math.min(legs.length - 1, Math.floor(at))
    const points = [...legs.slice(0, level).flat(), ...walk(legs[level], at - level)]
    const [x, y] = points.at(-1)!
    trail.current!.setAttribute('points', points.map((point) => point.join(',')).join(' '))
    dot.current!.setAttribute('cx', String(x))
    dot.current!.setAttribute('cy', String(y))
    caption.current!.textContent = captions[level]
    arrival.current!.style.visibility = at >= legs.length ? 'visible' : 'hidden'
  }
  useProgress('page', draw)
  useLayoutEffect(() => draw(progressOf('page')))
  return { trail, dot, caption, arrival }
}

const Route = ({ route }: { route: ReturnType<typeof useRoute> }) => (
  <>
    <polyline ref={route.trail} className="click-line" strokeWidth="5" strokeLinejoin="round" />
    <circle ref={route.dot} className="click-dot" r="10" />
    <text ref={route.caption} x={WIDTH / 2} y={CAPTION_Y} textAnchor="middle" />
  </>
)

interface Placed {
  node: Node
  x: number
  y: number
  width: number
  open: boolean
}

const place = (tree: Tree, path: number[]): Placed[][] => {
  const rows = levels(tree)
  const pitch = Math.min(200, 490 / (rows.length - 1))
  const top = 34 + (490 - pitch * (rows.length - 1)) / 2
  return rows.map((row, level) => {
    const share = row.length > 1 ? Math.min(44, (WIDTH - 8 - OPEN_WIDTH) / (row.length - 1)) : 0
    const space = Math.min(8, share * 0.35)
    const left = (WIDTH - OPEN_WIDTH - share * (row.length - 1)) / 2
    const openAt = row.findIndex(({ id }) => id === path[level])
    return row.map((node, index) => ({
      node,
      x: left + index * share + (index > openAt ? OPEN_WIDTH - share + space : 0),
      y: top + level * pitch,
      width: index === openAt ? OPEN_WIDTH : share - space,
      open: index === openAt,
    }))
  })
}

const cellX = (index: number) => GAP + index * (CELL + GAP)
const middle = ({ x, width }: Placed) => x + width / 2
/** Where the pointer to a child leaves its parent: the gap between two keys, if there is room to show it. */
const exitX = (parent: Placed, child: number) => (parent.open ? parent.x + cellX(child) - GAP / 2 : middle(parent))

const TreePage = ({ page: { node, x, y, width, open }, justSplit }: { page: Placed; justSplit: boolean }) => (
  <g className="tree-page">
    <g style={{ transform: `translate(${x}px, ${y}px)` }}>
      <rect className={justSplit ? 'face just-split' : 'face'} height={HEIGHT} style={{ width }} />
      {open
        ? Array.from({ length: ORDER }, (_, index) => (
            <g key={index}>
              <rect className={index < node.keys.length ? 'solid' : 'hush'} x={cellX(index)} y={CELL_TOP} width={CELL} height={HEIGHT - CELL_TOP - 12} />
              {index < node.keys.length && <text className="on-solid" x={cellX(index) + CELL / 2} y={HEIGHT / 2 + 8} textAnchor="middle">{node.keys[index]}</text>}
            </g>
          ))
        : node.keys.map((key, index) => (
            <rect key={key} className="solid" x={width * 0.2} y={9 + index * 12} width={width * 0.6} height="7" />
          ))}
    </g>
  </g>
)

const compared = ({ keys }: Node, child: number) => {
  if (child === 0) return `${LAMP} is below ${keys[0]}, so go left`
  if (keys[child - 1] === LAMP) return `it says ${LAMP}, so go right of it`
  if (child === keys.length) return `${LAMP} is past ${keys[child - 1]}, so go right`
  return `${LAMP} is between ${keys[child - 1]} and ${keys[child]}`
}

const TinyIndex = ({ tree, splitIds }: { tree: Tree; splitIds: number[] }) => {
  const { path } = search(tree, LAMP)
  const rows = place(tree, path.map(({ nodeId }) => nodeId))
  const opened = rows.map((row) => row.find(({ open }) => open)!)
  const leaf = opened.at(-1)!
  const lampX = leaf.x + cellX(leaf.node.keys.indexOf(LAMP))

  const legs = opened.map((page, level): Point[] => {
    const { childIndex } = path[level]
    const aisle = page.y + CELL_TOP / 2
    const enter: Point[] = [[middle(page), page.y - (level === 0 ? 24 : 0)], [middle(page), aisle]]
    if (childIndex === null) return [...enter, [lampX + CELL / 2, aisle]]
    const exit = exitX(page, childIndex)
    const next = opened[level + 1]
    return [...enter, [exit, aisle], [exit, page.y + HEIGHT], [middle(next), next.y]]
  })
  const captions = opened.map(({ node }, level) => {
    const { childIndex } = path[level]
    return `Page ${level + 1}: ${childIndex === null ? 'here is your lamp' : compared(node, childIndex)}`
  })
  const route = useRoute(legs, captions)

  return (
    <svg viewBox="0 0 480 640" className="fill" role="img" aria-label={`An index ${rows.length} levels tall. Your click goes from the top page down to the page that holds product ${LAMP}.`}>
      {rows.slice(0, -1).map((row, level) => {
        const children = rows[level + 1]
        return row.map((parent) => parent.node.kind === 'branch' && parent.node.children.map((child, index) => {
          const target = children.find(({ node }) => node.id === child.id)!
          return <path key={child.id} className="part" opacity={parent.open ? 0.8 : 0.35} d={`M${exitX(parent, index)} ${parent.y + HEIGHT} L${middle(target)} ${target.y}`} />
        }))
      })}
      {rows.flat().map((page) => <TreePage key={page.node.id} page={page} justSplit={splitIds.includes(page.node.id)} />)}
      <Route route={route} />
      <g ref={route.arrival}>
        <rect className="click-dot" x={lampX} y={leaf.y + CELL_TOP} width={CELL} height={HEIGHT - CELL_TOP - 12} />
        <text className="on-solid" x={lampX + CELL / 2} y={leaf.y + HEIGHT / 2 + 8} textAnchor="middle">{LAMP}</text>
      </g>
    </svg>
  )
}

const FULL = { left: 20, width: 440, height: 50 }
const slotX = (slot: number) => FULL.left + 4 + ((slot + 0.5) / FULL_SIZE.leafEntries) * (FULL.width - 8)
const count = (value: number, noun: string) => `${value.toLocaleString('en-US')} ${noun}${value === 1 ? '' : 's'}`

const entryMarks = ({ entries }: Stop, y: number) =>
  Array.from({ length: entries }, (_, slot) => `M${slotX(slot).toFixed(2)} ${y + 6}v${FULL.height - 12}`).join('')

const FullIndex = ({ stops }: { stops: Stop[] }) => {
  const pitch = Math.min(170, 480 / (stops.length - 1))
  const top = 54 + (480 - pitch * (stops.length - 1)) / 2
  const yOf = (level: number) => top + level * pitch
  const legs = stops.map(({ slot }, level): Point[] => {
    const above = yOf(level) - 12
    const x = slotX(slot)
    const start: Point = [level === 0 ? WIDTH / 2 : slotX(stops[level - 1].slot), above]
    if (level === stops.length - 1) return [start, [x, above], [x, yOf(level) + FULL.height]]
    return [start, [x, above], [x, yOf(level + 1) - 12]]
  })
  const captions = stops.map(({ slot, entries }, level) =>
    `Page ${level + 1}: entry ${slot + 1} of ${entries}${level === stops.length - 1 ? ', your lamp' : ''}`)
  const route = useRoute(legs, captions)

  return (
    <svg viewBox="0 0 480 640" className="fill" role="img" aria-label={`A full-size index with ${stops.length} levels: ${stops.map(({ pages }) => count(pages, 'page')).join(', then ')}`}>
      {stops.map((stop, level) => {
        const y = yOf(level)
        const right = FULL.left + FULL.width
        return (
          <g key={level}>
            {level < stops.length - 1 && <polygon className="zoom" points={`${slotX(stop.slot)},${y + FULL.height} ${right},${yOf(level + 1)} ${FULL.left},${yOf(level + 1)}`} />}
            <rect className="face" x={FULL.left} y={y} width={FULL.width} height={FULL.height} />
            <path className="line" d={entryMarks(stop, y)} strokeWidth="0.7" />
          </g>
        )
      })}
      <Route route={route} />
      {stops.map(({ pages }, level) => {
        const onRight = level > 0 && slotX(stops[level - 1].slot) < WIDTH / 2
        return <text key={level} x={onRight ? FULL.left + FULL.width : FULL.left} y={yOf(level) - 24} textAnchor={onRight ? 'end' : 'start'}>{count(pages, 'page')}</text>
      })}
      <g ref={route.arrival} />
    </svg>
  )
}

const memory = (pages: number) => {
  const bytes = pages * FULL_SIZE.pageBytes
  return bytes < 1024 ** 2 ? `${bytes / 1024} kB` : `${Math.round(bytes / 1024 ** 2)} MB`
}

const growth = (before: Tree, after: Tree, splitIds: number[], added: number[]) => {
  const height = levels(after).length
  const arrived = added.length === 1 ? `Product ${added[0]} went in.` : `${added.length} products went in.`
  if (height > levels(before).length) return `${arrived} The top page was full and split, so the tree is now ${height} levels tall.`
  if (splitIds.length === 0) return `${arrived} There was room, so nothing else moved.`
  return `${arrived} ${splitIds.length > 2 ? 'Full pages' : 'A full page'} split in two.`
}

const START = (() => {
  const { tree } = grow(createTree(ORDER), PRODUCTS.slice(0, FIRST))
  return { tree, products: FIRST, splitIds: [] as number[], said: `${FIRST} products, and any one of them is ${levels(tree).length} pages away.` }
})()

export const Page = () => {
  const [fullSize, setFullSize] = useState(false)
  const [power, setPower] = useState(9)
  const [{ tree, products, splitIds, said }, setIndex] = useState(START)
  const rows = 10 ** power
  const stops = useMemo(() => routeTo(rows, Math.floor(rows * 0.6180339)), [rows])
  const above = stops.slice(0, -1).reduce((sum, { pages }) => sum + pages, 0)

  const add = (amount: number) => {
    const added = PRODUCTS.slice(products, products + amount)
    const grown = grow(tree, added)
    setIndex({
      tree: grown.tree,
      products: products + added.length,
      splitIds: amount === 1 ? grown.splitIds : [],
      said: growth(tree, grown.tree, grown.splitIds, added),
    })
  }

  return (
    <Chapter
      id="page"
      ground="rack"
      title="One lamp among a billion rows"
      screens={4}
      body={
        <>
          <p>The database keeps product numbers in sorted blocks called pages. The top page says which page to look at next, and so on down to the one that holds your lamp{!fullSize && `, product ${LAMP}`}.</p>
          <p>A full page splits in two and adds an entry to the page above. This is a B-tree. Real pages hold hundreds of entries, so the tree stays very short.</p>
        </>
      }
      controls={
        <>
          <Choice label="Show" value={fullSize} options={[{ value: false, label: 'A tiny index' }, { value: true, label: 'A full-size one' }]} onChange={setFullSize} />
          {fullSize ? (
            <>
              <Slider label="Rows" value={power} min={3} max={9} reading={rows.toLocaleString('en-US')} onChange={setPower} />
              <Result>{stops.length} pages of 8 kB each to reach any row. {above === 1 ? `The one above the bottom takes ${memory(above)}` : `The ${above.toLocaleString('en-US')} above the bottom take ${memory(above)}`}, so {above === 1 ? 'it normally stays' : 'they normally stay'} in memory.</Result>
            </>
          ) : (
            <>
              {products === MOST ? <Action onClick={() => setIndex(START)}>Start with {FIRST} products again</Action> : (
                <div className="pair">
                  <Action onClick={() => add(1)}>Add a product</Action>
                  <Action onClick={() => add(10)}>Add ten</Action>
                </div>
              )}
              <Result>{said}</Result>
            </>
          )}
        </>
      }
    >
      {fullSize ? <FullIndex stops={stops} /> : <TinyIndex tree={tree} splitIds={splitIds} />}
    </Chapter>
  )
}
