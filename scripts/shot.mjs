// node scripts/shot.mjs <chapter> <progress,progress,...> [WIDTHxHEIGHT] [javascript to run first]
import { chromium } from '@playwright/test'

const [chapter, progresses = '0.5', size = '1440x900', script] = process.argv.slice(2)
const [width, height] = size.split('x').map(Number)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] })
const page = await browser.newPage({ viewport: { width, height } })
page.on('console', (message) => message.type() === 'error' && console.log('console:', message.text()))
page.on('pageerror', (error) => console.log('page error:', error.message))
await page.goto(process.env.URL ?? 'http://localhost:5200/')
await page.waitForFunction(() => document.fonts.ready)
if (chapter !== 'shop') {
  await page.locator('.buy').click({ delay: 90 })
  await page.locator(`#${chapter}`).waitFor()
}
if (script) console.log('script:', await page.evaluate(script))
for (const progress of progresses.split(',')) {
  if (chapter !== 'shop') {
    await page.evaluate(([id, p]) => {
      const section = document.getElementById(id)
      scrollTo(0, section.offsetTop + (section.offsetHeight - innerHeight) * p)
    }, [chapter, Number(progress)])
  }
  await page.waitForTimeout(450)
  const file = `shots/${chapter}-${progress}-${size}.png`
  await page.screenshot({ path: file })
  console.log(file)
}
await browser.close()
