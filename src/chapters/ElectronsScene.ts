import {
  type BufferGeometry, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Fog, Group, HemisphereLight,
  IcosahedronGeometry, InstancedMesh, LatheGeometry, type Material, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  Path, PCFShadowMap, PerspectiveCamera, Scene, Shape, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { createRandom } from '../engine/random'

/** Lengths are in channel spacings. A layer is drawn at roughly its true proportion to that spacing. */
export const LAYERS = 321
export const ORDER_LAYER = 188
const STACK = LAYERS / 3
const PITCH = 0.3
const JOINT = 0.55
const PLATE = 0.18
const COLUMNS = 24
const ROWS = 8
const ROW_GAP = Math.sqrt(3) / 2
const RADIUS = 0.35
const FRONT = 0.13
const BACK = (ROWS - 1) * ROW_GAP + 0.55
const HALF = COLUMNS / 2 + 0.55
const LIFT = 26
const DOTS_PER_LEVEL = 22
const DOT = 0.0125

const CLICK = new Color('#ff5a1f')
const PALE = new Color('#e9d3f1')

/** From the outside in: what a drill hole is lined with. */
const RINGS = [
  { inner: 0.305, outer: RADIUS, top: 0.016, color: '#6a4180' },
  { inner: 0.228, outer: 0.305, top: -0.022, color: '#34153f' },
  { inner: 0.204, outer: 0.228, top: 0.016, color: '#fbf0ff' },
  { inner: 0.13, outer: 0.204, top: -0.022, color: '#7d5491' },
  { inner: 0, outer: 0.13, top: 0.01, color: '#4a2659' },
]
const TRAP = 0.2665
const CHANNEL = 0.167

const heightOf = (layer: number) => layer * PITCH + Math.floor(layer / STACK) * JOINT
const CUT = heightOf(ORDER_LAYER)
const TOP = heightOf(LAYERS - 1) + PLATE / 2

export interface Frame {
  /** 0 to 1 through the chapter. */
  progress: number
  /** Charge in each of the order's cells, in levels. Null if the order never got here. */
  charges: number[] | null
  /** The share of the canvas, from the bottom up, hidden behind the chart. */
  covered: number
  /** 0 when the charge is at rest, 1 when it is moving fastest and many electrons are crossing at once. */
  stir: number
}

export interface ElectronsScene {
  draw: (frame: Frame) => void
  resize: () => void
  /** Where the named parts of the cell are on the canvas, in CSS pixels. */
  locate: (radius: number, angle: number) => { x: number; y: number }
  dispose: () => void
}

const smooth = (from: number, to: number, value: number) => MathUtils.smoothstep(value, from, to)

const channelsIn = (rows: number[]) =>
  rows.flatMap((row) => Array.from({ length: COLUMNS }, (_, column) => ({
    x: column - (COLUMNS - 1) / 2 + (row % 2) * 0.5,
    z: -row * ROW_GAP,
  })))

const ALL_CHANNELS = channelsIn(Array.from({ length: ROWS }, (_, row) => row))

/** A layer seen from above, cut along its front edge so the first row of channels stands proud. */
const plateShape = (withHoles: boolean) => {
  const chord = Math.sqrt(RADIUS ** 2 - FRONT ** 2)
  const angle = Math.asin(FRONT / RADIUS)
  const shape = new Shape()
  shape.moveTo(-HALF, BACK)
  shape.lineTo(-HALF, -FRONT)
  channelsIn([0]).forEach(({ x }) => {
    shape.lineTo(x - chord, -FRONT)
    shape.absarc(x, 0, RADIUS, Math.PI + angle, -angle, true)
  })
  shape.lineTo(HALF, -FRONT)
  shape.lineTo(HALF, BACK)
  if (withHoles) {
    shape.holes.push(...ALL_CHANNELS.slice(COLUMNS).map(({ x, z }) => new Path().absarc(x, -z, RADIUS - 0.01, 0, Math.PI * 2)))
  }
  return shape
}

const extrude = (shape: Shape, height: number, curveSegments: number) =>
  new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments }).rotateX(-Math.PI / 2)

const ringGeometry = ({ inner, outer, top }: (typeof RINGS)[number], segments: number) => {
  const profile = inner === 0
    ? [new Vector2(outer, -0.12), new Vector2(outer, top), new Vector2(0, top)]
    : [new Vector2(outer, -0.12), new Vector2(outer, top), new Vector2(inner, top), new Vector2(inner, -0.12)]
  // Repeating each corner keeps the edges hard.
  return new LatheGeometry(profile.flatMap((point, i) => (i % (profile.length - 1) ? [point, point] : [point])), segments)
}

