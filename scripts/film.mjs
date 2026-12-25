// node scripts/film.mjs [shot name ...]: renders the demo film frame by frame from a running dev server.
// URL is the server, FPS the frame rate, LINK the address shown at the end.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { score } from './film-sound.mjs'

const FPS = Number(process.env.FPS ?? 30)
const URL = process.env.URL ?? 'http://localhost:5200/'
const LINK = process.env.LINK ?? ''
const OUT = 'shots/film'
const DENSITY = 2
const VIEW = { width: 1440, height: 720 }
const WIDE = { x: 720, y: 360, width: 1440 }
/** Every shot lasts a whole number of beats, so the cuts land on the music. */
const BEAT = 0.6

// The same shopper in every shot, so the receipt adds up from one to the next. Bangalore, not wherever this computer is.
const SHOPPER = { holdMs: 92, addressKnownBy: 'nobody' }

const ease = (t) => t * t * (3 - 2 * t)
const mix = (from, to, t) => from + (to - from) * t

/** One shot: a fresh copy of the page, a clock that only moves when a frame is taken, and a camera. */
const openShot = async (browser, name) => {
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: DENSITY, timezoneId: 'Asia/Kolkata' })
  const page = await context.newPage()
  const frame = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  await page.clock.install()
  await Promise.all([page.goto(URL), frame.goto(`${URL}scripts/film.html`)])
  await page.waitForFunction(() => document.fonts.ready)
  await frame.waitForFunction(() => window.ready)
  await page.addStyleTag({ content: 'html { scrollbar-width: none } .clock { visibility: hidden }' })

  const frames = `${OUT}/${name}`
  rmSync(frames, { recursive: true, force: true })
  mkdirSync(frames, { recursive: true })
  const cues = []
  let [taken, camera, cursor, pressed, text, saidAt, speed, clockText, end] = [0, WIDE, null, false, '', 0, 1, null, null]

  const advance = async (elapsed = (1000 * speed) / FPS) => {
    await page.clock.runFor(elapsed)
    // Style transitions keep their own time, so they are moved along by hand.
    await page.evaluate((step) => document.getAnimations().forEach((animation) => {
      animation.pause()
      animation.currentTime = Number(animation.currentTime ?? 0) + step
      if (animation.currentTime >= animation.effect.getComputedTiming().endTime) animation.finish()
    }), elapsed)
  }
  const take = async () => {
    await advance()
    const time = clockText ?? await page.evaluate(() => document.querySelector('.clock')?.textContent ?? '000.000000 ms')
    const picture = (await page.screenshot({ type: 'jpeg', quality: 95 })).toString('base64')
    await frame.evaluate((state) => window.compose(state), { picture, density: DENSITY, camera, cursor, pressed, text, age: taken / FPS - saidAt, time, end })
    await frame.screenshot({ path: `${frames}/${String(taken).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 95 })
    taken++
  }
  /** Runs `step(0 to 1)` once a frame for this long. The camera waits a moment, then moves. */
  const run = async (seconds, step = () => {}, look = camera) => {
    const from = camera
    const count = Math.max(1, Math.round(seconds * FPS))
    for (let index = 1; index <= count; index++) {
      const t = index / count
      const moved = ease(Math.max(0, (t - 0.25) / 0.75))
      camera = { x: mix(from.x, look.x, moved), y: mix(from.y, look.y, moved), width: from.width * (look.width / from.width) ** moved }
      await step(t)
      await take()
    }
  }
  const scrollTo = (id, progress) => page.evaluate(([section, p]) => {
    const element = document.getElementById(section)
    window.scrollTo(0, element.offsetTop + (element.offsetHeight - innerHeight) * p)
  }, [id, progress])

  return {
    page, run,
    cue: (sound) => cues.push([taken / FPS, sound]),
    say: (words, already = false) => { text = words; saidAt = already ? -1 : taken / FPS },
    at: (x, y) => { cursor = { x, y } },
    speed: (next) => { speed = next },
    clock: (words) => { clockText = words },
    finish: () => { end = LINK },
    /** Buys the lamp off camera and goes to a chapter. */
    begin: async (id, progress = 0, changes = {}) => {
      await page.locator('.buy').click()
      await page.locator(`#${id}`).waitFor()
      // Until now it ran in real time, because the page needs its timers to load.
      await page.clock.pauseAt(Date.now() + 60_000)
      await page.evaluate((settings) => window.oneClick.getState().change(settings), { ...SHOPPER, ...changes })
      await scrollTo(id, progress)
      for (let settle = 0; settle < 4; settle++) {
        await page.waitForTimeout(150)
        await advance(200)
      }
    },
    scroll: (id, from, to, seconds, look) => run(seconds, (t) => scrollTo(id, mix(from, to, ease(t))), look),
    move: async (target, seconds = 0.6, look) => {
      const box = await target.boundingBox()
      const from = cursor
      const to = { x: box.x + box.width * 0.6, y: box.y + box.height * 0.6 }
      await run(seconds, (t) => {
        cursor = { x: mix(from.x, to.x, ease(t)), y: mix(from.y, to.y, ease(t)) - Math.sin(Math.PI * t) * 24 }
        return page.mouse.move(cursor.x, cursor.y)
      }, look)
    },
    press: async (sound = 'press') => {
      cues.push([taken / FPS, sound])
      pressed = true
      await page.mouse.down()
      await run(0.1)
      await page.mouse.up()
      pressed = false
    },
    close: async () => {
      const whole = Math.ceil(taken / (BEAT * FPS) - 0.01) * BEAT
      if (whole * FPS - taken >= 1) await run(whole - taken / FPS)
      await Promise.all([context.close(), frame.close()])
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', FPS, '-i', `${frames}/%04d.jpg`, '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', `${frames}.mp4`])
      writeFileSync(`${frames}.json`, JSON.stringify({ seconds: taken / FPS, cues }))
      rmSync(frames, { recursive: true })
    },
  }
}

