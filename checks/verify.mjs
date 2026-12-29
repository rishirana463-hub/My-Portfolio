import { launch, options, url } from './browser.mjs'
import assert from 'node:assert/strict'
import axe from 'axe-core'
import { ownedEvents, tracks, github } from '../src/data.js'
import { writeFile } from 'node:fs/promises'
const event = (name) => ({
  repo: { name },
  type: 'PushEvent',
  payload: { head: 'abc', ref: 'refs/heads/mybranch' },
})
assert.deepEqual(
  ownedEvents([
    event('different/LoopLane'),
    event('rishirana463-hub-other/QuickDrop'),
    event('rishirana463-hub/LoopLane'),
  ]).map((a) => a[0]),
  ['LoopLane'],
)
const b = await launch(),
  failures = []
try {
  for (const [width, mode, colorScheme] of [
    [390, 'normal', 'light'],
    [1440, 'normal', 'dark'],
    [375, 'reduce', 'dark'],
    [1440, 'no-webgl', 'light'],
    [390, 'low-power', 'dark'],
  ]) {
    const page = await b.newPage({
      ...options(width),
      colorScheme,
      reducedMotion: mode === 'reduce' ? 'reduce' : 'no-preference',
    })
    page.setDefaultTimeout(6000)
    if (mode === 'low-power')
      await page.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2 }))
    if (mode === 'no-webgl')
      await page.addInitScript(() =>
        Object.defineProperty(window, 'WebGL2RenderingContext', { value: undefined }),
      )
    page.on('pageerror', (e) => failures.push(e.message))
    await page.route('**/events/public', (r) => r.fulfill({ json: [event('different/LoopLane')] }))
    await page.goto(url)
    await page.waitForSelector('h1')
    await page.waitForTimeout(700)
    if (mode !== 'no-webgl') await page.waitForSelector('.stage.live canvas')
    else {
      assert.equal(await page.locator('canvas').count(), 0)
      assert(await page.locator('.still').evaluate((e) => e.naturalWidth > 0))
    }
    if (mode === 'reduce') {
      assert.equal(await page.locator('.motor').getAttribute('aria-pressed'), 'true')
      await page.screenshot({ path: 'proof/reduced.png' })
    }
    assert.equal(await page.locator('html').getAttribute('data-theme'), colorScheme)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    const typeSizes = await page.evaluate(() => [
      ...new Set(
        [...document.querySelectorAll('body *')]
          .filter(
            (el) =>
              el.getClientRects().length &&
              [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()),
          )
          .map((el) => parseFloat(getComputedStyle(el).fontSize)),
      ),
    ])
    assert(typeSizes.length <= 3 && Math.min(...typeSizes) >= 16, JSON.stringify(typeSizes))
    const copy = await page.locator('body').innerText()
    assert(
      !/represent|symbolize|seamless|crafted|journey|passionate|scroll to play|project mixtape|TODO/i.test(
        copy,
      ),
    )
    assert.equal(copy.match(/Full Stack Engineer/gi)?.length, 1)
    assert.equal(copy.match(/B\.Voc/g)?.length, 1)
    await page.addScriptTag({ content: axe.source })
    const issues = await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => [
        v.id,
        v.nodes.map((n) => [n.target, n.failureSummary]),
      ]),
    )
    if (issues.length) failures.push([width, mode, issues])
    const targets = await page.evaluate(() =>
      [...document.querySelectorAll('a,button')]
        .filter((el) => el.getClientRects().length && (el.offsetWidth < 44 || el.offsetHeight < 44))
        .map((el) => el.outerHTML.slice(0, 70)),
    )
    if (targets.length) failures.push(targets)
    if (mode === 'normal' || mode === 'reduce') {
      if (mode === 'normal') {
        const motor = page.locator('.motor')
        await motor.focus()
        await page.keyboard.press('Enter')
        await page.waitForSelector('.stage.live canvas')
        assert.equal(await motor.getAttribute('aria-pressed'), 'true')
        await page.waitForTimeout(900)
        assert(await motor.evaluate((el) => document.activeElement === el))
        await page.keyboard.press('Enter')
        await page.waitForSelector('.stage.live canvas')
        await page.setViewportSize(options(width === 390 ? 1440 : 390).viewport)
        await page.waitForTimeout(1400)
        await page.waitForSelector('.stage.live canvas')
        await page.setViewportSize(options(width).viewport)
        await page.waitForTimeout(1400)
        await page.waitForSelector('.stage.live canvas')
      }
      const download = page.waitForEvent('download')
      await page.locator('.resume').click()
      assert.equal((await download).suggestedFilename(), 'Rishi-Rana-Resume.pdf')
      await page.locator('.tracks a').first().focus()
      await page.keyboard.press('Enter')
      for (let i = 0; i < 3; i++) {
        const section = page.locator('.track').nth(i)
        await page.waitForTimeout(1070)
        assert.equal(await section.evaluate((e) => e.id === location.hash.slice(1)), true)
        await section.evaluate((el) => {
          window.stepEffects = 0
          el.querySelector('.explanation').addEventListener('animationstart', (e) => {
            if (e.animationName === 'explain-step') window.stepEffects++
          })
        })
        for (const step of await section.locator('.steps button').all()) {
          await step.focus()
          await page.keyboard.press('Space')
          assert.equal(await step.getAttribute('aria-pressed'), 'true')
        }
        if (mode === 'normal') await page.waitForFunction(() => window.stepEffects > 0)
        else assert.equal(await page.evaluate(() => window.stepEffects), 0)
        const button = section.locator('.open-study')
        await button.focus()
        await page.keyboard.press('Enter')
        const study = page.locator('dialog.study[open]')
        await study.waitFor()
        assert.equal(await study.locator('.flow li').count(), 4)
        const { source, first, last, code } = tracks[i].study
        assert.equal(await study.locator('code').textContent(), code)
        assert.equal(
          await study.locator('.source-link').getAttribute('href'),
          github + '/' + tracks[i].repo + '/blob/main/' + source + '#L' + first + '-L' + last,
        )
        assert(
          await study.evaluate(
            (el) =>
              el.scrollWidth === el.clientWidth &&
              el.querySelector('pre').scrollWidth === el.querySelector('pre').clientWidth,
          ),
        )
        const violations = await page.evaluate(async () =>
          (await window.axe.run()).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        )
        assert.deepEqual(violations, [])
        await page.keyboard.press('Tab')
        assert(await study.locator('.source-link').evaluate((el) => el === document.activeElement))
        await page.keyboard.press('Escape')
        await page.locator('dialog.study').waitFor({ state: 'detached' })
        assert(await button.evaluate((el) => el === document.activeElement))
        const capture = section.locator('.capture')
        await capture.focus()
        const preview = await capture.locator('img').evaluate(async (img) => {
          await img.decode()
          return [img.naturalWidth, img.clientWidth]
        })
        assert(preview[0] >= 2 * preview[1] && preview[0] <= 450, JSON.stringify(preview))
        await page.keyboard.press('Enter')
        await page.waitForSelector('dialog[open]')
        const tabs = await page.locator('.bar [aria-pressed]').all()
        assert.equal(tabs.length, tracks[i].pictures.length)
        for (const [j, tab] of tabs.entries()) {
          await tab.click()
          const original = await page.locator('.viewer img').evaluate(async (img) => {
            await img.decode()
            return [img.naturalWidth, img.naturalHeight]
          })
          assert.deepEqual(original, tracks[i].pictures[j].slice(2, 4))
        }
        await page.locator('.magnify').click()
        await page.keyboard.press('Escape')
        await page.waitForSelector('dialog', { state: 'detached' })
        assert(await capture.evaluate((e) => e === document.activeElement))
        await section.locator('.links a').last().click()
      }
      await page.waitForTimeout(1050)
      assert(
        await page
          .locator('.activity a')
          .evaluateAll(
            (nodes) =>
              nodes.length > 0 &&
              nodes.every((el) => el.href.startsWith('https://github.com/rishirana463-hub/')),
          ),
      )
      await page.locator('.rewind').click()
      await page.waitForTimeout(1470)
      assert.equal(await page.evaluate(() => scrollY), 0)
      await page.locator('.tools button[aria-label^=Use]').click()
      await page.reload()
      assert.notEqual(await page.locator('html').getAttribute('data-theme'), colorScheme)
    }
    if (mode === 'reduce') {
      await page.setViewportSize({ width: 844, height: 390 })
      await page.waitForTimeout(200)
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
      await page.waitForTimeout(200)
      const rect = await page.locator('.stage').boundingBox()
      assert(rect.y >= 85 && rect.y + rect.height <= 391, JSON.stringify(rect))
    }
    console.log(width, mode, colorScheme, 'checked')
    await page.close()
  }
} finally {
  await b.close()
}
await writeFile('proof/violations.json', JSON.stringify(failures, null, 2))
assert.deepEqual(failures, [])
