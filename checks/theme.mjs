import assert from 'node:assert/strict'
import { launch, options, url } from './browser.mjs'

const browser = await launch()
try {
  for (const [width, mode] of [
    [1440, 'normal'],
    [390, 'normal'],
    [375, 'reduce'],
    [390, 'fallback'],
  ]) {
    const p = await browser.newPage({
      ...options(width),
      reducedMotion: mode === 'reduce' ? 'reduce' : 'no-preference',
      colorScheme: 'light',
    })
    p.setDefaultTimeout(8000)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    if (mode === 'fallback')
      await p.addInitScript(() =>
        Object.defineProperty(document, 'startViewTransition', { value: undefined }),
      )
    await p.goto(url)
    await p.waitForSelector('.stage.live canvas')
    await p.evaluate(() => {
      window.effects = []
      document.addEventListener('animationstart', (e) => effects.push(e.animationName))
    })
    const switcher = p.locator('.theme-switch')
    const theme = () => p.evaluate(() => document.documentElement.dataset.theme)
    await switcher.focus()
    await p.keyboard.press('Enter')
    await p.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
    await p.waitForTimeout(650)
    const count = await p.evaluate(() => effects.filter((v) => v === 'change-palette').length)
    assert.equal(count, mode === 'normal' ? 1 : 0)
    assert(await switcher.evaluate((el) => el === document.activeElement), 'lost keyboard focus')
    assert.equal(await switcher.getAttribute('aria-label'), 'Use light theme')
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
    await p.reload()
    await p.waitForSelector('.stage.live canvas')
    assert.equal(await theme(), 'dark')
    await p.evaluate(() => scrollTo(0, document.querySelector('#looplane').offsetTop))
    await p.waitForTimeout(490)
    const position = await p.evaluate(() => scrollY)
    await switcher.click()
    await p.waitForFunction(() => document.documentElement.dataset.theme === 'light')
    await p.waitForTimeout(650)
    assert.equal(await p.evaluate(() => scrollY), position)
    await p.evaluate(() => {
      for (let i = 0; i < 3; i++) document.querySelector('.theme-switch').click()
    })
    await p.waitForTimeout(750)
    assert.equal(await theme(), 'dark')
    assert.equal(await p.evaluate(() => localStorage.getItem('rr-theme')), 'dark')
    assert.deepEqual(errors, [])
    await p.close()
    console.log({ width, mode, reveals: count })
  }
} finally {
  await browser.close()
}
