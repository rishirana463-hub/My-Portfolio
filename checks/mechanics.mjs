import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { launch, options, url } from './browser.mjs'
import { tuning } from '../src/motion.js'

const dir = 'proof/mechanics'
await mkdir(dir, { recursive: true })
const browser = await launch()
try {
  for (const width of [1440, 375]) {
    const opts = options(width)
    const ctx = await browser.newContext({
      ...opts,
      colorScheme: width === 375 ? 'dark' : 'light',
      recordVideo: { dir, size: opts.viewport },
    })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(url)
    await page.waitForSelector('.stage.live canvas')
    const worker = page.workers()[0]
    await worker.evaluate(() => {
      self.inspectFrame = ({ body }) => {
        self.cassette = body.children[0]
      }
    })
    const inspect = () =>
      worker.evaluate(() => {
        const find = (name) => self.cassette.getObjectByName(name)
        return {
          guide: find('LeftGuide').rotation.z,
          mark: find('TrackCue').position.y,
          gauge: find('TapeGauge').position.x,
          screw: find('Screws').instanceMatrix.array[0],
          lift: find('Hardware').position.distanceTo(find('Shell').position),
          front: find('Shell').position.y,
          rear: find('Rear').position.y,
        }
      })
    await page.waitForTimeout(850)
    const start = await inspect()
    await page.screenshot({ path: dir + '/' + width + '-hero.png' })
    for (const i of [1, 2]) {
      const link = page.locator('.tracks a').nth(i)
      if (width === 1440) await link.hover()
      else await link.focus()
      await page.waitForTimeout(500)
      assert(Math.abs((await inspect()).mark - (tuning.firstLine - tuning.lineStep * i)) < 0.1)
    }
    const wound = await inspect()
    assert.notEqual(start.guide, wound.guide)
    assert.notEqual(start.gauge, wound.gauge)
    await page.evaluate(() => document.activeElement.blur())
    await page.mouse.move(12, 70)
    async function travelTo(fraction, duration) {
      await page.evaluate(
        ([fraction, duration]) =>
          new Promise((resolve) => {
            const start = performance.now(),
              from = scrollY
            const target = innerHeight * fraction
            function tick(now) {
              const t = Math.min(1, Math.max(0, (now - start) / duration))
              scrollTo(0, from + (target - from) * t)
              if (t < 1) requestAnimationFrame(tick)
              else resolve()
            }
            requestAnimationFrame(tick)
          }),
        [fraction, duration],
      )
    }
    await travelTo(0.29, 1250)
    const partial = await inspect()
    assert(partial.lift > 0 && partial.lift < tuning.screwLift, JSON.stringify(partial))
    assert.notEqual(partial.screw, start.screw)
    await travelTo(0.88, 1750)
    await page.waitForTimeout(550)
    const open = await inspect()
    assert(open.lift > 12.9 && open.front > 50 && open.rear < -50, JSON.stringify(open))
    await page.screenshot({ path: dir + '/' + width + '-open.png' })
    await travelTo(0, 1550)
    await page.waitForTimeout(540)
    const closed = await inspect()
    assert.equal(closed.lift, 0)
    assert.equal(closed.screw, start.screw)
    await page.locator('.tracks a').first().click()
    await page.waitForTimeout(1250)
    const quick = page.locator('#quickdrop .steps button')
    await quick.nth(1).click()
    await page.waitForTimeout(4380)
    await quick.nth(2).click()
    await page.waitForTimeout(1380)
    await page.locator('#quickdrop .links a').last().click()
    await page.waitForTimeout(1300)
    const loop = page.locator('#looplane .steps button')
    await loop.nth(1).click()
    await page.waitForTimeout(850)
    await loop.nth(2).click()
    await page.waitForTimeout(1200)
    await page.screenshot({ path: dir + '/' + width + '-sync.png' })
    assert.deepEqual(errors, [])
    const video = page.video()
    await ctx.close()
    await video.saveAs(dir + '/' + width + '.webm')
    await video.delete()
    console.log(width, { partial, open, closed })
  }
} finally {
  await browser.close()
}
