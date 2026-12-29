import { launch, options, url } from './browser.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('proof/mobile-control', { recursive: true })
const b = await launch()
try {
  for (const [width, mode] of [
    [375, 'battery'],
    [390, 'normal'],
    [320, 'saveData'],
    [360, 'reduced'],
    [375, 'webgl'],
    [390, 'worker'],
    [390, 'cores'],
    [375, 'worker-error'],
    [1440, 'normal'],
  ]) {
    const p = await b.newPage({
      ...options(width),
      reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference',
    })
    const deferred = ['battery', 'saveData', 'cores', 'worker'].includes(mode)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(15000)
    await p.addInitScript((mode) => {
      if (mode === 'battery')
        Object.defineProperty(navigator, 'getBattery', {
          value: async () => ({ charging: false, level: 0.1 }),
        })
      if (mode === 'webgl') Object.defineProperty(window, 'WebGL2RenderingContext', { value: undefined })
      if (mode === 'saveData') Object.defineProperty(navigator, 'connection', { value: { saveData: true } })
      if (mode === 'cores' || mode === 'worker')
        Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2 })
      if (mode === 'worker') {
        Object.defineProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen', { value: undefined })
        Object.defineProperty(window, 'OffscreenCanvas', { value: undefined })
        Object.defineProperty(window, 'DecompressionStream', { value: undefined })
      }
      if (mode === 'worker-error')
        window.Worker = class {
          constructor() {
            throw new Error('Worker not supported')
          }
        }
    }, mode)
    await p.goto(url)
    const button = p.locator('.motor')
    const canvas = p.locator('.stage.live canvas')
    const tap = () => (width < 761 ? button.tap() : button.click())
    if (mode === 'webgl') {
      await p.waitForSelector('.stage .still')
      await p.waitForTimeout(400)
      await tap()
      await p.waitForSelector('.playback-notice')
      assert.equal(await button.getAttribute('aria-pressed'), 'true')
      assert.equal(await p.locator('.still').evaluate((el) => el.getAnimations().length), 0)
      assert.equal(await p.locator('canvas').count(), 0)
      assert.deepEqual(errors, [])
      await p.close()
      console.log(width, mode, 'static with notice')
      continue
    }
    if (deferred) {
      await p.waitForSelector('.motor[aria-pressed=true]', { timeout: 4000 })
      assert.equal(await p.locator('canvas').count(), 0)
      assert.equal(await p.locator('.still').evaluate((el) => el.getAnimations().length), 0)
    } else await canvas.waitFor()
    const paused = deferred || mode === 'reduced'
    assert.equal(await button.getAttribute('aria-pressed'), String(paused))
    await tap()
    await canvas.waitFor({ timeout: 12000 })
    assert.equal(await button.getAttribute('aria-pressed'), String(!paused))
    assert.equal(await p.locator('.stage .still').count(), 0)
    assert(Number(await canvas.getAttribute('data-triangles')) > 20000)
    if (deferred || mode === 'worker-error') {
      if (!paused) await tap()
      const main = mode === 'worker' || mode === 'worker-error'
      const renderer = main ? p : p.workers()[0]
      await renderer.evaluate(() => {
        self.samples = []
        self.inspectFrame = ({ body, gl }) => {
          const primary = body.children[0]
          self.samples.push({
            reel: primary.getObjectByName('Left').rotation.z,
            cover: primary.getObjectByName('Shell').position.y,
            triangles: gl.info.render.triangles,
          })
        }
      })
      await p.waitForTimeout(650)
      const frames = await renderer.evaluate(() => self.samples)
      assert(
        frames.length >= 2 && frames[0].reel !== frames.at(-1).reel && frames.at(-1).triangles > 20000,
        mode + ' reel must turn',
      )
      await p.screenshot({ path: 'proof/mobile-control/' + mode + '-playing.png' })
      await p.evaluate(() => scrollTo(0, innerHeight * 0.88))
      // Wait for a rendered pose, including on a slow GPU compiling its first frame.
      const deadline = Date.now() + 6000
      let pose
      do {
        await p.waitForTimeout(100)
        pose = await renderer.evaluate(() => self.samples.at(-1))
      } while (pose.cover < 50 && Date.now() < deadline)
      assert(pose.cover >= 50, mode + ' should explode: ' + JSON.stringify(pose))
      await p.screenshot({ path: 'proof/mobile-control/' + mode + '-open.png' })
      await tap()
      await p.waitForTimeout(800)
      const stopped = await renderer.evaluate(() => self.samples.at(-1).reel)
      await p.waitForTimeout(250)
      assert.equal(await renderer.evaluate(() => self.samples.at(-1).reel), stopped)
      await tap()
      await p.waitForTimeout(350)
      assert.notEqual(await renderer.evaluate(() => self.samples.at(-1).reel), stopped)
      if (!paused) await tap()
      await p.evaluate(() => scrollTo(0, 0))
    }
    await p.reload()
    if (deferred) {
      await p.waitForSelector('.motor[aria-pressed=true]')
      await tap()
    }
    await canvas.waitFor()
    if (mode !== 'reduced') assert.equal(await button.getAttribute('aria-pressed'), String(!paused))
    if (width < 761) {
      const misses = await p.evaluate(async () => {
        const m = document.querySelector('.motor')
        const fails = []
        for (let y = 0; y < document.querySelector('#quickdrop').offsetTop + 60; y += 24) {
          scrollTo(0, y)
          await new Promise(requestAnimationFrame)
          const r = m.getBoundingClientRect()
          if (
            !m.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) ||
            r.width < 44 ||
            r.height < 44 ||
            r.right > innerWidth + 0.5 ||
            getComputedStyle(m).visibility !== 'visible' ||
            getComputedStyle(m.closest('header')).opacity === '0'
          )
            fails.push(y)
        }
        return fails
      })
      assert.deepEqual(misses, [], mode)
      await p.evaluate(() => scrollTo(0, innerHeight * 1.025))
      await p.waitForTimeout(240)
      await p.screenshot({ path: 'proof/mobile-control/scroll-' + width + '-' + mode + '.png' })
      const prior = await button.getAttribute('aria-pressed')
      await button.tap()
      assert.notEqual(await button.getAttribute('aria-pressed'), prior)
    }
    assert.deepEqual(errors, [])
    console.log(width, mode, 'passed')
    await p.close()
  }
} finally {
  await b.close()
}
