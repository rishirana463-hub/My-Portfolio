import { launch, options, url } from './browser.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
const b = await launch()
const logs = []
try {
  for (const w of [1912, 390]) {
    const p = await b.newPage({ ...options(w), viewport: { width: w, height: w === 390 ? 844 : 946 } })
    await p.goto(url)
    await p.waitForSelector('.stage.live canvas')
    const t = await p.locator('.chapter').evaluateAll((a) => a.map((n) => n.offsetTop))
    if (w === 390) {
      await p.evaluate((y) => scrollTo(0, y), t[1] - 470)
      await p.waitForSelector('.neighbor canvas[data-renderer]')
    }
    for (const worker of p.workers())
      await worker.evaluate(() => {
        self.count = 0
        self.addEventListener('message', ({ data }) => {
          if (data.control) self.input = data.control
        })
        self.inspectFrame = ({ body, chapter }) => {
          self.count++
          self.sample = {
            chapter,
            xyz: body.position.toArray(),
            degrees: body.rotation
              .toArray()
              .slice(0, 3)
              .map((v) => (v * 180) / Math.PI),
            front: body.getObjectByName('Shell').position.toArray(),
          }
        }
      })
    for (const pause of [false, true]) {
      if (pause) {
        await p.evaluate(() => scrollTo(0, 0))
        await p.locator('.motor').click()
      }
      await p.mouse.move(w / 2, w === 390 ? 422 : 473)
      for (const i of [1, 2, 3])
        for (const delta of [
          ...new Set([
            Math.round((t[i + 1] - t[i]) * (i === 1 ? -0.28 : w === 390 ? -0.81 : -0.49)),
            -100,
            0,
            100,
            Math.round((t[i + 1] - t[i]) * (w === 390 ? 0.17 : 0.49)),
            300,
            450,
          ]),
        ].sort((a, b) => a - b)) {
          await p.evaluate((y) => scrollTo(0, y), t[i] + delta)
          await p.waitForTimeout(delta < 0 ? 590 : 405)
          const active = p.locator('.rig [data-active]')
          const pos = await active.boundingBox()
          const worker = p.workers()[w === 390 ? Number(await active.getAttribute('data-chapter')) % 2 : 0]
          const info = await worker.evaluate(() => ({
            progress: self.input?.progress,
            paused: self.input?.paused,
            frames: self.count,
            ...self.sample,
          }))
          logs.push({ width: w, project: i, delta, scrollY: t[i] + delta, pos, ...info })
          if (i === 1 && [0, 100].includes(delta)) console.log(w, delta, JSON.stringify(info))
        }
    }
    await p.close()
  }
} finally {
  await b.close()
}
await mkdir('proof/scrub', { recursive: true })
await writeFile('proof/scrub/after.json', JSON.stringify(logs, null, 2))
