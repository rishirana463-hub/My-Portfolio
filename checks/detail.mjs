import { launch, url, options } from './browser.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const browser = await launch()
try {
  const p = await browser.newPage({
    ...options(1440),
    viewport: { width: 1280, height: 1050 },
    deviceScaleFactor: 2,
  })
  p.setDefaultTimeout(12000)
  p.on('pageerror', (e) => console.error(e.message))
  await p.goto(url)
  await p.waitForSelector('.stage.live canvas')
  await p.addStyleTag({
    content:
      'body main,header,aside{visibility:hidden!important}.stage{transform:none!important;left:55px!important;top:25px!important;width:1170px!important;height:1000px!important;--buffer:1170px!important;--buffer-height:1000px!important;--buffer-x:0px!important;--buffer-y:0px!important}',
  })
  // Match the isolated camera to the 1170px inspection slot, including during scroll.
  await p.workers()[0].evaluate(() => {
    const receive = self.onmessage
    self.onmessage = (e) => {
      if (e.data.control) e.data.control.slotWidth = 1170
      return receive.call(self, e)
    }
    self.dispatchEvent(new MessageEvent('message', { data: { control: { slotWidth: 1170 } } }))
  })
  await p.waitForTimeout(1700)
  assert.equal(await p.locator('canvas').evaluate((c) => c.width), 2340)
  const capture = async (name) => {
    await p.screenshot({ path: 'proof/' + name + '.png' })
    await sharp('proof/' + name + '.png')
      .resize(864)
      .png()
      .toFile('proof/' + name + '-preview.png')
  }
  await capture('closeup-2x')
  await p.evaluate(() => scrollTo(0, document.querySelectorAll('.chapter')[1].offsetTop * 0.36))
  await p.waitForTimeout(1500)
  await capture('exploded-2x')
  await p.evaluate(() => scrollTo(0, 0))
  await p.waitForTimeout(1200)
  await p.mouse.move(600, 485)
  await p.mouse.down()
  await p.mouse.move(643, 260, { steps: 14 })
  await p.waitForTimeout(410)
  await capture('openings-2x')
  await p.mouse.move(590, 844, { steps: 20 })
  await p.waitForTimeout(410)
  await capture('tabs-2x')
  await p.mouse.up()
  await p.mouse.move(0, 0)

  await p.close()
  const desktop = await browser.newPage(options(1440))
  await desktop.goto(url)
  await desktop.waitForSelector('.stage.live canvas')
  for (const t of [0.36, 0.59, 0.79]) {
    await desktop.evaluate((t) => scrollTo(0, t * innerHeight), t)
    await desktop.waitForTimeout(780)
    await sharp(await desktop.screenshot())
      .resize(780)
      .png()
      .toFile('proof/entry' + Math.round(t * 100) + '.png')
  }
} finally {
  await browser.close()
}
