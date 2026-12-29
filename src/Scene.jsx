import React, { useRef, useEffect, useState } from 'react'
import { tuning as T } from './motion'
import { subscribe } from './controls'
function gestures(canvas, notify) {
  const state = { drag: false, yaw: 0, pitch: 0, vy: 0, vx: 0, hover: false }
  const host = canvas.closest('.stage,.neighbor')
  const events = new AbortController()
  let px, py, last, touchAxis
  const listen = (name, fn) => host.addEventListener('pointer' + name, fn, { signal: events.signal })
  listen('enter', (e) => {
    if (e.pointerType === 'touch') return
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
    touchAxis = null
    px = e.clientX
    py = e.clientY
    last = e.timeStamp
  })
  listen('move', (e) => {
    if (!state.drag || !e.isPrimary) return
    const dx = e.clientX - px,
      dy = e.pointerType === 'touch' ? 0 : e.clientY - py
    if (e.pointerType === 'touch') {
      if (!touchAxis) {
        const vertical = Math.abs(e.clientY - py)
        if (Math.max(Math.abs(dx), vertical) < 8) return
        touchAxis = Math.abs(dx) > vertical ? 'x' : 'y'
      }
      if (touchAxis === 'y') return
    }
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
  const [local, setLocal] = useState(
    () =>
      !window.Worker || !window.OffscreenCanvas || !HTMLCanvasElement.prototype.transferControlToOffscreen,
  )
  useEffect(() => {
    const canvas = document.createElement('canvas')
    holder.current.appendChild(canvas)
    let worker,
      rig,
      closed = false,
      last = '',
      timeout
    const ratio = () => Math.min(devicePixelRatio, small ? T.mobileDpr : T.dpr)
    const size = () => ({ width: canvas.clientWidth, height: canvas.clientHeight, top: 0, left: 0 })
    const post = (data) => {
      if (worker) worker.postMessage(data)
      else rig?.receive(data)
    }
    const retry = () => {
      if (closed) return
      clearTimeout(timeout)
      if (local) fail()
      else setLocal(true)
    }
    const report = (data) => {
      if (closed) return
      if (data.error) {
        retry()
        return
      }
      if (data.renderer) {
        clearTimeout(timeout)
        canvas.dataset.renderer = data.renderer
        canvas.dataset.dpr = data.dpr
        canvas.dataset.triangles = data.triangles
        ready()
      }
    }
    async function start() {
      try {
        const init = () => ({ small, control, size: size(), ratio: ratio() })
        if (local) {
          // Some phones have WebGL 2 on the page but no offscreen WebGL.
          const { createCassette } = await import('./renderer.jsx')
          if (closed) return
          rig = createCassette(report)
          rig.receive({ ...init(), canvas })
        } else {
          worker = new Worker(new URL('./renderer.worker.js', import.meta.url), { type: 'module' })
          worker.onmessage = ({ data }) => report(data)
          worker.onerror = (event) => {
            event.preventDefault()
            retry()
          }
          const offscreen = canvas.transferControlToOffscreen()
          worker.postMessage({ ...init(), canvas: offscreen }, [offscreen])
        }
      } catch {
        retry()
      }
    }
    const handle = gestures(canvas, (gesture) => post({ gesture }))
    let priorRatio = ratio()
    const resize = () => {
      priorRatio = ratio()
      canvas.dataset.dpr = priorRatio
      post({ size: size(), ratio: priorRatio })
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
        control.slotHeight,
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
        post({ control })
        last = key
      }
    }
    const unsubscribe = subscribe(send)
    // A preloaded mobile neighbor can stay hidden indefinitely. Its first
    // frame is intentionally deferred until the chapter enters the viewport.
    if (!control.hidden) timeout = setTimeout(retry, 18000)
    start()
    return () => {
      closed = true
      clearTimeout(timeout)
      unsubscribe()
      removeEventListener('resize', display)
      observer.disconnect()
      handle.stop()
      worker?.terminate()
      rig?.dispose()
      canvas.remove()
    }
  }, [control, small, local])
  return <div style={{ width: '100%', height: '100%' }} ref={holder} />
}
