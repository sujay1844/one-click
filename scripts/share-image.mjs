// node scripts/share-image.mjs: photographs the ending as a 1200x630 link preview.
import { chromium } from '@playwright/test'

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.goto(process.env.URL ?? 'http://localhost:5200/')
await page.locator('.buy').click({ delay: 92 })
await page.locator('#ending').waitFor()
await page.addStyleTag({ content: `
  .clock, .receipt, .ending-actions, .to-scale, .ending-copy p { display: none !important }
  .ending-copy { width: 460px !important }
  .ending-copy h2 { font-size: 128px !important }
` })
await page.evaluate(() => {
  document.querySelector('#ending-title').textContent = 'One Click'
  document.querySelector('#ending').scrollIntoView()
})
await page.waitForTimeout(700)
await page.screenshot({ path: 'public/share.png' })
await browser.close()
