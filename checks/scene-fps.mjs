import { launch, options, url } from './browser.mjs'
import { writeFile, mkdir } from 'node:fs/promises'
const b = await launch()
const log = []
await mkdir('proof/scene', { recursive: true })
try {
  for (const w of [1912, 1440, 390]) {
    const opts = options(w)
    if (w === 1912) opts.viewport.height = 946
    const p = await b.newPage(opts)
    await p.goto(url)
    await p.waitForSelector('.stage.live canvas')
    await p.waitForTimeout(1300)
    const worker = p.workers()[0]
    for (const paused of [false, true]) {
      if (paused) {
        await p.evaluate(() => scrollTo(0, 0))
        await p.locator('.motor').click()
        await p.waitForTimeout(600)
      }
      await worker.evaluate(() => {
        self.rendered = 0
        self.inspectFrame = () => self.rendered++
      })
      const stats = await p.evaluate(async () => {
        const marks = [],
          tasks = []
        const observer = new PerformanceObserver((list) => {
          for (const task of list.getEntries()) if (task.duration > 50) tasks.push(task.duration)
        })
        observer.observe({ type: 'longtask' })
        const h = document.documentElement.scrollHeight - innerHeight
        const start = performance.now()
        await new Promise((r) => {
          function tick(t) {
            marks.push(t)
            const u = Math.min(1, Math.max(0, (t - start) / 8500))
            scrollTo(0, u * h)
            if (u < 1) requestAnimationFrame(tick)
            else r()
          }
          requestAnimationFrame(tick)
        })
        observer.disconnect()
        return { seconds: (marks.at(-1) - start) / 1000, frames: marks.length - 1, tasks }
      })
      const count = await worker.evaluate(() => self.rendered)
      const result = {
        w,
        paused,
        ...stats,
        pageFPS: +(stats.frames / stats.seconds).toFixed(1),
        sceneFPS: +(count / stats.seconds).toFixed(1),
      }
      console.log(result)
      log.push(result)
    }
    await p.close()
  }
} finally {
  await b.close()
}
await writeFile('proof/scene/fps.json', JSON.stringify(log, null, 2))
