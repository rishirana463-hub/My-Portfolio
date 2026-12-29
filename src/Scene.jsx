import React, { useRef, useEffect } from 'react'
import { tuning as T } from './motion'
import { subscribe } from './controls'
function gestures(canvas, notify) {
  const state = { drag: false, yaw: 0, pitch: 0, vy: 0, vx: 0, hover: false }
  const host = canvas.closest('.stage,.neighbor')
  const events = new AbortController()
  let px, py, last
  const listen = (name, fn) => host.addEventListener('pointer' + name, fn, { signal: events.signal })
  listen('enter', () => {
    state.hover = true
    notify({ hover: true })
  })
  listen('leave', () => {
    state.hover = false
    notify({ hover: false })
  })
  listen('down', (e) => {
    if (e.button !== 0 || !e.isPrimary) return
    host.setPointerCapture(e.pointerId)
    state.drag = true
    state.vx = state.vy = 0
    notify({ drag: true, vx: 0, vy: 0 })
    px = e.clientX
    py = e.clientY
    last = e.timeStamp
  })
  listen('move', (e) => {
    if (!state.drag || !e.isPrimary) return
    const dx = e.clientX - px,
      dy = e.clientY - py
    const rate = T.drag / host.getBoundingClientRect().width,
      dt = Math.max(10, e.timeStamp - last) / 1000

    const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
    state.vx = clamp((dx * rate) / dt, -T.maxYawSpeed, T.maxYawSpeed)
    state.vy = clamp((dy * rate) / dt, -T.maxPitchSpeed, T.maxPitchSpeed)
    notify({ dx: dx * rate, dy: dy * rate, vx: state.vx * T.inertia, vy: state.vy * T.inertia })
    px = e.clientX
    py = e.clientY
    last = e.timeStamp
  })
  const release = (e) => {
    state.drag = false
    if (e.timeStamp - last > 95) state.vx = state.vy = 0
    notify({ drag: false, vx: state.vx, vy: state.vy })
  }
  listen('lostpointercapture', release)
  listen('cancel', release)
  state.stop = () => events.abort()
  return state
}

export default function Scene({ control, small, ready, fail }) {
  const holder = useRef(null)
  useEffect(() => {
    if (!HTMLCanvasElement.prototype.transferControlToOffscreen) {
      fail()
      return
    }
    const canvas = document.createElement('canvas')
    const host = holder.current
    host.appendChild(canvas)
    const worker = new Worker(new URL('./renderer.jsx', import.meta.url), { type: 'module' })
    let closed = false,
      last = '',
      timeout = setTimeout(fail, 18000)
    const ratio = () => Math.min(devicePixelRatio, small ? T.mobileDpr : T.dpr)
    const size = () => ({ width: canvas.clientWidth, height: canvas.clientHeight, top: 0, left: 0 })
    const handle = gestures(canvas, (gesture) => worker.postMessage({ gesture }))
    const offscreen = canvas.transferControlToOffscreen()
    worker.onmessage = ({ data }) => {
      if (closed) return
      if (data.error) {
        console.warn(data.error)
        fail()
      }
      if (data.renderer) {
        clearTimeout(timeout)
        canvas.dataset.renderer = data.renderer
        canvas.dataset.dpr = data.dpr
        canvas.dataset.triangles = data.triangles
        ready()
      }
    }
    worker.onerror = (e) => {
      if (!closed) {
        console.warn(e.message)
        fail()
      }
    }
    worker.postMessage({ canvas: offscreen, small, control, size: size(), ratio: ratio() }, [offscreen])
    let priorRatio = ratio()
    const resize = () => {
      priorRatio = ratio()
      canvas.dataset.dpr = priorRatio
      worker.postMessage({ size: size(), ratio: priorRatio })
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    const display = () => {
      if (priorRatio !== ratio()) resize()
    }
    addEventListener('resize', display)
    function send() {
      const key = [
        control.chapter,
        control.cue,
        control.viewportHeight,
        control.slotWidth,
        control.hidden,
        control.mobile,
        control.progress,
        control.paused,
        control.reduced,
        control.mx,
        control.my,
        ...control.steps,
      ].join(',')
      if (key !== last) {
        worker.postMessage({ control })
        last = key
      }
    }
    const unsubscribe = subscribe(send)
    send()
    return () => {
      closed = true
      clearTimeout(timeout)
      unsubscribe()
      removeEventListener('resize', display)
      observer.disconnect()
      handle.stop()
      worker.terminate()
      canvas.remove()
    }
  }, [control, small])
  return <div style={{ width: '100%', height: '100%' }} ref={holder} />
}
