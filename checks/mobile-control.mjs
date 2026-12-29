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
    [1440, 'normal'],
  ]) {
    const p = await b.newPage({
      ...options(width),
      reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference',
    })
    const fallback = !['normal', 'reduced'].includes(mode)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.addInitScript((mode) => {
      if (mode === 'battery')
        Object.defineProperty(navigator, 'getBattery', {
          value: async () => ({ charging: false, level: 0.1 }),
        })
      if (mode === 'webgl') Object.defineProperty(window, 'WebGL2RenderingContext', { value: undefined })
      if (mode === 'saveData') Object.defineProperty(navigator, 'connection', { value: { saveData: true } })
      if (mode === 'worker')
        Object.defineProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen', { value: undefined })
    }, mode)
    await p.goto(url)
    await p.waitForSelector(fallback ? '.stage .still' : '.stage.live canvas')
    await p.waitForTimeout(510)
    const button = p.locator('.motor')
    assert.equal(await button.count(), 1, 'missing button in ' + mode)
    const paused = mode !== 'normal'
    assert.equal(await button.getAttribute('aria-pressed'), String(paused))
    if (width < 761) {
      await p.screenshot({ path: 'proof/mobile-control/' + width + '-' + mode + '.png' })
      await button.tap()
    } else await button.click()
    assert.equal(await button.getAttribute('aria-pressed'), String(!paused))
    if (fallback) {
      assert.equal(await p.locator('canvas').count(), 0)
      assert.equal(
        await p.locator('.still').evaluate((el) => el.getAnimations().some((a) => a.playState === 'running')),
        true,
      )
    }
    await p.reload()
    await p.waitForSelector(fallback ? '.stage .still' : '.stage.live canvas')
    await p.waitForTimeout(440)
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
