import {
  ACESFilmicToneMapping, AmbientLight, Color, CylinderGeometry, DirectionalLight, DoubleSide, LatheGeometry, Mesh,
  MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Scene, SphereGeometry,
  SpotLight, Vector2, WebGLRenderer,
} from 'three'

const GROUND = new Color('#e3e8ec')
const NIGHT = new Color('#262b33')
const CLICK = new Color('#ff5a1f')

export interface LampScene {
  /** 0 is off in daylight, 1 is on in a dark room. */
  light: (amount: number) => void
  resize: () => void
  dispose: () => void
}

export const createLampScene = (canvas: HTMLCanvasElement): LampScene => {
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.toneMapping = ACESFilmicToneMapping

  const scene = new Scene()
  const camera = new PerspectiveCamera(28, 1, 0.1, 60)

  const roomMaterial = new MeshStandardMaterial({ color: GROUND, roughness: 0.95 })
  const table = new Mesh(new PlaneGeometry(60, 60), roomMaterial)
  table.rotation.x = -Math.PI / 2
  table.receiveShadow = true
  const wall = new Mesh(new PlaneGeometry(60, 40), roomMaterial)
  wall.position.set(0, 10, -3.2)
  wall.receiveShadow = true

  const enamel = new MeshStandardMaterial({ color: '#1b2027', roughness: 0.32, metalness: 0.25, side: DoubleSide })
  const steel = new MeshStandardMaterial({ color: '#aeb6bd', roughness: 0.25, metalness: 0.9 })
  const glass = new MeshStandardMaterial({ color: '#f4f6f7', roughness: 0.2, emissive: CLICK, emissiveIntensity: 0 })

  const base = new Mesh(new CylinderGeometry(0.78, 0.82, 0.12, 96), enamel)
  base.position.y = 0.06
  const stem = new Mesh(new CylinderGeometry(0.035, 0.035, 2.5, 32), steel)
  stem.position.y = 1.35
  const profile = Array.from({ length: 33 }, (_, i) => {
    const angle = (i / 32) * (Math.PI / 2)
    return new Vector2(1.17 * Math.sin(angle), 0.86 * Math.cos(angle))
  })
  const shade = new Mesh(new LatheGeometry(profile, 128), enamel)
  shade.position.y = 2.25
  const bulb = new Mesh(new SphereGeometry(0.24, 48, 32), glass)
  bulb.position.y = 2.4
  const lamp = [base, stem, shade]
  lamp.forEach((mesh) => { mesh.castShadow = true; mesh.receiveShadow = true })

  const day = new DirectionalLight('#ffffff', 2.6)
  day.position.set(-5, 8, 6)
  day.castShadow = true
  day.shadow.mapSize.set(2048, 2048)
  day.shadow.radius = 8
  Object.assign(day.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 })
  const ambient = new AmbientLight('#dfe8f2', 1.5)
  const glow = new PointLight(CLICK, 0, 14, 1.6)
  glow.position.y = 2.2
  const pool = new SpotLight('#ff8a52', 0, 12, 1.15, 0.6, 1.4)
  pool.position.y = 2.45
  pool.target.position.set(0, 0, 0)
  scene.add(table, wall, ...lamp, bulb, day, ambient, glow, pool, pool.target)

  let amount = 0
  const render = () => renderer.render(scene, camera)

  const light = (next: number) => {
    amount = next
    roomMaterial.color.lerpColors(GROUND, NIGHT, amount * 0.55)
    day.intensity = 2.6 * (1 - amount * 0.94)
    ambient.intensity = 1.5 * (1 - amount * 0.8)
    glass.emissiveIntensity = amount * 4
    glow.intensity = amount * 14
    pool.intensity = amount * 60
    render()
  }

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    renderer.setSize(width, height, false)
    const aspect = width / height
    camera.aspect = aspect
    camera.position.set(0, 2.1, aspect < 0.8 ? 14 : 10.5)
    camera.lookAt(0, 1.55, 0)
    // Slide the picture, not the camera, so the lamp stays square-on beside the copy.
    if (aspect >= 0.8) camera.setViewOffset(width, height, -width * 0.12, 0, width, height)
    else camera.setViewOffset(width, height, 0, height * 0.14, width, height)
    camera.updateProjectionMatrix()
    render()
  }

  const dispose = () => {
    scene.traverse((object) => object instanceof Mesh && object.geometry.dispose())
    ;[roomMaterial, enamel, steel, glass].forEach((material) => material.dispose())
    renderer.dispose()
  }

  resize()
  light(0)
  return { light, resize, dispose }
}
