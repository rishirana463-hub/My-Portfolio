import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { launch, options, url } from './browser.mjs'

// Read actual WebGL output, normalized to remove CSS placement and scaling.
// A moving shadow or scrolling text cannot satisfy this test.
async function sample(page, y) {
  await page.evaluate((y) => scrollTo(0, y), y)
  await page.waitForTimeout(420)
  return page.evaluate(() => {
    const src = document.querySelector('.rig [data-active] canvas')
    const target = document.createElement('canvas')
    target.width = 128
    target.height = 110
    const ctx = target.getContext('2d')
    ctx.fillStyle = '#f1f0eb'
    ctx.fillRect(0, 0, 128, 110)
    // Sample the visible slot, excluding transparent buffer padding shared
    // with the taller mobile opening. Never count page translation as motion.
    const buffer = src.getBoundingClientRect()
    const slot = innerWidth <= 760 ? src.closest('[data-active]').getBoundingClientRect() : buffer
    const sx = src.width / buffer.width
    const sy = src.height / buffer.height
    ctx.drawImage(
      src,
      (slot.left - buffer.left) * sx,
      (slot.top - buffer.top) * sy,
      slot.width * sx,
      slot.height * sy,
      0,
      0,
      128,
      110,
    )
    const data = ctx.getImageData(0, 0, 128, 110).data
    const pixels = []
    for (let i = 0; i < data.length; i += 4)
      pixels.push(Math.round((data[i] + 2 * data[i + 1] + data[i + 2]) / 4))
    return pixels
  })
}
// A resize can erase a frame before the worker presents its replacement.
// Sample mid-scroll, too. Settled screenshots cannot catch that failure.
async function checkContinuousScroll(page) {
  const stats = await page.evaluate(async () => {
    const chapters = [...document.querySelectorAll('.chapter')]
    const canvas = document.createElement('canvas')
    canvas.width = 96
    canvas.height = 82
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const start = chapters[1].offsetTop
    const end = Math.min(chapters[4].offsetTop, document.documentElement.scrollHeight - innerHeight)
    scrollTo(0, start)
    await new Promise((resolve) => setTimeout(resolve, 420))
    const blank = []
    const buffers = new Set()
    const samples = 96
    for (let i = 0; i < samples; i++) {
      scrollTo(0, start + ((end - start) * i) / (samples - 1))
      await new Promise(requestAnimationFrame)
      const src = document.querySelector('.rig [data-active] canvas')
      buffers.add(src.width + 'x' + src.height)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(src, 0, 0, canvas.width, canvas.height)
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      if (!pixels.some((v, k) => k % 4 === 3 && v > 128)) blank.push(scrollY)
    }
    return { samples, blank, buffers: [...buffers] }
  })
  assert.deepEqual(stats.blank, [], 'empty WebGL frames at scroll offsets ' + stats.blank)
  assert.equal(stats.buffers.length, 1, 'buffer resized while scrolling')
  return stats
}

function difference(a, b) {
  let changed = 0
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) >= 20) changed++
  return changed / a.length
}
const b = await launch(),
  results = [],
  continuous = []
try {
  for (const width of [1912, 390]) {
    const opts = options(width)
    if (width === 1912) opts.viewport.height = 946
    for (const [paused, reduced] of [
      [true, false],
      [false, false],
      [true, true],
    ]) {
      const p = await b.newPage({ ...opts, reducedMotion: reduced ? 'reduce' : 'no-preference' })
      await p.goto(url)
      await p.waitForSelector('.stage.live canvas')
      if (paused && !reduced) await p.locator('.motor').click()
      if (reduced) await p.getByText('Motion paused', { exact: true }).waitFor()
      await p.mouse.move(width / 2, opts.viewport.height / 2)
      const tops = await p.locator('.chapter').evaluateAll((ns) => ns.map((n) => n.offsetTop))
      const max = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight)
      const changes = []
      for (let i = 0; i <= 3; i++) {
        const frames = []
        const last = Math.min(max, tops[i + 1])
        for (let y = tops[i] - (i ? 300 : 0); y <= last; y += 100) {
          const pixels = await sample(p, y)
          for (const gap of [1, 3])
            if (frames.length >= gap && y >= tops[i] && (gap === 3 || (i && y > tops[i]))) {
              const share = difference(frames.at(-gap), pixels)
              const check = { width, paused, reduced, project: i, y, delta: gap * 100, share }
              changes.push(check)
              assert(share >= (gap === 1 ? 0.01 : 0.025), JSON.stringify(check))
            }
          frames.push(pixels)
        }
      }
      const stats = await checkContinuousScroll(p)
      continuous.push({ width, paused, reduced, ...stats })
      console.log(stats)
      results.push(...changes)
      console.log(width, {
        paused,
        reduced,
        pairs: changes.length,
        min100: Math.min(...changes.filter((c) => c.delta === 100).map((c) => c.share)),
        min300: Math.min(...changes.filter((c) => c.delta === 300).map((c) => c.share)),
      })
      await p.close()
    }
  }
} finally {
  await b.close()
}
await mkdir('proof/scrub', { recursive: true })
await writeFile('proof/scrub/pixels.json', JSON.stringify(results, null, 2))

await writeFile('proof/scrub/continuous.json', JSON.stringify(continuous, null, 2))
