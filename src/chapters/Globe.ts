import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import world from 'world-atlas/land-110m.json'
import type { Place } from '../engine/geo'

const topology = world as unknown as Topology<{ land: GeometryCollection }>
const LAND = feature(topology, topology.objects.land)
const GRATICULE = geoGraticule10()
const SPHERE = { type: 'Sphere' } as const

const point = ({ lon, lat }: Place): [number, number] => [lon, lat]

const COLORS = { sea: '#063e4e', land: '#9cc1c8', grid: '#0b5164', route: '#e9f5f6', click: '#ff5a1f' }

export const drawGlobe = (canvas: HTMLCanvasElement, home: Place, server: Place, progress: number) => {
  const ratio = Math.min(devicePixelRatio, 2)
  const { clientWidth: width, clientHeight: height } = canvas
  if (!width || !height) return
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
  }
  const context = canvas.getContext('2d')!
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, width, height)

  const along = geoInterpolate(point(home), point(server))
  const distance = geoDistance(point(home), point(server))
  const here = along(progress)
  // Look a little ahead of the light, and stand closer when the trip is short.
  const [lon, lat] = along(0.5 + (progress - 0.5) * 0.6)
  const radius = Math.min(width, height) * 0.46
  const reach = Math.max(0.42, Math.min(1, 1.5 * Math.sin(Math.min(Math.PI / 2, distance / 2))))
  const projection = geoOrthographic().rotate([-lon, -lat * 0.85]).translate([width / 2, height / 2]).scale(radius / reach).clipAngle(90)
  const path = geoPath(projection, context)

  const fill = (shape: Parameters<typeof path>[0], color: string) => {
    context.beginPath(); path(shape); context.fillStyle = color; context.fill()
  }
  const stroke = (shape: Parameters<typeof path>[0], color: string, lineWidth: number, dash: number[] = []) => {
    context.beginPath(); path(shape); context.strokeStyle = color; context.lineWidth = lineWidth; context.setLineDash(dash); context.stroke()
  }
  const line = (from: [number, number], to: [number, number]) => ({ type: 'LineString' as const, coordinates: [from, to] })

  fill(SPHERE, COLORS.sea)
  stroke(GRATICULE, COLORS.grid, 1)
  fill(LAND, COLORS.land)
  context.lineCap = 'round'
  stroke(line(here, point(server)), COLORS.route, 2, [2, 7])
  stroke(line(point(home), here), COLORS.click, 5)

  const visible = (place: [number, number]) => geoDistance(place, [lon, lat * 0.85]) < Math.PI / 2
  const dot = (place: [number, number], size: number, color: string) => {
    if (!visible(place)) return
    const [x, y] = projection(place)!
    context.beginPath(); context.arc(x, y, size, 0, 2 * Math.PI); context.fillStyle = color; context.fill()
  }
  const label = (place: Place, other: Place) => {
    if (!visible(point(place))) return
    const [x, y] = projection(point(place))!
    const [otherX, otherY] = projection(point(other))!
    const leftward = x < otherX
    context.font = '600 16px "Archivo Variable", sans-serif'
    const textWidth = context.measureText(place.name).width
    const beside = leftward ? x - textWidth - 16 : x + 16
    // The picture fades out at its edges, so a label with no room beside its dot goes above or below it.
    const edge = width * 0.07 + 6
    const start = Math.max(edge, Math.min(width - textWidth - edge, beside))
    const middle = start === beside ? y : y + (y < otherY ? -28 : 28)
    context.fillStyle = '#032a36'
    context.fillRect(start - 6, middle - 13, textWidth + 12, 26)
    context.fillStyle = COLORS.route
    context.textBaseline = 'middle'
    context.fillText(place.name, start, middle + 1)
  }
  ;[home, server].forEach((place) => dot(point(place), 6, COLORS.route))
  label(home, server)
  if (server.name !== home.name) label(server, home)
  dot(here, 11, COLORS.click)
}
