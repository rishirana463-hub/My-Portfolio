import { launch, options, url } from './browser.mjs'
import sharp from 'sharp'
const browser = await launch()
try {
  const p = await browser.newPage(options(1440))
  await p.goto(url)
  await p.waitForSelector('.stage.live canvas')
  await p.addStyleTag({
    content:
      'html,body{background:transparent!important}main,header,aside,.shadow{visibility:hidden!important}',
  })
  for (let i = 0; i <= 4; i++) {
    await p.evaluate((i) => scrollTo(0, document.querySelectorAll('.chapter')[i].offsetTop), i)
    await p.waitForTimeout(1100)
    const shot = await p.locator('.stage.live').screenshot({ omitBackground: true })
    await sharp(shot)
      .webp({ quality: 90 })
      .toFile('public/poster-' + i + '.webp')
  }
} finally {
  await browser.close()
}
