import { tuning as T } from './motion'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))

// Cache document coordinates on layout changes, never read layout per scroll.
export function measureAnchors(pages, header, small) {
  const intro = pages[0].querySelector('.intro')
  const style = getComputedStyle(intro)
  const hold = pages[0].offsetHeight - intro.offsetHeight
  const [left, right] = [...intro.querySelectorAll('h1 span')].map((n) => n.getBoundingClientRect())
  const slots = pages.map((el, i) => {
    const slot = el.querySelector('.slot').getBoundingClientRect()
    const center = slot.y - (i ? el : intro).getBoundingClientRect().top + slot.height / 2
    let x = slot.x + slot.width / 2
    let w = slot.width
    if (!i) {
      w = Math.min(w, (slot.height - 2 * T.gap) * T.aspect)
      if (!small) {
        x = (left.right + right.left) / 2
        w = Math.min(w, right.left - left.right - T.gap)
      }
    }
    const copy = el.querySelector('.copy')
    return {
      top: el.offsetTop,
      x,
      center,
      width: Math.max(1, w),
      height: small
        ? Math.max(1, Math.min(slot.height - 2 * T.gap, w * (i ? 1 / T.aspect : T.heroHeightRatio)))
        : undefined,
      copyTop: copy?.offsetTop,
      copyHeight: copy?.offsetHeight,
    }
  })
  const nav = header.offsetHeight
  const buffer = Math.ceil(Math.max(...slots.map((s) => s.width)))
  return {
    slots,
    buffer,
    bufferHeight: small ? Math.ceil(Math.max(...slots.map((s) => s.height))) : Math.round(buffer / T.aspect),
    hold,
    nav,
    indexTop: intro.querySelector('.index').offsetTop,
    clearance: Math.max(1, parseFloat(style.paddingTop) - nav),
    bottom: parseFloat(style.paddingBottom),
    small,
  }
}

// Phone scenes are part of the document. Keep one canvas on even chapters
// and the other on odd chapters. Only reuse a canvas after it scrolls away.
function phoneLayout(layout, y, height) {
  const { slots, hold } = layout
  const departure = Math.max(0, y - hold)
  const middle = height / 2
  const poses = slots.map((s, chapter) => {
    const center = chapter ? s.top + s.center - y : s.center - departure
    const progress = chapter
      ? (y - s.top) / ((slots[chapter + 1]?.top ?? s.top + height) - s.top)
      : y / (slots[1].top - hold) / T.referenceSpan
    const distance = Math.abs(center - middle)
    return {
      chapter,
      progress,
      distance,
      box: {
        x: s.x,
        y: center,
        width: s.width,
        height: s.height,
        documentY: chapter ? s.top + s.center : y >= hold ? hold + s.center : null,
      },
    }
  })
  const nearest = (a, b) => (a.distance <= b.distance ? a : b)
  const even = poses.filter((p) => p.chapter % 2 === 0).reduce(nearest)
  const odd = poses.filter((p) => p.chapter % 2 === 1).reduce(nearest)
  const current = nearest(even, odd)
  // Bring the shadow down as the backing clears the reels.
  if (even.chapter === 0) {
    const open = clamp((even.progress * T.scrollGain - T.explosionStart) / T.explosionDistance, 0, 1)
    even.box.shadow = -even.box.height * 0.13 * (1 - open * open * (3 - 2 * open))
  }
  return {
    ...current,
    active: current.chapter,
    departure,
    shift: slots.map(() => 0),
    neighbor: current === even ? odd : even,
  }
}

