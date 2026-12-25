import { CanvasTexture, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace, Vector2, WebGLRenderer } from 'three'
import { createLampScene } from './LampScene'

/** Two photographs of the lamp, off and on, so the screen can change from one to the other a row at a time. */
const photograph = (width: number, height: number, amount: number) => {
  const source = document.createElement('canvas')
  const lamp = createLampScene(source, { framing: 'centered', size: [width, height] })
  lamp?.light(amount)
  const copy = document.createElement('canvas')
  copy.width = source.width
  copy.height = source.height
  copy.getContext('2d')!.drawImage(source, 0, 0)
  lamp?.dispose()
  const texture = new CanvasTexture(copy)
  texture.magFilter = NearestFilter
  texture.generateMipmaps = false
  texture.minFilter = NearestFilter
  texture.colorSpace = SRGBColorSpace
  return texture
}

const FRAGMENT = /* glsl */ `
  uniform sampler2D before, after;
  uniform vec2 size, center;
  uniform float zoom, scan;
  varying vec2 at;

  void main() {
    vec2 screen = at * size;
    vec2 pixel = center * size + (screen - center * size) / zoom;
    vec2 cell = floor(pixel) + 0.5;
    vec2 inside = fract(pixel);
    float refreshed = step(1.0 - cell.y / size.y, scan);
    vec3 color = mix(texture2D(before, cell / size).rgb, texture2D(after, cell / size).rgb, refreshed);

    float third = inside.x * 3.0;
    vec3 stripe = vec3(step(third, 1.0), step(1.0, third) * step(third, 2.0), step(2.0, third));
    float edge = smoothstep(0.03, 0.09, fract(third)) * smoothstep(0.97, 0.91, fract(third))
               * smoothstep(0.02, 0.07, inside.y) * smoothstep(0.98, 0.93, inside.y);
    float closeness = smoothstep(5.0, 16.0, zoom);
    vec3 lit = pow(color, vec3(1.0 / 1.25)) * stripe * edge * 1.15;
    gl_FragColor = vec4(mix(color, lit, closeness), 1.0);
    #include <colorspace_fragment>
  }
`

export const createPixelScene = (canvas: HTMLCanvasElement) => {
  const context = canvas.getContext('webgl2')
  if (!context) return null
  const renderer = new WebGLRenderer({ canvas, context })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const uniforms = {
    before: { value: null as CanvasTexture | null },
    after: { value: null as CanvasTexture | null },
    size: { value: new Vector2(1, 1) },
    center: { value: new Vector2(0.53, 0.6) },
    zoom: { value: 1 },
    scan: { value: 0 },
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: FRAGMENT,
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), material)
  const scene = new Scene().add(quad)
  const camera = new OrthographicCamera()

  const releasePhotos = () => { uniforms.before.value?.dispose(); uniforms.after.value?.dispose() }

  /** `zoom` is how many screen pixels one lamp pixel covers; `scan` is how far down the refresh has got. */
  const show = (zoom: number, scan: number) => {
    uniforms.zoom.value = zoom
    // While zoomed in only a few rows are visible, so sweep those rather than the whole screen.
    const middle = 1 - uniforms.center.value.y
    uniforms.scan.value = scan <= 0 ? -1 : scan >= 1 ? 2 : middle + (scan - middle) / zoom
    renderer.render(scene, camera)
  }

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    renderer.setSize(width, height, false)
    uniforms.size.value.set(width, height)
    releasePhotos()
    uniforms.before.value = photograph(width, height, 0)
    uniforms.after.value = photograph(width, height, 1)
  }

  const dispose = () => {
    releasePhotos()
    quad.geometry.dispose()
    material.dispose()
    renderer.dispose()
  }
  resize()
  return { show, resize, dispose }
}
