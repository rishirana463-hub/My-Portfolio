import { launch, url, options } from './browser.mjs'
const b = await launch()
try {
  const p = await b.newPage(options(1440))
  p.on('console', (m) => console.log(m.text().slice(0, 380)))
  p.on('pageerror', (e) => console.log('error', e.stack.slice(0, 620)))
  p.on('requestfailed', (r) => console.log(r.url().slice(0, 120)))
  await p.goto(url)
  await p.waitForTimeout(3600)
  console.log(
    await p.evaluate(() => [
      document.querySelector('.stage').className,
      document.querySelector('canvas')?.dataset.renderer,
      document.querySelector('canvas')?.dataset.triangles,
    ]),
  )
  await p.screenshot({ path: 'proof/check.png' })
} finally {
  await b.close()
}
