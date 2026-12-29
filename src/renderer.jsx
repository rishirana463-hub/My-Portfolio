import React, { useRef, useEffect } from 'react'
import { createRoot, extend, useFrame, useThree } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei/core/PerspectiveCamera.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import * as T from 'three'
import { createPaths, textureCanvas } from './mechanisms'
import { tuning as M, spring } from './motion'

const { lerp, damp, clamp, smoothstep } = T.MathUtils
const PI = Math.PI
const get = (o, n) => o.getObjectByName(n)

// Linear, high dynamic range lat-long studio panorama with a cyclorama,
// two strip boxes and a broad overhead softbox. Three prefilters the radiance by roughness.
function studio() {
  const w = 256,
    h = 128,
    out = new Uint16Array(w * h * 4)
  for (let j = 0; j < h; j++) {
    let y = Math.sin(PI * ((j + 0.5) / h - 0.5)),
      k = Math.sqrt(1 - y * y)
    for (let i = 0; i < w; i++) {
      const a = (i / w - 0.5) * PI * 2,
        x = Math.cos(a) * k,
        z = Math.sin(a) * k
      const fill = 0.075 + 0.25 * Math.max(y, 0) + 0.18 * Math.max(-y, 0)
      const soft = y > 0.77 && Math.abs(z) < 0.48 ? 1.9 : 0
      const key = z > 0.28 && Math.abs(x + 0.58) < 0.32 && Math.abs(y - 0.48) < 0.24 ? 2.6 : 0
      const strip = x > 0.58 && Math.abs(z - 0.5) < 0.1 && Math.abs(y) < 0.62 ? 5 : 0
      const rim = z < -0.5 && Math.abs(y - 0.18) < 0.095 ? 4.6 : 0
      const value = fill + soft + key + strip + rim
      const offset = (j * w + i) * 4
      ;[value + key * 0.05, value, value + strip * 0.13 + rim * 0.08, 1].forEach(
        (v, m) => (out[offset + m] = T.DataUtils.toHalfFloat(v)),
      )
    }
  }
  const texture = new T.DataTexture(out, w, h, T.RGBAFormat, T.HalfFloatType)
  texture.mapping = T.EquirectangularReflectionMapping
  texture.colorSpace = T.LinearSRGBColorSpace
  texture.needsUpdate = true
  return texture
}
function spoolMap() {
  const c = textureCanvas(512, 512)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#311c16'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 128; i < 256; i += 1.1) {
    ctx.beginPath()
    ctx.arc(256, 256, i, 0, Math.PI * 2)
    ctx.strokeStyle = i % 3 < 1 ? '#150e0a' : '#72432b'
    ctx.lineWidth = 0.62
    ctx.stroke()
  }
  // Uneven oxide sheen follows the rotation of each wound reel.
  const sheen = ctx.createConicGradient(0, 256, 256)
  for (let i = 0; i < 2; i++) {
    const base = i * 0.5
    sheen.addColorStop(base, 'rgba(0,0,0,0.28)')
    sheen.addColorStop(base + 0.14, 'rgba(255,202,150,0.05)')
    sheen.addColorStop(base + 0.2, 'rgba(255,217,177,0.31)')
    sheen.addColorStop(base + 0.29, 'rgba(255,196,159,0.06)')
  }
  sheen.addColorStop(1, 'rgba(0,0,0,0.28)')
  ctx.fillStyle = sheen
  ctx.fillRect(0, 0, 512, 512)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  return t
}
function deck(body) {
  const shell = get(body, 'Shell'),
    rear = get(body, 'Rear'),
    hardware = get(body, 'Hardware')
  const hubs = ['Left', 'Right'].map((n) => get(body, n))
  const packs = ['Supply', 'Takeup'].map((n) => get(body, n))
  const gauge = get(body, 'TapeGauge')
  const cue = get(body, 'TrackCue')
  const rollers = ['LeftGuide', 'RightGuide'].map((name) => get(body, name))
  // Spin the instanced heads around their individual axes, preserving their
  // original positions and slot angles. Wells and washers stay in the lid.
  const fasteners = hardware.children.map((mesh) => {
    const rest = Array.from({ length: mesh.count }, (_, i) => {
      const m = new T.Matrix4()
      mesh.getMatrixAt(i, m)
      return m
    })
    return { mesh, rest }
  })
  let lastTurn = 0
  const delta = new T.Matrix4(),
    result = new T.Matrix4()
  const normal = new T.Vector3()
  function unseat(amount) {
    hardware.rotation.copy(shell.rotation)
    normal.set(0, 0, M.screwLift * amount).applyQuaternion(shell.quaternion)
    hardware.position.copy(shell.position).add(normal)
    if (lastTurn === amount) return
    lastTurn = amount
    delta.makeRotationZ(M.screwTurns * PI * 2 * amount)
    for (const { mesh, rest } of fasteners) {
      for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, result.multiplyMatrices(rest[i], delta))
      mesh.instanceMatrix.needsUpdate = true
    }
  }
  const films = packs.map((pack) => {
    const disk = pack.children[0]
    disk.geometry = disk.geometry.clone()
    const attr = disk.geometry.attributes.position
    const edge = []
    for (let i = 0; i < attr.count; i++) {
      const x = attr.getX(i),
        y = attr.getY(i)
      if (Math.hypot(x, y) > 0.25) edge.push([i, x / 20, y / 20])
    }
    return (r) => {
      for (const [i, x, y] of edge) attr.setXY(i, r * x, r * y)
      attr.needsUpdate = true
    }
  })
  const leads = hubs.map(() => {
    const o = new T.Mesh(
      new T.BoxGeometry(1, 0.17, 3.81),
      new T.MeshStandardMaterial({ color: 0x47271b, roughness: 0.34 }),
    )
    body.add(o)
    return o
  })
  // Continue the lower wrap to the exact point where the straight tape leaves each guide.
  const wraps = leads.map((lead) => {
    const strip = new T.PlaneGeometry(1, 3.81, 8, 1)
    const material = lead.material.clone()
    material.side = T.DoubleSide
    const part = new T.Mesh(strip, material)
    part.frustumCulled = false
    body.add(part)
    return part
  })
  let lastFraction, lastOffset
  function wind(t, angle, offset) {
    gauge.position.x = (t - 0.5) * M.gaugeSpan
    for (const guide of rollers) guide.rotation.z -= (angle * 16) / 4.51
    const changed = t !== lastFraction || offset !== lastOffset
    lastFraction = t
    lastOffset = offset
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1,
        r = Math.sqrt(11.2 ** 2 + (i ? t : 1 - t) * 288)
      const hub = hubs[i],
        pack = packs[i]
      hub.rotation.z -= ((angle * 16) / r) * (i ? 1 : 1.07)
      pack.rotation.z = hub.rotation.z
      if (!changed) continue
      const detached = i && offset > M.reelSwitch
      const scale = i
        ? detached
          ? (offset - M.reelSwitch) / (1 - M.reelSwitch)
          : 1 - offset / M.reelSwitch
        : 1
      hub.position.set(detached ? 82 : s * 21.25, 0, detached ? 8 : 0)
      hub.scale.setScalar(scale)
      pack.scale.setScalar(scale)
      pack.position.copy(hub.position)
      films[i](r)
      // Outer tangent between a changing tape pack and its guide.
      const gap = 21.6,
        dy = 23.28,
        theta = Math.acos((r - 4.51) / Math.hypot(gap, dy)) - Math.atan2(dy, gap)
      const ax = 21.25 + Math.cos(theta) * r,
        ay = Math.sin(theta) * r
      const bx = 42.85 + Math.cos(theta) * 4.51,
        by = -dy + Math.sin(theta) * 4.51
      const edge = leads[i]
      edge.position.set((s * (ax + bx)) / 2, (ay + by) / 2, 0)
      edge.rotation.z = Math.atan2(by - ay, s * (bx - ax))
      edge.scale.x = Math.hypot(bx - ax, by - ay)
      edge.visible = !i || offset < 0.025
      const strip = wraps[i].geometry.attributes.position
      for (let j = 0; j <= 8; j++) {
        const a = lerp(1.47, Math.PI / 2 + theta, j / 8)
        const x = s * (42.85 + 4.51 * Math.sin(a)),
          y = -23.28 - 4.51 * Math.cos(a)
        strip.setXYZ(j, x, y, 1.905)
        strip.setXYZ(j + 9, x, y, -1.905)
      }
      strip.needsUpdate = true
      wraps[i].geometry.computeVertexNormals()
      wraps[i].visible = edge.visible
    }
  }
  return { body, shell, rear, unseat, cue, wind }
}
async function resources(small) {
  const compressed = typeof DecompressionStream !== 'undefined'
  const response = await fetch((small ? '/compact' : '/studio') + (compressed ? '.bin' : '.glb'))
  if (!response.ok) throw Error('Cassette request failed: ' + response.status)
  const buffer = compressed
    ? await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : await response.arrayBuffer()
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.parseAsync(buffer, '/')
  const model = get(scene, 'Cassette')
  model.removeFromParent()
  model.scale.setScalar(1)
  const materials = new Map()
  model.traverse((o) => {
    if (o.isMesh) {
      materials.set(o.material.name, o.material)
      o.frustumCulled = false
    }
  })
  const tape = materials.get('tape')
  tape.color.set(0xffffff)
  tape.map = spoolMap()
  const pane = materials.get('clear')
  pane.depthWrite = false
  pane.roughness = 0.085
  const print = materials.get('paper')
  print.map.anisotropy = 8
  print.map.generateMipmaps = true
  print.map.minFilter = T.LinearMipmapLinearFilter
  print.toneMapped = false
  print.metalness = 0
  print.roughness = 0.88
  const body = new T.Group(),
    second = deck(model.clone()),
    primary = deck(model)
  // Change only the printed header, keeping the die cut and the registration stripes.
  function overprint(title, side) {
    const surface = textureCanvas(2048, 910),
      ctx = surface.getContext('2d')
    ctx.scale(2, 2)
    ctx.drawImage(print.map.image, 0, 0, 1024, 455)
    ctx.fillStyle = '#f7f2df'
    ctx.fillRect(0, 0, 1024, 168)
    ctx.fillStyle = '#171814'
    ctx.font = 'bold 116px Arial'
    ctx.fillText(title, 38, 129, 947)
    if (side === 'B') {
      ctx.fillStyle = '#ff4c13'
      ctx.fillRect(0, 196, 88, 159)
      ctx.fillStyle = '#171814'
      ctx.font = 'bold 95px Arial'
      ctx.fillText('B', 11, 310)
    }
    const m = print.clone()
    m.map = new T.CanvasTexture(surface)
    m.map.generateMipmaps = true
    m.map.minFilter = T.LinearMipmapLinearFilter
    m.map.flipY = false
    m.map.colorSpace = T.SRGBColorSpace
    m.map.anisotropy = print.map.anisotropy
    return m
  }
  second.cue.visible = false
  const label = get(model, 'Label')
  const prints = [
    print,
    overprint('Sender', 'A'),
    overprint('Lesson cache', 'A'),
    overprint('Ticket access', 'A'),
  ]
  get(second.body, 'Label').material = overprint('Receiver', 'B')
  const paths = createPaths()
  body.add(model, second.body, paths.body)
  const env = studio()
  let closed = false
  const load = new T.ImageBitmapLoader()
  function detail(invalidate) {
    for (const [url, names] of [
      ['/wear.webp', ['shell', 'clear', 'rim']],
      ['/brushed.webp', ['steel', 'screw']],
    ]) {
      load.load(url, (bitmap) => {
        const map = new T.Texture(bitmap)
        map.needsUpdate = true
        if (closed) {
          map.dispose()
          return
        }
        map.flipY = false
        for (const name of names) {
          const mat = materials.get(name)
          mat.roughnessMap = map
          mat.roughness *= 1.23
          mat.needsUpdate = true
        }
        invalidate()
      })
    }
  }
  function dispose() {
    closed = true
    const unique = new Set([env, ...prints, ...prints.map((m) => m.map)])
    body.traverse((o) => {
      if (o.isMesh) {
        unique.add(o.geometry)
        unique.add(o.material)
        if (o.isInstancedMesh) unique.add(o)
        if (o.material.map) unique.add(o.material.map)
        if (o.material.roughnessMap) unique.add(o.material.roughnessMap)
      }
    })
    unique.forEach((o) => o.dispose())
  }
  return { body, primary, second, paths, env, detail, dispose, label, prints }
}

