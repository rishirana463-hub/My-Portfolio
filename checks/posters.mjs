import { launch, options, url } from './browser.mjs'
import sharp from 'sharp'
const browser = await launch()
try {
  const mobile = process.argv.includes('--mobile')
  const p = await browser.newPage(mobile ? { ...options(390), deviceScaleFactor: 1.5 } : options(1440))
  if (mobile) await p.addInitScript(() => localStorage.setItem('rr-paused', 'true'))
  await p.goto(url)
  await p.waitForSelector('.stage.live canvas')
  await p.addStyleTag({
    content:
      'html,body{background:transparent!important}main,header,aside,.shadow{visibility:hidden!important}',
  })
  for (let i = 0; i <= (mobile ? 0 : 4); i++) {
    await p.evaluate((i) => scrollTo(0, document.querySelectorAll('.chapter')[i].offsetTop), i)
    await p.waitForTimeout(1100)
    const shot = await p.locator('.stage.live').screenshot({ omitBackground: true })
    await sharp(shot)
      .webp({ quality: 90 })
      .toFile(mobile ? 'public/poster-mobile.webp' : 'public/poster-' + i + '.webp')
  }
} finally {
  await browser.close()
}
