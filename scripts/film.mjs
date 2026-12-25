// node scripts/film.mjs [clip name ...]: renders the demo film frame by frame from a running server.
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const FPS = 30
const SIZE = { width: 1440, height: 900 }
const URL = process.env.URL ?? 'http://localhost:5200/'
const OUT = 'shots/film'

// The same shopper in every clip, so the receipt adds up from one to the next. London, not wherever this computer is.
const SHOPPER = { holdMs: 92, addressKnownBy: 'nobody' }
const TIME_ZONE = 'Europe/London'

// [name, section, from, to, seconds]
const CLIPS = [
  ['01-shop', 'shop', 0, 0, 2],
  ['02-press', 'pressed', 0, 0, 2],
  ['03-switch', 'switch', 0, 0.36, 5],
  ['04-queue', 'queue', 0.05, 1, 3.5],
  ['05-target', 'target', 0, 1, 4],
  ['06-name', 'name', 0, 1, 4],
  ['07-secret', 'secret', 0, 1, 4.5],
  ['08-bytes', 'bytes', 0.1, 0.95, 4],
  ['09-glass', 'glass', 0, 1, 5],
  ['10-crowd', 'crowd', 0, 1, 4],
  ['11-once', 'once', 0, 1, 4],
  ['12-page', 'page', 0, 1, 4],
  ['13-promise', 'promise', 0, 1, 5],
  ['14-electrons', 'electrons', 0, 1, 7],
  ['15-light', 'light', 0.34, 1, 8],
  ['16-ending', 'ending', 0, 0, 3.5],
]
const wanted = process.argv.slice(2)
const queue = CLIPS.filter(([name]) => !wanted.length || wanted.some((part) => name.includes(part)))
mkdirSync(OUT, { recursive: true })
const ease = (t) => t * t * (3 - 2 * t)

const film = async (browser, [name, section, from, to, seconds]) => {
  const page = await browser.newPage({ viewport: SIZE, timezoneId: TIME_ZONE })
  await page.goto(URL)
  await page.waitForFunction(() => document.fonts.ready)
  await page.addStyleTag({ content: 'html { scrollbar-width: none } *, *::before { transition: none !important }' })
  if (section !== 'shop') await page.locator('.buy').click({ delay: 92 })
  if (!['shop', 'pressed'].includes(section)) await page.locator(`#${section}`).waitFor()
  await page.evaluate((shopper) => window.oneClick.getState().change(shopper), SHOPPER)
  const frames = `${OUT}/${name}`
  rmSync(frames, { recursive: true, force: true })
  mkdirSync(frames, { recursive: true })
  const count = Math.round(seconds * FPS)
  for (let frame = 0; frame < count; frame++) {
    if (!['shop', 'pressed'].includes(section)) {
      const progress = from + (to - from) * ease(frame / (count - 1))
      await page.evaluate(([id, p]) => new Promise((done) => {
        const element = document.getElementById(id)
        scrollTo(0, element.offsetTop + (element.offsetHeight - innerHeight) * p)
        requestAnimationFrame(() => requestAnimationFrame(done))
      }), [section, progress])
    }
    if (frame === 0) await page.waitForTimeout(700)
    await page.screenshot({ path: `${frames}/${String(frame).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 })
  }
  await page.close()
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', FPS, '-i', `${frames}/%04d.jpg`, '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', `${OUT}/${name}.mp4`])
  rmSync(frames, { recursive: true })
  console.log(name)
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] })
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let clip = queue.shift(); clip; clip = queue.shift()) await film(browser, clip)
}))
await browser.close()

writeFileSync(`${OUT}/list.txt`, CLIPS.map(([name]) => `file '${name}.mp4'`).join('\n'))
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${OUT}/list.txt`, '-c', 'copy', '-movflags', '+faststart', 'one-click-demo.mp4'])
