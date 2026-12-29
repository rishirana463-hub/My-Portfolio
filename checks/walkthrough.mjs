import { launch, options, url } from './browser.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir = 'proof/scrub'
await mkdir(dir, { recursive: true })
const browser = await launch()
const results = []
try {
  for (const width of [1912, 390]) {
    const opts = options(width)
    if (width === 1912) opts.viewport.height = 946
    const ctx = await browser.newContext({
      ...opts,
      colorScheme: 'light',
      recordVideo: { dir, size: opts.viewport },
    })
    const p = await ctx.newPage()
    await p.goto(url)
    await p.waitForSelector('.stage.live canvas')
    await p.evaluate(() => document.fonts.ready)
    const worker = p.workers()[0]
    await p.waitForTimeout(750)
    for (const paused of [false, true]) {
      if (paused) {
        await p.evaluate(() => scrollTo(0, 0))
        await p.waitForTimeout(420)
        await p.locator('.motor').click()
        await p.mouse.move(width / 2, opts.viewport.height / 2)
        await p.waitForTimeout(500)
      }
      await worker.evaluate(() => {
        self.renderCount = 0
        self.inspectFrame = () => self.renderCount++
      })
      const stats = await p.evaluate(async () => {
        const tasks = []
        const observer = new PerformanceObserver((list) =>
          list.getEntries().forEach((e) => tasks.push(e.duration)),
        )
        observer.observe({ type: 'longtask' })
        const stops = [...document.querySelectorAll('.chapter')].map((el) => el.offsetTop)
        stops[4] = document.documentElement.scrollHeight - innerHeight
        let first,
          frames = 0
        const segment = 3900
        const seconds = await new Promise((resolve) => {
          function advance(now) {
            first ??= now
            const f = Math.min(4, (now - first) / segment)
            const i = Math.min(3, Math.floor(f)),
              u = f - i
            const progress = u * u * (3 - 2 * u)
            scrollTo(0, stops[i] + (stops[i + 1] - stops[i]) * progress)
            if (f >= 4) resolve((now - first) / 1000)
            else {
              frames++
              requestAnimationFrame(advance)
            }
          }
          requestAnimationFrame(advance)
        })
        observer.disconnect()
        return { seconds, frames, tasks }
      })
      const count = await worker.evaluate(() => self.renderCount)
      const row = {
        width,
        paused,
        ...stats,
        pageFPS: +(stats.frames / stats.seconds).toFixed(1),
        workerFPS: +(count / stats.seconds).toFixed(1),
      }
      console.log(row)
      results.push(row)
      assert(await p.evaluate(() => scrollY > 0))
      await p.waitForTimeout(610)
    }
    const video = p.video()
    await ctx.close()
    await video.saveAs(dir + '/' + width + '-walkthrough.webm')
    await video.delete()
  }
} finally {
  await browser.close()
}
await writeFile(dir + '/walkthrough.json', JSON.stringify(results, null, 2))
