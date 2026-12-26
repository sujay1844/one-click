import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { CHAPTERS } from '../src/engine/timeline'

const watchForErrors = (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  return errors
}

const goTo = async (page: Page, id: string, progress = 0.5) => {
  await page.evaluate(([chapter, p]) => {
    const section = document.getElementById(chapter as string)!
    scrollTo(0, section.offsetTop + (section.offsetHeight - innerHeight) * (p as number))
  }, [id, progress])
  await page.waitForTimeout(120)
}

const buy = async (page: Page) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Buy/ }).click({ delay: 120 })
  await expect(page.locator('#switch')).toBeAttached()
}

test('nothing below the shop exists until you press Buy', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#switch')).toHaveCount(0)
  await buy(page)
  await expect(page.getByText(/You held the button for/)).toBeVisible()
})

test('links to the source from the shop and the footer', async ({ page }) => {
  await page.goto('/')
  const link = page.getByRole('link', { name: /GitHub/ })
  await expect(link).toBeVisible()
  await expect(link).toHaveAttribute('href', 'https://github.com/sujay1844/one-click')
  await expect(link).toHaveAttribute('target', '_blank')
  await buy(page)
  await expect(page.locator('footer').getByRole('link', { name: /GitHub/ })).toBeVisible()
})

test('time only moves forward as you scroll, through every layer, without errors', async ({ page }) => {
  const errors = watchForErrors(page)
  await buy(page)
  let last = -1
  for (const id of CHAPTERS) {
    for (const progress of [0.05, 0.5, 0.95]) {
      await goTo(page, id, progress)
      const time = Number.parseFloat((await page.locator('.clock').textContent())!)
      expect(time, `${id} at ${progress}`).toBeGreaterThanOrEqual(last)
      last = time
    }
  }
  await goTo(page, 'ending')
  await expect(page.getByRole('heading', { name: 'It’s on' })).toBeVisible()
  expect(errors).toEqual([])
})

test('works from the keyboard and times the key press', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no keyboard')
  await page.goto('/')
  await page.getByRole('button', { name: /Buy/ }).focus()
  await page.keyboard.press('Space', { delay: 150 })
  const held = Number((await page.locator('.held strong').textContent())!.replace(' ms', ''))
  expect(held).toBeGreaterThan(120)
  expect(held).toBeLessThan(600)
})

test('an open connection takes the secret off the receipt', async ({ page }) => {
  await buy(page)
  await goTo(page, 'secret')
  await page.locator('#secret').getByLabel('Already open').check()
  await expect(page.locator('#secret').getByText(/so you skip all of this/)).toBeVisible()
})

test('one changed bit makes the shop refuse the order', async ({ page }) => {
  await buy(page)
  await goTo(page, 'bytes', 0.9)
  await page.getByRole('button', { name: 'Change one bit on the way' }).click()
  await expect(page.getByText('the shop refuses the whole message')).toBeVisible()
  await page.getByRole('button', { name: 'Put the bit back' }).click()
  await expect(page.getByText('finds your order intact')).toBeVisible()
})

test('the replay takes as long as the receipt says', async ({ page }) => {
  await buy(page)
  await goTo(page, 'ending')
  const total = Number.parseFloat((await page.locator('.clock').textContent())!)
  const button = page.getByRole('button', { name: 'Watch it at real speed' })
  const took = await button.evaluate(async (element: HTMLButtonElement) => {
    const began = performance.now()
    element.click()
    await new Promise((resolve) => setTimeout(resolve, 60))
    while (element.disabled) await new Promise((resolve) => setTimeout(resolve, 5))
    return performance.now() - began
  })
  expect(took).toBeGreaterThan(total - 20)
  expect(took).toBeLessThan(total + 400)
})

test('has no accessibility violations in any layer', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'one engine is enough')
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await buy(page)
  const found: string[] = []
  for (const id of [...CHAPTERS, 'ending']) {
    await goTo(page, id, 0.95)
    const { violations } = await new AxeBuilder({ page }).include(`#${id}`).analyze()
    found.push(...violations.flatMap(({ id: rule, nodes }) => nodes.map(({ html, any }) => `${id}: ${rule}: ${html.slice(0, 90)} ${any[0]?.message ?? ''}`)))
  }
  expect(found).toEqual([])
})

test('never scrolls sideways', async ({ page }) => {
  await buy(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('a power cut without waiting for the drive loses your lamp', async ({ page }) => {
  await buy(page)
  await goTo(page, 'promise', 0.95)
  await page.locator('#promise').getByRole('radio', { name: 'No', exact: true }).check()
  await page.getByRole('button', { name: 'Pull the plug' }).click()
  await goTo(page, 'ending')
  await expect(page.getByRole('heading', { name: 'It went dark again' })).toBeVisible()
})

test('the same power cut is harmless if the shop waited', async ({ page }) => {
  await buy(page)
  await goTo(page, 'promise', 0.95)
  await page.getByRole('button', { name: 'Pull the plug' }).click()
  await goTo(page, 'ending')
  await expect(page.getByRole('heading', { name: 'It’s on', exact: true })).toBeVisible()
})

test('a bouncing switch sells two lamps, but only without a key', async ({ page }) => {
  await buy(page)
  await goTo(page, 'switch')
  await page.getByLabel('Ignore bounces for').fill('0')
  await expect(page.getByText(/The computer sees \d presses/)).toBeVisible()
  await goTo(page, 'ending')
  await expect(page.getByRole('heading', { name: 'It’s on', exact: true })).toBeVisible()
  await goTo(page, 'once')
  await page.locator('#once').getByLabel('No key').check()
  await goTo(page, 'ending')
  await expect(page.getByRole('heading', { name: /So is the other one/ })).toBeVisible()
})

test('asks the network for nothing once the page has loaded', async ({ page }) => {
  const requests: string[] = []
  await page.goto('/', { waitUntil: 'networkidle' })
  page.on('request', (request) => requests.push(request.url()))
  await page.getByRole('button', { name: /Buy/ }).click()
  await expect(page.locator('#ending')).toBeAttached()
  for (const id of [...CHAPTERS, 'ending']) await goTo(page, id)
  expect(requests).toEqual([])
})