const instanced = (geometry: BufferGeometry, material: Material, places: { x?: number; y?: number; z?: number }[]) => {
  const mesh = new InstancedMesh(geometry, material, places.length)
  const matrix = new Matrix4()
  places.forEach(({ x = 0, y = 0, z = 0 }, i) => mesh.setMatrixAt(i, matrix.makeTranslation(x, y, z)))
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  return mesh
}

interface Shot { at: number; target: Vector3; turn: number; tilt: number; high: number; wide: number; lens: number }

export const createElectronsScene = (canvas: HTMLCanvasElement, focus: number): ElectronsScene | null => {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true })
  if (!context) return null
  const renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: true })
  // Always 2, even on screens that need 1: the layers are thinner than a pixel from far away and would shimmer.
  renderer.setPixelRatio(2)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.shadowMap.autoUpdate = false

  const scene = new Scene()
  const fog = new Fog('#3c1b4b')
  scene.fog = fog
  const camera = new PerspectiveCamera(26, 1, 0.1, 500)
  const random = createRandom(7)

  const plateMaterial = new MeshLambertMaterial({ color: '#ffffff' })
  const gapMaterial = new MeshLambertMaterial({ color: '#3d1a4b' })
  const channelMaterial = new MeshLambertMaterial({ color: '#87589c' })
  const markMaterial = new MeshBasicMaterial({ color: CLICK, fog: false })
  const dotMaterial = new MeshLambertMaterial({ color: '#ffffff' })
  const ringMaterials = RINGS.map(({ color }) => new MeshLambertMaterial({ color }))

  const lower = new Group()
  const upper = new Group()
  scene.add(lower, upper)

  const plate = extrude(plateShape(false), PLATE, 7)
  const holed = extrude(plateShape(true), PLATE, 24)
  const column = new CylinderGeometry(RADIUS - 0.012, RADIUS - 0.012, 1, 72, 1, true).translate(0, 0.5, 0)

  const shades = Array.from({ length: LAYERS }, (_, layer) => {
    const lightness = [0.74, 0.8, 0.86][Math.floor(layer / STACK)] + (random() - 0.5) * 0.07
    return new Color().setHSL(0.8, 0.3, lightness)
  })

  const stackLayers = (group: Group, layers: number[], bottom: number, top: number) => {
    const plates = instanced(plate, plateMaterial, layers.map((layer) => ({ y: heightOf(layer) - PLATE / 2 })))
    layers.forEach((layer, i) => plates.setColorAt(i, shades[layer]))
    const gaps = new Mesh(extrude(plateShape(false), top - bottom, 7), gapMaterial)
    gaps.scale.x = 0.994
    gaps.position.set(0, bottom, -0.07)
    gaps.castShadow = gaps.receiveShadow = true
    const columns = instanced(column, channelMaterial, channelsIn([0]))
    columns.scale.y = top - bottom
    columns.position.y = bottom
    group.add(plates, gaps, columns)
    return plates
  }

  const below = Array.from({ length: ORDER_LAYER }, (_, i) => ORDER_LAYER - 1 - i)
  const above = Array.from({ length: LAYERS - ORDER_LAYER - 1 }, (_, i) => ORDER_LAYER + 1 + i)
  const platesBelow = stackLayers(lower, below, 0, CUT - 0.12)
  const platesAbove = stackLayers(upper, above, CUT + 0.01, TOP - PLATE)

  const capShade = shades[ORDER_LAYER]
  const cap = new Mesh(holed, new MeshLambertMaterial({ color: '#b592c4' }))
  cap.position.y = CUT - PLATE
  const roof = new Mesh(holed, new MeshLambertMaterial({ color: capShade }))
  roof.position.y = TOP - PLATE
  ;[cap, roof].forEach((mesh) => { mesh.receiveShadow = true; mesh.castShadow = true })
  lower.add(cap)
  upper.add(roof, instanced(new CylinderGeometry(RADIUS - 0.012, RADIUS - 0.012, 0.3, 32), channelMaterial, ALL_CHANNELS.map(({ x, z }) => ({ x, z, y: TOP - 0.1 }))))

  const linings = new Group()
  linings.position.y = CUT
  // Only the reader's cell and its neighbors are ever seen close up, so only they get smooth curves and shadows.
  RINGS.forEach((ring, i) => {
    const distant = instanced(ringGeometry(ring, 28), ringMaterials[i], ALL_CHANNELS.slice(2 * COLUMNS))
    distant.castShadow = false
    linings.add(
      instanced(ringGeometry(ring, 128), ringMaterials[i], [ALL_CHANNELS[focus]]),
      instanced(ringGeometry(ring, 80), ringMaterials[i], ALL_CHANNELS.slice(0, 2 * COLUMNS).toSpliced(focus, 1)),
      distant,
    )
  })
  lower.add(linings)

  const mark = instanced(new CylinderGeometry(RADIUS + 0.015, RADIUS + 0.015, PLATE + 0.06, 96, 1, true), markMaterial, channelsIn([0]))
  mark.position.y = CUT
  mark.castShadow = false
  mark.receiveShadow = false
  scene.add(mark)

  const seats = Array.from({ length: 7.5 * DOTS_PER_LEVEL }, (_, i) => ({
    angle: i * 2.399963 + random() * 0.1,
    across: ((i * 0.7548777) % 1 - 0.5) * 0.048,
    wait: ((i * 0.5698403) % 1 - 0.5) * 0.045,
  }))
  const dots = Array.from({ length: COLUMNS }, (_, cell) => {
    const mesh = new InstancedMesh(new IcosahedronGeometry(DOT, [0, 2, 3][Math.max(0, 2 - Math.abs(cell - focus))]), dotMaterial, seats.length)
    mesh.castShadow = cell === focus
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    return mesh
  })
  const strangerMaterial = new MeshLambertMaterial({ color: PALE })
  const strangers = [ALL_CHANNELS.slice(COLUMNS, 2 * COLUMNS), ALL_CHANNELS.slice(2 * COLUMNS)].map((channels, i) => {
    const mesh = instanced(new IcosahedronGeometry(DOT, i ? 0 : 1), strangerMaterial, channels.flatMap(({ x, z }) => {
      const turn = random() * 6
      return seats.slice(0, Math.floor(random() * 8) * DOTS_PER_LEVEL).map(({ angle, across }) => ({
        x: x + Math.cos(angle + turn) * (TRAP + across), y: -0.01, z: z + Math.sin(angle + turn) * (TRAP + across),
      }))
    }))
    mesh.castShadow = false
    return mesh
  })
  const row = new Group().add(...dots, ...strangers)
  row.position.y = CUT
  scene.add(row)

  const key = new DirectionalLight('#fff6ff', 2.7)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.radius = 3
  const rim = new DirectionalLight('#b98be0', 1.1)
  rim.position.set(60, 30, 10)
  const fill = new HemisphereLight('#e8d6ff', '#3a1748', 1.0)
  scene.add(key, key.target, rim, fill)

  const focusX = channelsIn([0])[focus].x
  const shots: Shot[] = [
    { at: 0, target: new Vector3(0, TOP * 0.7, -3), turn: 0.62, tilt: 0.7, high: 42, wide: 26, lens: 58 },
    { at: 0.3, target: new Vector3(focusX + 0.5, CUT + 0.6, 0), turn: 0.5, tilt: 0.3, high: 7, wide: 6, lens: 40 },
    { at: 0.5, target: new Vector3(focusX, CUT, -1.2), turn: 0.34, tilt: 0.6, high: 3.4, wide: 3, lens: 32 },
    { at: 0.66, target: new Vector3(focusX, CUT, 0), turn: 0.2, tilt: 1.02, high: 0.4, wide: 0.47, lens: 26 },
    { at: 1, target: new Vector3(focusX, CUT, 0), turn: -0.15, tilt: 1.02, high: 0.38, wide: 0.45, lens: 26 },
  ]

  let last: Frame = { progress: 0, charges: null, covered: 0, stir: 0 }
  let drawnCharges: number[] | null | undefined
  let size = { width: 1, height: 1 }
  let lit = { reach: Infinity, target: new Vector3(), lift: 0, charges: drawnCharges }

  const aim = ({ progress, covered }: Frame) => {
    const next = Math.max(1, shots.findIndex(({ at }) => at >= progress))
    const [from, to] = [shots[next - 1], shots[next]]
    const t = smooth(from.at, to.at, progress)
    const mix = (a: number, b: number) => MathUtils.lerp(a, b, t)
    const grow = (a: number, b: number) => Math.exp(mix(Math.log(a), Math.log(b)))
    const aspect = size.width / size.height
    camera.fov = mix(from.lens, to.lens)
    const half = Math.tan(MathUtils.degToRad(camera.fov / 2))
    const clear = 1 - covered * smooth(0.5, 0.66, progress)
    const distance = Math.max(grow(from.high, to.high) / (half * clear), grow(from.wide, to.wide) / (half * aspect))
    // Moving the target as fast as the zoom keeps the descent from overshooting.
    const settle = from.at === 0 ? 1 - (1 - t) ** 2 : t
    const target = from.target.clone().lerp(to.target, settle)
    const [turn, tilt] = [mix(from.turn, to.turn), mix(from.tilt, to.tilt)]
    const outward = new Vector3(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt))
    camera.position.copy(target).addScaledVector(outward, distance)
    camera.lookAt(target)
    camera.aspect = aspect
    camera.near = distance / 40
    camera.far = distance * 6
    const shift = (size.height * (1 - clear)) / 2
    camera.setViewOffset(size.width, size.height, 0, shift, size.width, size.height)
    camera.updateMatrixWorld()
    // Layers are listed outward from the cut, so the ones too far away to see can be left off the end.
    const inView = Math.ceil(distance * 5) + 50
    platesBelow.count = Math.min(below.length, inView)
    platesAbove.count = Math.min(above.length, inView)
    fog.near = distance * 0.75
    fog.far = distance * 2.2

    light(target, distance * half * 1.7)
  }

  /** Shadows cost as much as the picture, so they are redrawn only once the view has moved a good way or something else has. */
  const light = (target: Vector3, reach: number) => {
    const moved = Math.abs(Math.log(reach / lit.reach)) > 0.15 || target.distanceTo(lit.target) > reach * 0.1
    if (!moved && upper.position.y === lit.lift && drawnCharges === lit.charges) return
    lit = { reach, target, lift: upper.position.y, charges: drawnCharges }
    renderer.shadowMap.needsUpdate = true
    key.target.position.copy(target)
    key.position.copy(target).add(new Vector3(-0.62, 0.72, 0.62).multiplyScalar(reach * 2.5))
    Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: reach * 0.1, far: reach * 6 })
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.normalBias = reach * 0.0012
  }

  const placeDots = ({ charges, stir }: Frame) => {
    if (charges === drawnCharges) return
    drawnCharges = charges
    const matrix = new Matrix4()
    const color = new Color()
    channelsIn([0]).forEach(({ x, z }, cell) => seats.forEach(({ angle, across, wait }, i) => {
      const crossed = charges ? smooth(0, 1, (charges[cell] * DOTS_PER_LEVEL - i) / (1 + 14 * stir)) : 0
      const radius = MathUtils.lerp(CHANNEL + wait, TRAP + across, crossed)
      const y = Math.sin(crossed * Math.PI) * 0.035 - 0.01
      dots[cell].setMatrixAt(i, matrix.makeTranslation(x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius))
      dots[cell].setColorAt(i, color.lerpColors(PALE, CLICK, smooth(0.1, 0.6, crossed)))
    }))
    dots.forEach((mesh) => {
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    })
  }

  const draw = (frame: Frame) => {
    last = frame
    const { progress, charges } = frame
    const open = smooth(0.34, 0.52, progress)
    upper.position.y = open ** 2 * LIFT
    upper.visible = progress < 0.62
    linings.visible = row.visible = open > 0
    mark.visible = charges !== null && progress < 0.66
    mark.scale.y = Math.max(0.001, 1 - smooth(0.56, 0.66, progress))
    if (open > 0) placeDots(frame)
    aim(frame)
    renderer.render(scene, camera)
  }

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    size = { width, height }
    renderer.setSize(width, height, false)
    draw(last)
  }

  const locate = (radius: number, angle: number) => {
    const point = new Vector3(focusX + Math.cos(angle) * radius, CUT, -Math.sin(angle) * radius).project(camera)
    return { x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height }
  }

  const dispose = () => {
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return
      object.geometry.dispose()
      ;[object.material].flat().forEach((material: Material) => material.dispose())
      if (object instanceof InstancedMesh) object.dispose()
    })
    key.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }

  return { draw, resize, locate, dispose }
}