// A neighbouring chapter can put its links in the same column as the
// current cassette. Bound each anchor by those links, including parallax.
export function layoutAt(layout, y, height, quiet) {
  if (layout.small) return phoneLayout(layout, y, height)
  const { slots, hold, nav } = layout
  const departure = Math.max(0, y - hold)
  const shift = slots.map((s) => (quiet ? 0 : clamp((s.top - y) / height, -1, 1) * T.copyShift))
  const copyTop = (i) => slots[i].top - y + slots[i].copyTop + shift[i]
  const copyBottom = (i) => copyTop(i) + slots[i].copyHeight
  // Keep the canvas inside the unoccupied part of each column. During
  // a crossing both columns must be clear, so use the gap between copies.
  const smooth = (t) => {
    const u = clamp(t, 0, 1)
    return u * u * (3 - 2 * u)
  }
  const mix = (a, b, t) => a + (b - a) * t
  const fit = (x, center, width, top, bottom) => {
    const lo = Math.max(nav, top) + T.gap
    const hi = Math.min(height, bottom) - T.gap
    const span = Math.max(0, Math.min(width, (hi - lo) * T.aspect))
    const half = span / (2 * T.aspect)
    return { x, y: clamp(center, lo + half, hi - half), width: span }
  }
  const offset = (i) => (y - slots[i].top) / ((slots[i + 1]?.top ?? slots[i].top + height) - slots[i].top)
  function anchor(i) {
    const s = slots[i]
    if (!i) return { x: s.x, y: s.center - departure, width: s.width }
    const above = i === 1 ? slots[1].top - y : copyBottom(i - 1)
    const below = i + 1 < slots.length ? copyTop(i + 1) : height
    const center = s.copyTop + s.copyHeight / 2
    return fit(s.x, center, s.width, above, below)
  }
  const hero = anchor(0)
  if (hero.y + hero.width / (2 * T.aspect) > 0)
    return { active: 0, box: hero, shift, departure, progress: y / (slots[1].top - hold) / T.referenceSpan }
  let i = 1
  while (i < slots.length - 1 && y >= slots[i + 1].top) i++
  const t = offset(i)
  const from = anchor(i)
  const next = slots[i + 1] && anchor(i + 1)
  const active = next && t >= 0.5 ? i + 1 : i
  let box = from
  if (next && t > 0) {
    const travel = smooth((t - T.crossStart) / (1 - 2 * T.crossStart))
    const prepare = smooth((Math.min(t, 1 - t) - T.gatherStart) / (T.crossStart - T.gatherStart))
    const mid = (copyBottom(i) + copyTop(i + 1)) / 2
    const gap = Math.max(1, (copyTop(i + 1) - copyBottom(i) - 2 * T.gap) * T.aspect)
    const home = travel < 0.5 ? from : next
    const span = mix(home.width, Math.min(gap, slots[i].width, slots[i + 1].width), prepare)
    const center = mix(home.y, mid, prepare)
    const top = travel === 0 ? (i === 1 ? slots[1].top - y : copyBottom(i - 1)) : copyBottom(i)
    const bottom = travel === 1 ? (i + 2 < slots.length ? copyTop(i + 2) : height) : copyTop(i + 1)
    box = fit(mix(from.x, next.x, travel), center, span, top, bottom)
  }
  return { active, box, departure, shift, progress: i + t - active }
}

export function place(el, box, layout) {
  const w = Math.max(1, Math.floor(box.width))
  const h = Math.max(1, Math.floor(box.height ?? Math.round(w / T.aspect)))
  const { buffer, bufferHeight } = layout
  // Keep the drawing buffer stable. Only the containing slot changes chapter.
  const documentSlot = box.documentY != null
  el.style.setProperty('--shadow-y', Math.round(box.shadow || 0) + 'px')
  el.style.position = documentSlot ? 'absolute' : 'fixed'
  el.style.setProperty('--buffer', buffer + 'px')
  el.style.setProperty('--buffer-height', bufferHeight + 'px')
  el.style.setProperty('--buffer-x', Math.round((w - buffer) / 2) + 'px')
  el.style.setProperty('--buffer-y', Math.round((h - bufferHeight) / 2) + 'px')
  el.style.width = w + 'px'
  el.style.height = h + 'px'
  const y = box.documentY ?? box.y
  el.style.transform = 'translate3d(' + Math.round(box.x - w / 2) + 'px,' + Math.round(y - h / 2) + 'px,0)'
}
