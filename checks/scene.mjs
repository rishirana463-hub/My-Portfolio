import assert from 'node:assert/strict'
import { writeFile, mkdir } from 'node:fs/promises'
import { launch, options, url } from './browser.mjs'

// The worker callback exists only for this browser session. Test the rendered
// transforms including meshopt vertex decoding and every hardware instance.
function instrument() {
  self.frames = []
  self.inspectFrame = ({ body, camera, chapter, gl, label }) => {
    self.model = { body, camera, chapter, gl, label }
    self.frames.push(body.quaternion.toArray())
  }
  self.dispatchEvent(new MessageEvent('message', { data: { control: {} } }))
}
function projection() {
  const { body, camera, gl, chapter, label } = self.model
  const context = gl.getContext()
  const bounds = [Infinity, Infinity, -Infinity, -Infinity]
  const view = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse)
  const matrix = view.clone(),
    instance = view.clone(),
    point = body.position.clone()
  body.traverseVisible((mesh) => {
    if (!mesh.isMesh) return
    const pos = mesh.geometry.attributes.position
    for (let j = 0; j < (mesh.isInstancedMesh ? mesh.count : 1); j++) {
      matrix.multiplyMatrices(view, mesh.matrixWorld)
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(j, instance)
        matrix.multiply(instance)
      }
      for (let i = 0; i < pos.count; i++) {
        point.fromBufferAttribute(pos, i).applyMatrix4(matrix)
        const x = (point.x + 1) / 2,
          y = (1 - point.y) / 2
        bounds[0] = Math.min(bounds[0], x)
        bounds[1] = Math.min(bounds[1], y)
        bounds[2] = Math.max(bounds[2], x)
        bounds[3] = Math.max(bounds[3], y)
      }
    }
  })
  const map = label.material.map
  return {
    chapter,
    bounds,
    scale: camera.projectionMatrix.elements[5] / camera.position.z,
    pixels: [context.drawingBufferWidth, context.drawingBufferHeight],
    aa: context.getContextAttributes().antialias,
    texture: map.image.width,
    anisotropy: map.anisotropy,
    mipmaps: map.generateMipmaps,
  }
}
function inspectPage({ bounds, chapter }) {
  const host = document.querySelector('.rig [data-active]')
  const canvas = host.querySelector('canvas')
  if (+host.dataset.chapter !== chapter) throw Error('wrong scene at active slot')
  if (!canvas) throw Error('lost WebGL')
  const r = canvas.getBoundingClientRect()
  const [x, y, X, Y] = bounds
  const model = [r.x + x * r.width, r.y + y * r.height, r.x + X * r.width, r.y + Y * r.height]
  // A scrolled phone scene passes behind the opaque fixed navigation.
  const header = document.querySelector('header')
  const visibleTop =
    innerWidth <= 760 && getComputedStyle(header).visibility === 'visible'
      ? header.getBoundingClientRect().bottom
      : 0
  const hits = []
  const test = (b, name) => {
    if (
      b.width > 0 &&
      b.height > 0 &&
      model[0] < b.right &&
      Math.max(model[1], visibleTop) < b.bottom &&
      model[2] > b.left &&
      model[3] > b.top
    )
      hits.push(name)
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  while (walker.nextNode()) {
    const n = walker.currentNode
    if (!n.textContent.trim() || getComputedStyle(n.parentElement).visibility !== 'visible') continue
    range.selectNodeContents(n)
    for (const b of range.getClientRects()) test(b, n.textContent.slice(0, 30))
  }
  for (const el of document.querySelectorAll('.copy, a, button, .copy img'))
    test(el.getBoundingClientRect(), el.className || el.tagName)
  return {
    slot: host.getBoundingClientRect().toJSON(),
    model,
    hits,
    width: r.width,
    height: r.height,
    dpr: devicePixelRatio,
  }
}

async function burst(page, worker) {
  await worker.evaluate(() => (self.frames = []))
  const client = await page.context().newCDPSession(page)
  const start = performance.now(),
    events = []
  for (let i = 0; i < 10; i++) {
    await new Promise((done) => setTimeout(done, Math.max(0, start + (i * 100) / 9 - performance.now())))
    events.push(
      client.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 50, y: 220, deltaY: 120, deltaX: 0 }),
    )
  }
  const elapsed = performance.now() - start
  await Promise.all(events)
  await page.waitForTimeout(540)
  await client.detach()
  const frames = await worker.evaluate(() => self.frames)
  assert(frames.length > 1, 'missing wheel frames')
  let max = 0
  for (let i = 1; i < frames.length; i++) {
    const dot = frames[i].reduce((sum, q, j) => sum + q * frames[i - 1][j], 0)
    max = Math.max(max, (360 / Math.PI) * Math.acos(Math.min(1, Math.abs(dot))))
  }
  assert(max <= 15, 'rotation jumped ' + max + ' degrees')
  return { frames: frames.length, maxDegrees: +max.toFixed(2), wheelMs: Math.round(elapsed) }
}

