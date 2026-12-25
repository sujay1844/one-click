// node scripts/smoothness.mjs [WIDTHxHEIGHT] [CPU slowdown]: scrolls every layer and reports frame times.
import { chromium } from '@playwright/test'

const [width, height] = (process.argv[2] ?? '1440x900').split('x').map(Number)
const slowdown = Number(process.argv[3] ?? 1)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] })
const page = await browser.newPage({ viewport: { width, height } })
await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slowdown })
await page.goto(process.env.URL ?? 'http://localhost:4199/')
await page.locator('.buy').click({ delay: 90 })
await page.locator('#ending').waitFor()
const rows = await page.evaluate(async () => {
  const results = []
  for (const section of document.querySelectorAll('.chapter')) {
    const gaps = []
    const frames = 80
    const from = section.offsetTop - innerHeight / 2
    const distance = section.offsetHeight
    let last = await new Promise(requestAnimationFrame)
    for (let i = 0; i <= frames; i++) {
      scrollTo(0, from + (distance * i) / frames)
      const now = await new Promise(requestAnimationFrame)
      gaps.push(now - last)
      last = now
    }
    gaps.sort((a, b) => a - b)
    results.push({ layer: section.id, median: gaps[40].toFixed(1), p95: gaps[76].toFixed(1), worst: gaps.at(-1).toFixed(1) })
  }
  return results
})
console.table(rows)
await browser.close()
