import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import sharp from 'sharp'

// Run with node checks/print.mjs. Bake all of the paint and wear offline.
const font = (await readFile(new URL('../public/inter.woff2', import.meta.url))).toString('base64')
const browser = await chromium.launch({ channel: 'chromium', args: ['--disable-gpu'] })
try {
  const page = await browser.newPage()
  const maps = await page.evaluate(async (font) => {
    const face = new FontFace('Print', 'url(data:font/woff2;base64,' + font + ')', {
      weight: '100 900',
    })
    document.fonts.add(await face.load())
    let seed = 398
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    function surface(width, height) {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      return canvas.getContext('2d', { alpha: false, willReadFrequently: true })
    }

    // Work in millimetres on a 90 x 40 label. The mesh removes the window.
    const label = surface(2048, 910)
    const scale = label.canvas.width / 90
    label.scale(scale, scale)
    const ivory = '#fbf5df',
      ink = '#181813',
      orange = '#ff4c13'
    function stripe(y, h, color) {
      label.fillStyle = color
      label.fillRect(0, y, 90, h)
    }
    stripe(0, 40, ivory)
    stripe(14.35, 0.24, ink)
    stripe(14.95, 0.48, orange)
    stripe(15.8, 14.55, orange)
    stripe(30.8, 2.3, orange)
    stripe(33.55, 1.4, orange)
    stripe(35.4, 0.8, orange)
    stripe(36.65, 0.45, orange)
    stripe(37.55, 1.3, ink)
    stripe(39.2, 0.8, orange)

    // Align ink bounds rather than the different side bearings on each line.
    function type(text, x, baseline, size, weight, tracking, width, color = ink) {
      label.save()
      label.fillStyle = color
      label.font = weight + ' 100px Print'
      label.letterSpacing = tracking + 'px'
      const box = label.measureText(text)
      label.translate(x, baseline)
      label.scale(width / (box.actualBoundingBoxRight + box.actualBoundingBoxLeft), size / 100)
      label.fillText(text, box.actualBoundingBoxLeft, 0)
      label.restore()
    }
    type('Rishi Rana', 2.15, 8.2, 9.1, 860, -5, 36.6)
    type('Full Stack Engineer', 2.22, 12.48, 4.15, 660, -2.5, 36.4)
    const tracks = ['QuickDrop', 'LoopLane', 'College Complaint Management System']
    for (const [i, name] of tracks.entries()) {
      const y = 4.2 + 4.07 * i
      type('0' + (i + 1), 41.6, y, 3.05, 820, -3, 3.35, '#e73e0e')
      type(name, 46.3, y, 3.08, 735, -2.5, [10.65, 10.2, 41.55][i])
      if (i < 2) {
        label.fillStyle = ink
        label.fillRect(41.6, y + 1.12, 46.25, 0.103)
      }
    }
    type('A', 1.16, 26.55, 9.6, 900, -5, 7.22)
    label.beginPath()
    label.moveTo(88.1, 23.05)
    label.lineTo(82.55, 19.65)
    label.lineTo(82.55, 26.45)
    label.fillStyle = ink
    label.fill()

    // Signed distances to the outside and the reel opening, in mm.
    function edge(x, y, w, h, r) {
      const u = Math.abs(x) - w + r,
        v = Math.abs(y) - h + r
      return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(0, Math.max(u, v)) - r
    }
    function pixels(ctx, fn) {
      const { width, height } = ctx.canvas
      const data = ctx.getImageData(0, 0, width, height)
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4
          const v = fn(x, y, data.data[i])
          for (let j = 0; j < 3; j++) data.data[i + j] += v
        }
      ctx.putImageData(data, 0, 0)
    }
    pixels(label, (x, y, red) => {
      const u = x / scale - 45,
        v = y / scale - 20
      const d = Math.min(-edge(u, v, 45, 20, 2.2), edge(u, v - 6.75, 35.5, 10.75, 7.6))
      if (d < -0.18) return 0
      const rim = Math.exp(-Math.max(d, 0) * 3)
      const age = 1.6 * Math.sin(u * 0.7 + Math.sin(v * 1.6)) + Math.sin(v * 2.1 + u * 0.55)
      const flecks = random() < 0.001 + 0.034 * rim ? (red < 100 ? 100 : -62) * random() : 0
      return age + flecks + (random() + random() - 1) * (12 + rim * 48) - rim * 21
    })

    const wear = surface(1024, 650)
    wear.fillStyle = '#afafaf'
    wear.fillRect(0, 0, 1024, 650)
    // Partial oily prints, with bent ridges spiralling around an offset core.
    const prints = [
      [87, 148, 0.57, 94],
      [944, 525, -0.65, 86],
      [808, 49, 1.36, 70],
      [255, 602, -0.5, 60],
    ]
    pixels(wear, (x, y) => {
      let value = (random() + random() - 1) * 15
      for (const [cx, cy, angle, r] of prints) {
        const dx = (x - cx) / r,
          dy = (y - cy) / r
        if (Math.abs(dx) > 1.3 || Math.abs(dy) > 1.3) continue
        const u = (dx * Math.cos(angle) - dy * Math.sin(angle)) * 1.4
        const v = dx * Math.sin(angle) + dy * Math.cos(angle)
        const taper = 1 - u * u - v * v
        if (taper <= 0) continue
        const a = u - 0.26 * v * v + 0.05 * Math.sin(5 * v + u),
          b = v - 0.15 + 0.14 * u * u
        const phase = Math.hypot(a, b) * r * 1.19 + Math.atan2(b, a) + 0.32 * Math.sin(12 * a + 6 * b)
        const pressure =
          0.7 +
          0.19 * Math.cos(13 * u + 6 * v) +
          0.09 * Math.sin(v * 24 - u * 15) +
          0.08 * Math.sin(41 * u + v * 67)
        const ridge = Math.max(0, Math.cos(phase + 0.2 * Math.sin(6 * u + 35 * v)))
        value -= taper * (7 + ridge * 72) * pressure * (0.45 + 0.55 * random())
      }
      return value
    })
    for (let i = 0; i < 370; i++) {
      const x = random() * 1024,
        y = random() * 650
      const length = 2 + random() ** 4 * 88,
        angle = random() * Math.PI
      wear.beginPath()
      wear.moveTo(x, y)
      wear.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length)
      wear.strokeStyle = random() < 0.78 ? '#333333' : '#ffffff'
      wear.lineWidth = 0.3 + random() * 0.8
      wear.globalAlpha = 0.12 + random() * 0.55
      wear.stroke()
    }
    const brushed = surface(256, 128)
    brushed.fillStyle = '#acacac'
    brushed.fillRect(0, 0, 256, 128)
    let grain
    pixels(brushed, (x) => {
      if (!x) grain = (random() - 0.5) * 60
      return grain + (random() - 0.5) * 25
    })
    return [label, wear, brushed].map((ctx) => ctx.canvas.toDataURL().split(',')[1])
  }, font)
  for (const [i, name] of ['print', 'wear', 'brushed'].entries()) {
    const png = Buffer.from(maps[i], 'base64')
    const limit = [105000, 52000, 8000][i]
    let quality = [67, 69, 83][i],
      webp
    do {
      webp = await sharp(png).webp({ quality, effort: 6, smartSubsample: true }).toBuffer()
      if (webp.length <= limit) break
      quality -= 2
    } while (quality > 20)
    if (webp.length > limit) throw new Error(name + ' exceeded budget')
    await writeFile(new URL('../public/' + name + '.webp', import.meta.url), webp)
    console.log(name, webp.length, 'bytes, quality', quality)
  }
} finally {
  await browser.close()
}