const b = await launch(),
  report = []
try {
  for (const width of [1912, 1440, 390]) {
    const opts = options(width)
    if (width === 1912) opts.viewport.height = 946
    const page = await b.newPage(opts)
    page.setDefaultTimeout(15000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(url)
    await page.waitForSelector('.stage.live canvas')
    await page.locator('.motor').click()
    await page.waitForTimeout(400)
    assert.equal(await page.locator('.stage.live canvas').count(), 1, 'Pause must keep the live canvas')
    await page.reload()
    await page.waitForSelector('.stage.live canvas')
    assert.equal(await page.locator('.motor').getAttribute('aria-pressed'), 'true')
    const worker = page.workers()[0]
    await worker.evaluate(instrument)
    const tops = await page.locator('.chapter').evaluateAll((ns) => ns.map((n) => n.offsetTop))
    if (width <= 760) {
      await page.evaluate((y) => scrollTo(0, y), tops[1] - 470)
      await page.waitForSelector('.neighbor canvas[data-renderer]')
      await page.workers()[1].evaluate(instrument)
    }
    for (const paused of [true, false]) {
      if (!paused) {
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.locator('.motor').click()
        await page.mouse.move(width / 2, opts.viewport.height / 2)
      }
      const coordinates = []
      const scales = new Map()
      function checkZoom(info) {
        const initial = scales.get(info.chapter) ?? info.scale
        scales.set(info.chapter, initial)
        assert(
          Math.abs(info.scale / initial - 1) < 0.035,
          'Camera zoom changed during scroll ' + JSON.stringify({ initial, info }),
        )
      }
      if (width <= 760) {
        for (const y of [0, 200, 400, 550, 740]) {
          await page.evaluate((y) => scrollTo(0, y), y)
          await page.waitForTimeout(380)
          const info = await worker.evaluate(projection)
          assert.equal(info.chapter, 0)
          checkZoom(info)
        }
      }
      for (let project = 1; project <= 3; project++) {
        for (const fraction of [0, 0.1, 0.2, 0.3, 0.4, 0.49, 0.51, 0.6, 0.75, 0.9]) {
          const y = tops[project] + (tops[project + 1] - tops[project]) * fraction
          await page.evaluate((y) => scrollTo(0, y), y)
          await page.waitForTimeout(315)
          const active = await page.locator('.rig [data-active]').getAttribute('data-chapter')
          const renderer = width <= 760 ? page.workers()[Number(active) % 2] : worker
          const info = await renderer.evaluate(projection)
          if (width <= 760) checkZoom(info)
          const state = await page.evaluate(inspectPage, info)
          const context = JSON.stringify({ width, paused, project, fraction, info, state })
          const [left, top, right, bottom] = state.model
          // A phone slot scrolls offscreen with the chapter. Check the whole
          // projection against that slot, including the part beyond the fold.
          assert(left >= 0 && right <= width, context)
          if (width <= 760) {
            const slot = state.slot
            assert(
              top >= slot.top && bottom <= slot.bottom && left >= slot.left && right <= slot.right,
              context,
            )
            assert(bottom > 0 && top < opts.viewport.height, context)
          } else assert(top >= 0 && bottom <= opts.viewport.height, context)
          assert(
            info.bounds.every((v) => v >= 0 && v <= 1),
            context,
          )
          assert(!state.hits.length, context)
          assert(info.aa && info.texture >= 2048 && info.mipmaps && info.anisotropy >= 8, context)
          assert(info.chapter === project || info.chapter === project + 1, context)
          if (fraction === 0) assert.equal(info.chapter, project)
          const ratio = Math.min(state.dpr, width < 761 ? 1.5 : 2)
          assert(
            Math.abs(info.pixels[0] - state.width * ratio) < 1 &&
              Math.abs(info.pixels[1] - state.height * ratio) < 1,
            context,
          )
          coordinates.push({ project, fraction, chapter: info.chapter, bounds: state.model.map(Math.round) })
        }
      }
      await page.evaluate((y) => scrollTo(0, y), tops[2])
      await page.waitForTimeout(670)
      if (paused) {
        const frameCount = await worker.evaluate(() => self.frames.length)
        await page.waitForTimeout(200)
        assert.equal(await worker.evaluate(() => self.frames.length), frameCount, 'paused renderer must idle')
        await page.locator('.track1 .steps button').nth(1).click()
        await page.waitForTimeout(150)
        assert((await worker.evaluate(() => self.frames.length)) > frameCount, 'paused step did not redraw')
      }
      const wheel = await burst(page, worker)
      assert(
        Math.abs((await page.evaluate(() => scrollY)) - tops[2] - 1200) < 3,
        'wheel burst did not reach 1200px',
      )
      console.log(width, { paused, positions: coordinates.length, ...wheel })
      report.push({ width, paused, coordinates, wheel })
    }
    await page.evaluate((y) => scrollTo(0, y), tops[4])
    await page.waitForTimeout(470)
    const profile = await worker.evaluate(projection)
    assert(profile.bounds.every((v) => v >= 0 && v <= 1) && profile.chapter === 4)
    await page.evaluate((y) => scrollTo(0, y), tops[1] * 0.47)
    await page.waitForTimeout(600)
    const exploded = await worker.evaluate(projection)
    assert(exploded.bounds.every((v) => v >= 0 && v <= 1) && exploded.chapter === 0)
    assert.deepEqual(errors, [])
    await page.close()
  }
  // Exercise DPR caps on a simulated 3x display, including idle resize.
  for (const width of [1912, 1440, 390]) {
    const p = await b.newPage({
      ...options(width),
      viewport: { width, height: width === 1912 ? 946 : options(width).viewport.height },
      deviceScaleFactor: 3,
      reducedMotion: 'reduce',
    })
    await p.goto(url)
    await p.waitForSelector('.stage.live canvas')
    assert.equal(await p.locator('.motor').getAttribute('aria-pressed'), 'true')
    const dimensions = async () => {
      await p.waitForTimeout(520)
      const sizes = await p
        .locator('.stage.live canvas')
        .evaluate((el) => [el.width, el.height, el.clientWidth, el.clientHeight])
      const ratio = width === 390 ? 1.5 : 2
      for (let k = 0; k < 2; k++) assert(Math.abs(sizes[k] - sizes[k + 2] * ratio) < 1, JSON.stringify(sizes))
      return sizes
    }
    const tops = await p.locator('.chapter').evaluateAll((ns) => ns.map((n) => n.offsetTop))
    await p.evaluate((y) => scrollTo(0, y), tops[2])
    const paused = await dimensions()
    await p.setViewportSize({ width: width - 25, height: options(width).viewport.height - 32 })
    const resized = await dimensions()
    await p.locator('.motor').click()
    const playing = await dimensions()
    console.log(width, { paused, resized, playing })
    await p.close()
  }
} finally {
  await b.close()
}
await mkdir('proof/scene', { recursive: true })
await writeFile('proof/scene/checks.json', JSON.stringify(report, null, 2))
