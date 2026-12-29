import lighthouse from 'lighthouse'
import { launch } from 'chrome-launcher'
import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'
import { url } from './browser.mjs'
for (const mode of ['mobile', 'desktop']) {
  const browser = await launch({
    chromePath: chromium.executablePath(),
    chromeFlags: ['--headless', '--enable-gpu', '--use-angle=d3d11', '--no-first-run'],
  })
  try {
    const config =
      mode === 'desktop' ? (await import('lighthouse/core/config/desktop-config.js')).default : undefined
    const result = await lighthouse(
      url,
      {
        port: browser.port,
        output: 'html',
        onlyCategories: ['performance', 'accessibility', 'seo', 'best-practices'],
      },
      config,
    )
    console.log(
      mode,
      Object.fromEntries(Object.values(result.lhr.categories).map((c) => [c.id, c.score * 100])),
    )
    console.log(
      Object.values(result.lhr.audits)
        .filter((a) => a.score !== null && a.score < 0.95)
        .map((a) => [a.id, a.displayValue]),
    )
    await writeFile('proof/' + mode + '.html', result.report)
    await writeFile('proof/' + mode + '.json', JSON.stringify(result.lhr))
  } finally {
    await browser.kill()
  }
}