// Project the eight corners of each mesh's local bounds. This also handles
// intermediate rotations, the detached fasteners and the second cassette.
const transform = new T.Matrix4()
const corner = new T.Vector3()
function frameCamera(camera, body, aspect, field, slotAspect = aspect) {
  camera.updateMatrixWorld()
  body.updateMatrixWorld()
  let slope = 0
  body.traverseVisible((mesh) => {
    if (!mesh.isMesh) return
    const source = mesh.isInstancedMesh ? mesh : mesh.geometry
    if (!source.boundingBox) source.computeBoundingBox()
    const { min, max } = source.boundingBox
    transform.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
    for (let k = 0; k < 8; k++) {
      corner.set(k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z).applyMatrix4(transform)
      slope = Math.max(slope, Math.abs(corner.x) / (-corner.z * slotAspect), Math.abs(corner.y) / -corner.z)
    }
  })
  camera.aspect = aspect
  camera.fov = (360 / PI) * Math.atan(Math.max(slope / 0.945, field / (2 * slotAspect * camera.position.z)))
  camera.updateProjectionMatrix()
}
function Rig({ control, asset, ready, hand }) {
  const cam = useRef()
  const anim = useRef({ angle: 0, time: 0, transfer: 0, local: 0, hover: 0, explode: 0, track: 0 })
  const { body, primary: A, second: B, env, paths } = asset
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    const job = setTimeout(() => asset.detail(invalidate), 900)
    return () => clearTimeout(job)
  }, [asset, invalidate])
  useFrame(({ size, gl }, delta) => {
    if (!cam.current) {
      invalidate()
      return
    }
    if (control.hidden) return
    const { chapter, paused, reduced, progress, steps, mx, my, mobile } = control
    const s = anim.current
    const dt = Math.min(M.maxFrame, delta)
    const d = paused ? 0 : dt
    s.time += d
    const time = s.time
    const range = reduced ? M.reducedRange : 1
    const targetPath = chapter ? chapter + progress : 0
    const openedAt = (M.explosionStart + M.explosionDistance) / M.scrollGain
    const opening =
      chapter === 0
        ? smoothstep(progress, M.explosionStart / M.scrollGain, openedAt) *
          (mobile ? 1 : 1 - M.reclose * smoothstep(progress, openedAt, M.exitProgress)) *
          range
        : 0
    if (!s.started || !chapter || !s.chapter || (mobile && chapter !== s.chapter)) {
      s.path = targetPath
      s.pathVelocity = 0
    }
    if (s.chapter !== chapter || s.paused !== paused) {
      hand.pitch = hand.yaw = hand.vx = hand.vy = 0
      s.paused = paused
      s.chapter = chapter
      s.explode = opening
      s.explodeVelocity = 0
    }
    // Progress and pose springs use real frame time even when the idle clock stops.
    s.path = clamp(s.path, targetPath - M.catchUp, targetPath + M.catchUp)
    const path = spring(s, 'path', targetPath, dt, M.progressSpeed)
    const explode = spring(s, 'explode', opening, dt, M.explosionSpeed)
    const scene = mobile || chapter === 0 ? chapter : clamp(Math.round(path), 1, 4)
    const half = mobile ? 0.5 - (M.phoneSweepStart + M.phoneSweepEnd) / 2 : 0.5
    const u = clamp(path - scene + half, 0, 1)
    const phase = (u - 0.5) * range
    const distance = Math.abs(path - scene)
    const spread = mobile ? 1 : 1 - smoothstep(distance, M.closeStart, 0.5)
    const travel = phase * spread
    const aim = clamp(targetPath - chapter + half, 0, 1) - 0.5
    const q = scene === 1 ? spread : 0,
      l = scene === 2 ? spread : 0,
      c = scene === 3 ? spread : 0
    const [basePitch, baseYaw, baseRoll, baseField] = M.poses[scene]
    const sweep = (p) =>
      mobile
        ? Math.sin(
            PI *
              clamp((p - scene - M.phoneSweepStart) / (M.phoneSweepEnd - M.phoneSweepStart) - 0.5, -0.5, 0.5),
          )
        : Math.sin(PI * (p - 1))
    const wave = sweep(targetPath)
    const drift =
      sweep(path) *
      0.5 *
      range *
      M.drift *
      Math.min(M.driftLimit, (control.viewportHeight * M.aspect) / Math.max(1, control.slotWidth))
    const yaw = chapter
      ? (mobile ? M.phoneYaw : M.yawRange) * 0.5 * wave * range
      : baseYaw + (mobile ? M.phoneTurn : M.heroTurn) * clamp(progress, 0, M.exitProgress) * range
    const pitch = chapter ? M.poses[chapter][0] + M.tilt * aim * range : basePitch
    const bank = mobile ? (chapter === 4 ? M.phoneProfileBank : M.phoneBank) : M.bank
    const roll = chapter ? M.poses[chapter][2] + bank * aim * range : baseRoll * (mobile ? 1 - explode : 1)
    const field = mobile
      ? M.phoneField[scene]
      : lerp(M.poses[0][3], baseField, spread) + M.travelField * Math.abs(travel) * spread
    if (!hand.drag) {
      hand.yaw += hand.vx * d
      hand.pitch = clamp(hand.pitch + hand.vy * d, -M.pitchLimit, M.pitchLimit)
      hand.vx *= Math.exp(-M.dragDecay * d)
      hand.vy *= Math.exp(-M.dragDecay * d)
      if (!hand.hover) {
        hand.yaw = damp(hand.yaw, 0, M.returnRate, d)
        hand.pitch = damp(hand.pitch, 0, M.returnRate, d)
      }
    }
    s.hover = damp(s.hover, Number(hand.hover), M.hoverRate, d)
    const cap = (v) => clamp(v, -M.scrollLimit, M.scrollLimit)
    const pointer = paused ? 0 : (M.pointerLimit * (1 - explode)) / Math.max(1, Math.hypot(mx, my))
    const target = [
      cap(pitch - (mobile ? M.phoneOpenPitch : M.explosionPitch) * explode) + my * pointer + hand.pitch,
      cap(yaw) + mx * pointer + hand.yaw + (paused ? 0 : Math.sin(time * M.swayRate) * M.sway),
      cap(roll) + (paused ? 0 : Math.cos(time * M.rollRate) * M.roll),
    ]
    if (!s.started) [s.pitch, s.yaw, s.roll] = target
    const rotation = ['pitch', 'yaw', 'roll'].map((key, i) => spring(s, key, target[i], dt))
    body.rotation.set(...rotation)
    body.position.y =
      (paused ? 0 : Math.sin(time * M.floatRate) * M.float) +
      explode * (mobile ? 0 : 4) +
      (chapter && !mobile ? (drift * field) / M.aspect : 0)
    const camera = cam.current
    camera.position.set(0, 6 + 9 * q, mobile ? M.phoneCamera : 340)
    camera.lookAt(0, 0, 0)

    // Fold each mechanism into the primary shell in the inter-section gap.
    asset.label.material = asset.prints[scene === 4 || spread < M.printThreshold ? 0 : scene]
    const split = M.separation * travel * q
    const lift = M.shellLift * travel * l
    A.body.position.set(-35 * q - 32 * l, 39 * q + split - 29 * l + 14 * c, 0)
    // Release the fasteners, separate the cover, then lower the backing.
    // Scrubbing backwards seats the same parts in the opposite order.
    const cover = smoothstep(explode, M.coverStart, 1)
    const backing = smoothstep(explode, M.backStart, 1)
    A.shell.position.set(
      (mobile ? 0 : -9) * cover,
      (mobile ? M.phoneLift : 54) * cover + 65 * l + lift + 4 * c,
      (mobile ? M.phoneDepth : 30) * cover + 21 * l + 13 * c + M.shellDepth * travel * (l + c),
    )
    A.shell.rotation.x = -(mobile ? M.phonePitch : 0.46) * cover - 0.23 * l - 0.12 * c
    A.unseat(smoothstep(explode, 0, M.screwEnd))
    A.rear.position.set(
      (mobile ? 0 : 10) * backing,
      -(mobile ? M.phoneLift : 58) * backing,
      -(mobile ? M.phoneDepth : 26) * backing,
    )
    A.rear.rotation.set(-(mobile ? M.phonePitch : 0.31) * backing, PI, 0)
    // Follow project focus or scrub the label index with the opening on touch.
    const cued = control.cue >= 0 && !chapter
    const track = cued ? control.cue : smoothstep(explode, 0, 1) * 2
    s.track = paused || reduced ? track : damp(s.track, track, M.cueRate, dt)
    A.cue.visible = asset.label.material === asset.prints[0]
    A.cue.position.y = M.firstLine - M.lineStep * s.track
    B.body.visible = q > 0.005
    B.body.scale.setScalar(q)
    B.body.position.set(35 * q, -34 - 5 * q - split, -4)
    const trigger = steps[0]
    if (s.last !== trigger || !q) {
      s.last = trigger
      s.transfer = trigger === 2 ? 1 : paused && trigger === 1 ? 0.5 : 0
      s.timer = 0
    }
    if (q) s.timer += d
    const signaling = trigger === 0 ? (s.timer / M.signalSeconds) % 1 : 1
    if (trigger === 1 && q && !paused) s.transfer = clamp((s.timer - M.signalDelay) / M.transferSeconds, 0, 1)
    const sending = trigger === 1 && s.transfer > 0 && s.transfer < 1
    const speed = q
      ? sending
        ? M.transferReels
        : 0
      : M.idleReels + M.hover * s.hover + (cued ? M.cueSpeed : 0)
    s.angle += d * speed
    const fraction = lerp(0.5 + 0.43 * Math.sin(M.windRate * s.angle + 0.39), 0.03 + 0.94 * s.transfer, q)
    s.local = paused ? Number(steps[1] !== 0) : damp(s.local, Number(steps[1] !== 0), M.cacheRate, d)
    A.wind(lerp(fraction, 0.68 + 0.28 * s.local, l), d * speed, l)
    if (q) B.wind(1 - fraction, -d * speed, 0)
    paths.update({
      q,
      l,
      c,
      steps,
      signaling,
      elapsed: s.timer,
      time,
      d,
      open: l,
      transfer: s.transfer,
      sending,
      paused,
      travel,
      split,
      reach: lerp(0.5, smoothstep(path - scene, M.cableFrom, M.cableTo), range),
    })
    if (mobile) {
      // Frame the entire range of the mechanism once, even when only a
      // sliver of the chapter is on screen. Allow extra room for manual drag.
      const h = Math.max(1, control.slotHeight || size.height)
      const aspect = control.slotWidth / h
      const fixed = Math.max(field, M.phoneHeight[scene] * aspect)
      camera.zoom = clamp(h / size.height, 1 / size.height, 1)
      frameCamera(camera, body, size.width / size.height, fixed, aspect)
    } else {
      camera.zoom = clamp(control.slotWidth / size.width, 1 / size.width, 1)
      frameCamera(camera, body, size.width / size.height, field + 124 * explode)
    }
    // Only the Playwright worker probe supplies this hook.
    self.inspectFrame?.({ body, camera, gl, chapter, label: asset.label })
    if (!s.started) {
      s.started = true
      requestAnimationFrame(() => requestAnimationFrame(ready))
    }
    if (!paused || path !== targetPath || explode !== opening || rotation.some((v, i) => v !== target[i]))
      invalidate()
  })
  return (
    <>
      <PerspectiveCamera ref={cam} makeDefault position={[0, 0, 340]} near={5} far={1500} />
      <primitive object={env} attach="environment" />
      <hemisphereLight args={['#fffcf4', '#b7bbce', 0.43]} />
      <directionalLight position={[-4, 6, 5]} intensity={1.47} />
      <directionalLight position={[3, 1, -4]} intensity={0.86} />
      <primitive object={body} dispose={null} />
    </>
  )
}

