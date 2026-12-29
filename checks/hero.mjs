import { launch, options, url } from './browser.mjs'
import assert from 'node:assert/strict'

// Compare the entire in-viewport part of each text run to the browser's
// intersection. Native scrolling may remove pixels only at the viewport top.
async function inspectHero(reduced) {
  const nodes = [...document.querySelectorAll('.intro h1 span, .role p, .role small')]
  if (nodes.length !== 4) throw Error('Missing hero copy')
  const range = document.createRange()
  const max = document.documentElement.scrollHeight - innerHeight
  const frame = () => new Promise(requestAnimationFrame)
  const failures = new Set()
  const origin = nodes.map((el) => el.getBoundingClientRect())
  const stage = document.querySelector('.stage')
  let previous = 0,
    lastScroll = 0
  for (let percent = 0; percent <= 38; percent += 0.5) {
    scrollTo(0, Math.round((max * percent) / 100))
    await frame()
    await frame()
    const entries = await new Promise((resolve) => {
      const observer = new IntersectionObserver((records) => {
        observer.disconnect()
        resolve(records)
      })
      nodes.forEach((el) => observer.observe(el))
    })
    const shift = origin[0].top - nodes[0].getBoundingClientRect().top
    if (shift < previous - 1 || shift > scrollY + 1) failures.add('unexpected heading translation')
    if (shift > 1 && previous > 1 && Math.abs(shift - previous - (scrollY - lastScroll)) > 1)
      failures.add('non-native hero scroll')
    previous = shift
    lastScroll = scrollY
    for (const { target, boundingClientRect: box, intersectionRect: visible } of entries) {
      const label = target.textContent
      const initial = origin[nodes.indexOf(target)]
      const fail = (cause) => failures.add(label + ' at ' + percent + '%: ' + cause)
      if (!box.width || !box.height || Math.abs(box.height - initial.height) > 0.5)
        fail('collapsed or resized')
      if (!reduced && percent <= 10 && (box.top < 0 || box.bottom > innerHeight)) fail('left during opening')
      if (box.bottom <= 0) continue
      if (Math.abs(box.top + shift - initial.top) > 1) fail('moved separately from name')
      const model = stage.getBoundingClientRect()
      if (
        model.top < box.bottom &&
        model.bottom > box.top &&
        model.left < box.right &&
        model.right > box.left
      )
        fail('stage intersects text')
      const expected = box.bottom - Math.max(0, box.top)
      if (visible.width < box.width - 0.1 || visible.height < expected - 0.1)
        fail('ancestor or viewport clipping')
      for (let el = target; el; el = el.parentElement) {
        const css = getComputedStyle(el)
        if (
          css.opacity !== '1' ||
          css.visibility !== 'visible' ||
          css.maskImage !== 'none' ||
          css.clipPath !== 'none'
        )
          fail('mask or fade on ' + el.className)
      }
      // IntersectionObserver alone cannot see an overlapping fixed header.
      range.selectNodeContents(target)
      for (const r of range.getClientRects()) {
        const top = Math.max(0, r.top, box.top),
          bottom = Math.min(box.bottom, r.bottom)
        if (bottom - top < 1) continue
        for (let x = Math.ceil(r.left); x < r.right; x += 6) {
          for (const y of [top + 0.5, (top + bottom) / 2, bottom - 0.5]) {
            const front = document.elementFromPoint(x, y)
            if (front !== target) fail('covered by ' + (front?.className || front?.tagName))
          }
        }
      }
    }
    for (const el of document.querySelectorAll('header a, header button, aside a, .stage')) {
      const rect = el.getBoundingClientRect()
      if (rect.left < -0.5 || rect.right > innerWidth + 0.5) failures.add('side overflow ' + el.className)
    }
    const resume = document.querySelector('.resume').getBoundingClientRect()
    if (resume.top < 0 || resume.bottom > innerHeight) failures.add('resume clipped')
    if (document.documentElement.scrollWidth > innerWidth) failures.add('horizontal scroll')
  }
  if (nodes.some((el) => el.getBoundingClientRect().bottom > 0)) failures.add('hero never left')
  return [...failures]
}

const browser = await launch()
const errors = []
try {
  for (const width of [1440, 390]) {
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const page = await browser.newPage({ ...options(width), reducedMotion })
      await page.goto(url)
      await page.waitForSelector('.stage.live canvas')
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all(
          document
            .querySelector('.intro')
            .getAnimations({ subtree: true })
            .map((a) => a.finished),
        )
      })
      // Make non-interactive paint layers participate in hit testing too.
      await page.addStyleTag({
        content:
          '.intro h1 span, .role p, .role small, .stage, .shadow, .rig { pointer-events:auto!important }',
      })
      const issues = await page.evaluate(inspectHero, reducedMotion === 'reduce')
      console.log(width, reducedMotion, issues.length, issues.slice(0, 5))
      errors.push(...issues)
      await page.close()
    }
  }
} finally {
  await browser.close()
}
assert.equal(errors.length, 0, errors.slice(0, 8).join('\n'))
