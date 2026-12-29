import { launch, options, url } from './browser.mjs'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const b = await launch()
try {
  for (const width of [1440, 390]) {
    const opts = options(width)
    const ctx = await b.newContext({ ...opts, recordVideo: { dir: 'proof', size: opts.viewport } })
    const p = await ctx.newPage()
    await p.addInitScript(() => {
      window.long = []
      new PerformanceObserver((list) => {
        for (const task of list.getEntries())
          if (task.duration > 50) window.long.push({ start: Math.round(task.startTime), ms: task.duration })
      }).observe({ type: 'longtask', buffered: true })
    })
    p.on('pageerror', (e) => console.error(e))
    await p.goto(url)
    await p.waitForSelector('.stage.live canvas')
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(620)
    const worker = p.workers()[0]
    await worker.evaluate(() => {
      self.sampling = true
      self.times = []
      function sample(t) {
        if (!self.sampling) return
        self.times.push(t)
        requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    })
    const stats = await p.evaluate(async () => {
      const renderer = document.querySelector('canvas').dataset.renderer
      const spans = [...document.querySelectorAll('.chapter')].map((el) => el.offsetTop)
      spans[4] = document.documentElement.scrollHeight - innerHeight
      const start = performance.now(),
        deltas = []
      let last = start,
        chapter = 0,
        explored = false
      await new Promise((done) => {
        function step(now) {
          if (now <= last) {
            requestAnimationFrame(step)
            return
          }
          deltas.push(now - last)
          last = now
          const secs = (now - start) / 1000
          const idx = Math.min(3, Math.floor(secs / 4.4))
          const t = Math.min(1, (secs - idx * 4.4) / 2.6)
          const eased = t * t * (3 - 2 * t)
          window.scrollTo(0, spans[idx] + (spans[idx + 1] - spans[idx]) * eased)
          if (idx !== chapter) {
            explored = false
            chapter = idx
          }
          if (t === 1 && !explored && idx < 3 && secs - idx * 4.4 > 3) {
            document.querySelectorAll('.steps')[idx].querySelectorAll('button')[1].click()
            explored = true
          }
          if (secs >= 17.5) done()
          else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      })
      const end = performance.now()
      await new Promise((r) => setTimeout(r, 300))
      return {
        renderer,
        width: innerWidth,
        height: innerHeight,
        seconds: (end - start) / 1000,
        frames: deltas.length,
        meanFPS: +((deltas.length * 1000) / (end - start)).toFixed(1),
        p95FrameMs: +deltas.sort((a, b) => a - b)[Math.floor(0.95 * deltas.length)].toFixed(2),
        start: Math.round(start),
        startupTasks: window.long.filter((t) => t.start < start),
        scrollTasks: window.long.filter((t) => t.start >= start && t.start < end),
        resources: performance
          .getEntriesByType('resource')
          .filter((r) => /Scene-|renderer(?:\.worker)?-|poster-0/.test(r.name))
          .map((r) => [r.name.split('/').pop(), r.decodedBodySize]),
      }
    })
    const measured = await worker.evaluate(() => {
      self.sampling = false
      const t = self.times.filter((n) => n - self.times[0] <= 17500)
      return {
        workerFPS: +(((t.length - 1) * 1000) / (t.at(-1) - t[0])).toFixed(1),
        resources: performance
          .getEntriesByType('resource')
          .filter((r) => /renderer(?:\.worker)?-|\.bin|wear\.webp|brushed\.webp/.test(r.name))
          .map((r) => [r.name.split('/').pop(), r.decodedBodySize]),
      }
    })
    stats.workerFPS = measured.workerFPS
    const bytes = Object.fromEntries([...stats.resources, ...measured.resources])
    // Chromium can omit the worker's own entry from both performance timelines.
    const js = worker.url().split('/').pop()
    if (!bytes[js]) bytes[js] = (await (await p.request.get(worker.url())).body()).length
    stats.resources = bytes
    stats.sceneBytes = Object.values(bytes).reduce((a, b) => a + b, 0)
    assert(stats.resources[width === 390 ? 'compact.bin' : 'studio.bin'] > 0)
    const video = p.video()
    await ctx.close()
    await video.saveAs('proof/' + width + '-scroll.webm')
    await video.delete()
    console.log(stats)
    await writeFile('proof/' + width + '-motion.json', JSON.stringify(stats, null, 2))
    assert(stats.seconds >= 8 && stats.sceneBytes < 1500000)
    const page = await b.newPage(opts)
    await page.goto(url)
    await page.waitForSelector('.stage.live canvas')
    for (const percent of [0, 25, 50, 75, 100]) {
      await page.evaluate(
        (t) => scrollTo(0, ((document.documentElement.scrollHeight - innerHeight) * t) / 100),
        percent,
      )
      await page.waitForTimeout(1030)
      if (percent === 25 || percent === 50 || percent === 75) {
        const button = page
          .locator('.steps')
          .nth(percent / 25 - 1)
          .locator('button')
          .nth(1)
        await button.evaluate((el) => el.click())
        await page.waitForTimeout(percent === 25 ? 1550 : 890)
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
      await page.screenshot({ path: 'proof/' + width + '-' + percent + '.png' })
    }
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.locator('[aria-label="Use dark theme"]').click()
    await page.evaluate(() => scrollTo(0, 0))
    await page.waitForTimeout(1300)
    await page.screenshot({ path: 'proof/' + width + '-dark.png' })
    await page.close()
  }
} finally {
  await b.close()
}
