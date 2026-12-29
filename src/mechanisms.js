import * as T from 'three'
import { tuning as motion } from './motion'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const v = (...xyz) => new T.Vector3(...xyz)
export function textureCanvas(width, height) {
  if (typeof document === 'undefined') return new OffscreenCanvas(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}
export function createPaths() {
  const body = new T.Group()
  const matte = (color, metalness = 0.06) => new T.MeshStandardMaterial({ color, metalness, roughness: 0.39 })
  const graphite = matte(0x222327),
    orange = matte(0xfa4716),
    brass = matte(0xc39458, 0.6),
    paper = matte(0xf9f1db),
    idle = matte(0x787d7f),
    steel = matte(0xb7b8b1, 0.84)
  function add(root, geo, mat, x = 0, y = 0, z = 0) {
    const o = new T.Mesh(geo, mat)
    o.position.set(x, y, z)
    root.add(o)
    return o
  }
  const panel = (root, mat, x, y, z, w, h, d) =>
    add(root, new RoundedBoxGeometry(w, h, d, 1, Math.min(0.89, d / 3)), mat, x, y, z)
  function group(x, y, z) {
    const o = new T.Group()
    o.position.set(x, y, z)
    body.add(o)
    return o
  }
  function mark(root, text, x, y, z, w, h, dark = false) {
    const canvas = textureCanvas(2048, Math.round((2048 * h) / w))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = dark ? '#fff6e1' : '#181815'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold ' + canvas.height * 0.91 + 'px Arial'
    ctx.fillText(text, 1024, canvas.height * 0.55, 1992)
    const map = new T.CanvasTexture(canvas)
    map.anisotropy = 8
    map.generateMipmaps = true
    map.minFilter = T.LinearMipmapLinearFilter
    map.colorSpace = T.SRGBColorSpace
    return add(
      root,
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
      x,
      y,
      z,
    )
  }
  function path(root, ps, material, width = 0.85) {
    const curve = new T.CatmullRomCurve3(ps.map((p) => v(...p)))
    const track = add(root, new T.TubeGeometry(curve, 44, width, 5, false), material)
    const cursor = panel(root, paper, 0, 0, 0, 5, 2.7, 2.9)
    const axis = v(1, 0, 0)
    return {
      track,
      move(t, show = true) {
        cursor.visible = show
        if (!show) return
        cursor.position.copy(curve.getPointAt(t))
        cursor.quaternion.setFromUnitVectors(axis, curve.getTangentAt(t))
      },
    }
  }
  // Browser signaling has its own route. File data bypasses the signaling node.
  const quick = group(0, 0, 0)
  const signal = path(
    quick,
    [
      [13, 32, 2],
      [32, 32, 2],
      [57, 32, 2],
      [60, 12, 1],
      [60, -15, 0],
    ],
    brass,
    1.1,
  )
  const relay = panel(quick, graphite, 58, 32, 2, 38, 17, 9)
  mark(quick, 'SIGNAL', 58, 32, 6.61, 32, 7, true)
  const transferLine = path(
    quick,
    [
      [-35, 13, 0],
      [-35, -9, 1],
      [-53, -15, 3],
      [-71, -20, 3],
      [-71, -47, 1],
      [-53, -54, 1],
      [-14, -54, -2],
    ],
    orange,
    1.86,
  )
  const accept = panel(quick, orange, 58, 22, 2, 15, 3, 6)
  const local = group(-32, -29, 0)
  // The take-up hub clears the right edge of the shell (50.2 mm).
  const pocketX = 82
  panel(local, graphite, pocketX, 0, -1, 49, 46, 6)
  add(local, new T.RingGeometry(20.65, 21.6, 64), brass, pocketX, 0, 2.15)
  const localTape = path(
    local,
    [
      [-10, 0, 2],
      [4, -10, 5],
      [30, -10, 6],
      [52, -6, 8],
      [63, -4, 8],
    ],
    orange,
    1.09,
  )
  panel(local, orange, pocketX, -31, 3, 43, 10, 2)
  mark(local, 'LOCAL', pocketX, -31, 4.15, 37, 8)
  const sync = path(
    local,
    [
      [82, 23, 0],
      [82, 33, 0],
      [82, 43, 0],
      [82, 50, 0],
    ],
    steel,
    1.34,
  )
  const platters = [0, 1, 2].map((i) =>
    add(local, new T.CylinderGeometry(8.6, 8.6, 4.6, 24), i === 2 ? brass : steel, 82, 51 + i * 5.6, 0),
  )
  let syncLift = 0
  const disconnect = group(50, 7, 4)
  for (let a of [-0.77, 0.77]) panel(disconnect, graphite, 0, 0, 0, 14, 2.2, 2.2).rotation.z = a
  const campus = group(0, -40, 1)
  panel(campus, graphite, 0, -2, -3, 115, 29, 5)
  const lanes = [-42, -14, 14].map((x) =>
    path(
      campus,
      [
        [x, 23, -2],
        [x, 5, 2],
        [x, -5, 3],
        [x + 2, -11, 3],
        [30, -11, 3],
        [42, -10, 3],
        [42, -3, 3],
        [42, 6, 2],
        [42, 23, -4],
      ],
      orange,
      1.05,
    ),
  )
  const gates = []
  for (let [i, title] of ['STUDENT', 'FACULTY', 'ADMIN', 'API'].entries()) {
    const x = i * 28 - 42
    const frame = panel(campus, paper, x, 6, 3.3, 26.5, 8.3, 5.8)
    mark(campus, title, x, 6, 6.32, 24, 5.45)
    for (let side of [-1, 1]) panel(campus, steel, x + side * 8, -5, 3, 2.2, 9, 8)
    const bar = panel(campus, brass, x, -4, 6, 15, 5, 3)
    gates.push({ frame, bar })
  }
  let last = -1,
    check = 0
  return {
    body,
    update({
      q,
      l,
      c,
      steps,
      signaling,
      elapsed,
      time,
      d,
      open,
      transfer,
      sending,
      paused,
      travel,
      split,
      reach,
    }) {
      for (const [o, k] of [
        [quick, q],
        [local, l],
        [disconnect, l],
        [campus, c],
      ]) {
        o.visible = k > 0.08
        o.scale.setScalar(k)
      }
      // Both ends stay attached while the sending and receiving decks separate.
      quick.scale.y = q + split / 39
      quick.position.y = split * (1 - q)
      quick.position.x = (1 - q) * 58
      local.position.set(-32 * l + 82 * (1 - l), -29 * l, 0)
      disconnect.position.set(50 + 32 * (1 - l), 7 * l, 4)
      campus.position.y = -40 - motion.gateDrop * travel * c
      const extent = motion.cableStart + (1 - motion.cableStart) * reach
      const cable = sending || transfer > 0 ? 1 : extent
      const segments = transferLine.track.geometry.parameters.tubularSegments
      transferLine.track.geometry.setDrawRange(
        0,
        (Math.ceil(segments * cable) * transferLine.track.geometry.index.count) / segments,
      )
      signal.move(signaling, steps[0] === 0 || (steps[0] === 1 && transfer === 0))
      signal.track.material = transfer === 0 ? orange : idle
      accept.material = steps[0] === 2 ? paper : orange
      transferLine.track.visible = transfer > 0 || q > 0.65
      // Confirmation travels back to the sender on the same channel.
      const confirm = steps[0] === 2
      const receipt = paused ? 1 : T.MathUtils.smoothstep(elapsed, 0, motion.receiptSeconds)
      transferLine.move(
        confirm ? 1 - receipt : sending ? (transfer * 4) % 1 : extent,
        (confirm && receipt < 1) || sending || (transfer === 0 && q > 0.65),
      )
      localTape.track.scale.x = 1 / Math.max(0.01, l)
      localTape.track.position.x = 63 * (1 - localTape.track.scale.x)
      localTape.move(paused ? reach : (time * motion.cacheSpeed + reach) % 1, open > 0.95 && steps[1] !== 1)
      const offline = steps[1] === 1
      const syncing = steps[1] === 2
      const target = syncing ? motion.syncLift : 0
      syncLift = paused ? target : T.MathUtils.damp(syncLift, target, motion.syncRate, d)
      for (const [i, disk] of platters.entries()) {
        disk.position.y = 51 + i * (5.6 + syncLift)
        disk.material = offline
          ? idle
          : syncing && Math.floor(((time * motion.syncSpeed) % 1) * 3) === i
            ? orange
            : i === 2
              ? brass
              : steel
      }
      sync.track.material = offline ? idle : orange
      sync.move((time * motion.syncSpeed) % 1, !offline && steps[1] === 2)
      disconnect.visible = l > 0.08 && offline
      if (last !== steps[2] || c < 0.3) {
        last = steps[2]
        check = 0
      }
      check = paused ? 1.8 : (check + d) % motion.gateSeconds
      for (const [i, g] of gates.entries()) {
        const active = i === 3 ? check >= 1.65 : i === last
        g.frame.material = active ? orange : paper
        g.bar.scale.x = paused
          ? active
            ? 0.1
            : 1
          : T.MathUtils.damp(g.bar.scale.x, active ? 0.1 : 1, motion.gateRate, d)
        g.bar.position.x = i * 28 - 42 - 7.5 * (1 - g.bar.scale.x)
        g.bar.material = active ? brass : steel
      }
      // Stop at the permission check before writing.
      for (const [i, lane] of lanes.entries()) {
        lane.track.visible = i === last
        const stop = [0.803, 0.74, 0.65][i]
        const progress =
          check < 1.58
            ? (stop * check) / 1.58
            : check < 1.97
              ? stop
              : Math.min(1, stop + (1 - stop) * (check - 1.97))
        lane.move(progress, i === last && check < 3.06)
      }
    },
  }
}