/** Close enough that only the drawing is in the picture, not half a title. */
const close = (y, width = 614) => ({ x: 862, y, width })
const layer = (id, from, to, seconds, words, look, sound, changes) => async (shot) => {
  await shot.begin(id, from, changes)
  shot.say(words)
  shot.cue(sound)
  await shot.scroll(id, from, to, seconds, look)
}
const button = (shot, name) => shot.page.getByRole('button', { name })

const SHOTS = {
  '01-real-speed': async (shot) => {
    const { page } = shot
    shot.at(900, 560)
    shot.clock('000.000000 ms')
    shot.say('Press Buy, and the lamp comes on.')
    await shot.run(0.85)
    await shot.move(page.locator('.buy'), 0.8)
    await shot.run(0.2)
    shot.cue('press')
    await page.mouse.down()
    // The same 416 ms the receipt adds up to, at the speed it happens.
    const total = 416.475
    await shot.run(total / 1000, (t) => {
      shot.clock(`${(t * total).toFixed(6).padStart(10, '0')} ms`)
    })
  },
  '02-it-is-on': async (shot) => {
    await shot.begin('ending')
    shot.cue('lamp')
    shot.say('Press Buy, and the lamp comes on.', true)
    await shot.run(0.9)
    shot.say('That took 416 milliseconds.')
    await shot.run(1.8)
  },
  '03-slower': async (shot) => {
    const { page } = shot
    const box = await page.locator('.buy').boundingBox()
    shot.at(box.x + box.width * 0.6, box.y + box.height * 0.6)
    shot.clock('000.000000 ms')
    shot.say('A million times slower, it would last almost five days.')
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6)
    await shot.run(1.5)
    shot.cue('slow')
    await page.mouse.down()
    await shot.run(0.9)
    await shot.run(1.2, undefined, { x: box.x + box.width * 0.5, y: box.y + box.height * 0.5, width: 118 })
  },
  '04-switch': layer('switch', 0.02, 0.32, 3.6, 'Inside the mouse, metal bounces.', close(440, 700), 'bounce'),
  '05-queue': layer('queue', 0.1, 0.95, 2.4, 'The browser is busy, so your click waits.', undefined, 'tick'),
  '06-target': layer('target', 0.05, 0.9, 2.4, 'Then it works out what you hit.', undefined, 'tick'),
  '07-name': layer('name', 0.05, 0.95, 2.4, 'The shop’s name becomes an address.', undefined, 'tick'),
  '08-secret': layer('secret', 0.05, 1, 3, 'Two machines agree on a secret in public.', undefined, 'tick'),
  '09-bytes': async (shot) => {
    await shot.begin('bytes', 0.1)
    shot.at(700, 560)
    shot.say('Your order is sealed with real encryption.')
    shot.cue('bytes')
    await shot.scroll('bytes', 0.1, 0.95, 2)
    shot.say('Change one bit, and the shop refuses it.')
    await shot.move(button(shot, 'Change one bit on the way'), 0.6)
    await shot.press()
    shot.cue('refused')
    await shot.run(1.9, undefined, { x: 615, y: 345, width: 1150 })
  },
  '10-glass': layer('glass', 0.02, 0.98, 3, 'Light carries it under the Bay of Bengal.', close(290, 640), 'whoosh'),
  '11-crowd': layer('crowd', 0.1, 1, 2.4, 'A load balancer picks a server.', close(560), 'tick'),
  '12-page': layer('page', 0.05, 1, 2.4, 'Three pages down, there is your lamp.', close(540), 'tick'),
  '13-pull': async (shot) => {
    const { page } = shot
    await shot.begin('promise', 0.04)
    shot.at(640, 620)
    shot.say('The database saves your order, then says yes.')
    shot.cue('bytes')
    await shot.scroll('promise', 0.04, 0.95, 2.6)
    shot.say('Tell it not to wait for the drive.')
    await shot.move(page.locator('#promise label', { hasText: /^No$/ }), 0.6)
    await shot.press()
    await shot.run(1.1)
    shot.say('Then pull the plug.')
    await shot.move(button(shot, 'Pull the plug'), 0.8)
    await shot.press('plug')
    shot.speed(1.5)
    await shot.run(3.2, undefined, { x: 850, y: 438, width: 650 })
  },
  '14-lost': async (shot) => {
    await shot.begin('ending', 0, { flush: false, plugPulled: true })
    shot.say('You lose your lamp.')
    shot.cue('lost')
    await shot.run(2.4)
  },
  '15-saved': async (shot) => {
    const { page } = shot
    await shot.begin('promise', 0.95, { flush: false })
    shot.at(560, 520)
    shot.say('So make it wait, and pull the plug again.')
    await shot.move(page.locator('#promise label', { hasText: /^Yes$/ }), 0.6)
    await shot.press()
    await shot.run(0.5)
    await shot.move(button(shot, 'Pull the plug'), 0.7)
    await shot.press('plug')
    shot.speed(2)
    await shot.run(1.9, undefined, { x: 850, y: 438, width: 650 })
    shot.say('This time your order comes back.')
    shot.cue('saved')
    await shot.run(1.4)
  },
  '16-electrons': layer('electrons', 0, 1, 4.8, 'It ends up as trapped electrons.', close(240), 'whoosh'),
  '17-light': layer('light', 0.36, 1, 5.4, 'Then your screen redraws, a row at a time.', close(330), 'rows'),
  '18-ending': async (shot) => {
    await shot.begin('ending')
    shot.say('Thirteen layers, all running real code.')
    shot.cue('lamp')
    await shot.run(3, undefined, { x: 730, y: 360, width: 1400 })
  },
  '19-card': async (shot) => {
    const height = (VIEW.width * 9) / 16
    await shot.page.setViewportSize({ ...VIEW, height })
    await shot.begin('ending')
    await shot.page.addStyleTag({ content: '.receipt, .ending-copy, .to-scale { visibility: hidden }' })
    shot.finish()
    shot.cue('end')
    await shot.run(3, undefined, { x: 850, y: 420, width: 1350 })
  },
}

const wanted = process.argv.slice(2)
const names = Object.keys(SHOTS)
const queue = names.filter((name) => !wanted.length || wanted.some((part) => name.includes(part)))
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] })
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let name = queue.shift(); name; name = queue.shift()) {
    const shot = await openShot(browser, name)
    await SHOTS[name](shot)
    await shot.close()
    console.log(name)
  }
}))
await browser.close()

let length = 0
const cues = names.flatMap((name) => {
  const { seconds, cues: sounds } = JSON.parse(readFileSync(`${OUT}/${name}.json`, 'utf8'))
  const start = length
  length += seconds
  return [[start, `shot:${name}`], ...sounds.map(([time, sound]) => [start + time, sound])]
})
writeFileSync(`${OUT}/list.txt`, names.map((name) => `file '${name}.mp4'`).join('\n'))
writeFileSync(`${OUT}/sound.wav`, score(cues, length, BEAT))
execFileSync('ffmpeg', [
  '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${OUT}/list.txt`, '-i', `${OUT}/sound.wav`,
  '-c:v', 'copy', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', 'one-click-demo.mp4',
])
console.log(`${length.toFixed(1)} seconds`)