extend({
  PerspectiveCamera: T.PerspectiveCamera,
  Group: T.Group,
  HemisphereLight: T.HemisphereLight,
  DirectionalLight: T.DirectionalLight,
})
// Each canvas gets its own camera, controls and gestures, including the
// adjacent chapter on mobile. Both render paths use this exact same rig.
export function createCassette(report) {
  const hand = { yaw: 0, pitch: 0, drag: false, hover: false, vx: 0, vy: 0 }
  const current = {}
  let viewport,
    store,
    root,
    asset,
    gl,
    ratio,
    closed = false
  const lost = () => {
    if (!closed) report({ error: 'WebGL context lost' })
  }
  function dispose() {
    closed = true
    gl?.domElement.removeEventListener('webglcontextlost', lost)
    root?.unmount()
    asset?.dispose()
    gl?.dispose()
  }
  async function receive(data) {
    if (closed) return
    if (data.control) Object.assign(current, data.control)
    if (data.gesture) {
      const { dx = 0, dy = 0, ...rest } = data.gesture
      Object.assign(hand, rest)
      hand.yaw += dx
      hand.pitch = clamp(hand.pitch + dy, -M.pitchLimit, M.pitchLimit)
    }
    if (data.size) {
      viewport = data.size
      ratio = data.ratio
      if (store && store.getState().viewport.dpr !== ratio) store.getState().setDpr(ratio)
      store?.getState().setSize(viewport.width, viewport.height, 0, 0)
    }
    if (!data.canvas) {
      if (!current.hidden) store?.getState().invalidate()
      return
    }
    try {
      const { canvas, small } = data
      asset = await resources(small)
      if (closed) {
        asset.dispose()
        return
      }
      gl = new T.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: small ? 'default' : 'high-performance',
      })
      gl.setClearColor(0x000000, 0)
      gl.toneMapping = T.ACESFilmicToneMapping
      gl.toneMappingExposure = 0.81
      gl.outputColorSpace = T.SRGBColorSpace
      canvas.addEventListener('webglcontextlost', lost)
      root = createRoot(canvas)
      await root.configure({ gl, dpr: ratio, size: viewport, frameloop: 'demand' })
      if (closed) return
      const context = gl.getContext(),
        info = context.getExtension('WEBGL_debug_renderer_info')
      const ready = () => {
        if (!closed)
          report({
            renderer: context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER),
            dpr: ratio,
            triangles: gl.info.render.triangles,
          })
      }
      store = root.render(<Rig asset={asset} control={current} hand={hand} ready={ready} />)
    } catch (error) {
      if (!closed) report({ error: error.stack || error.message })
    }
  }
  return { receive, dispose }
}
