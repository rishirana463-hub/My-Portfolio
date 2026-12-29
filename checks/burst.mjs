import { launch, options, url } from './browser.mjs'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
const browser = await launch(),
  reports = []
try {
  for (const width of [1912, 390]) {
    const p = await browser.newPage({
      ...options(width),
      viewport: { width, height: width === 390 ? 844 : 946 },
    })
    await p.goto(url)
    await p.waitForSelector('.stage.live canvas')
    const w = p.workers()[0]
    for (const paused of [false, true]) {
      if (paused) {
        await p.evaluate(() => scrollTo(0, 0))
        await p.locator('.motor').click()
      }
      const top = await p
        .locator('.chapter')
        .nth(2)
        .evaluate((el) => el.offsetTop)
      await p.evaluate((y) => scrollTo(0, y), top)
      await p.waitForTimeout(720)
      await w.evaluate(() => {
        self.poses = []
        self.inspectFrame = ({ body }) => self.poses.push(body.quaternion.toArray())
        self.dispatchEvent(new MessageEvent('message', { data: { control: {} } }))
      })
      await p.waitForTimeout(150)
      await p.mouse.wheel(0, 1200)
      await p.waitForTimeout(800)
      const frames = await w.evaluate(() => self.poses)
      const angle = Math.max(
        ...frames
          .slice(1)
          .map(
            (q, i) =>
              (360 / Math.PI) *
              Math.acos(Math.min(1, Math.abs(q.reduce((s, v, j) => s + v * frames[i][j], 0)))),
          ),
      )
      const distance = (await p.evaluate(() => scrollY)) - top
      assert.equal(distance, 1200)
      assert(angle > 0 && angle < 15)
      const row = { width, paused, distance, frames: frames.length, angle }
      reports.push(row)
      console.log(row)
    }
    await p.close()
  }
} finally {
  await browser.close()
}
await writeFile('proof/scrub/burst.json', JSON.stringify(reports, null, 2))
