// All workshop dimensions are millimetres. The exported root converts them to metres.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Document, NodeIO } from '@gltf-transform/core'
import {
  ALL_EXTENSIONS,
  KHRMeshQuantization,
  EXTMeshoptCompression,
  EXTMeshGPUInstancing,
  EXTTextureWebP,
} from '@gltf-transform/extensions'
import { weld } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import { readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
await MeshoptEncoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const TAU = Math.PI * 2
const palette = {
  shell: [0x1c1f23, 0.48, 0.14],
  rim: [0x0d0f13, 0.32, 0.23],
  bevel: [0x4d5055, 0.34, 0.28],
  liner: [0x181a1c, 0.43, 0.24],
  rubber: [0x111115, 0.82],
  clear: [0x57758a, 0.15, 0.25, 0.17],
  steel: [0xcbd1d4, 0.31, 0.9],
  screw: [0xdcd6cc, 0.23, 0.89],
  ivory: [0xddd3af, 0.4],
  teeth: [0xefe7d0, 0.32],
  tape: [0x492c20, 0.34, 0.24],
  oxide: [0x2c1913, 0.31, 0.3],
  bronze: [0xc5954d, 0.39, 0.79],
  felt: [0x9b8772, 0.94],
  red: [0xf34416, 0.4],
  paper: [0xffffff, 0.79],
  ink: [0xc2bfb5, 0.75],
}
function rect(w, h, r, x = 0, y = 0) {
  const s = new T.Shape(),
    a = x - w / 2,
    b = y - h / 2,
    c = x + w / 2,
    d = y + h / 2
  s.moveTo(a + r, b)
  s.lineTo(c - r, b)
  s.quadraticCurveTo(c, b, c, b + r)
  s.lineTo(c, d - r)
  s.quadraticCurveTo(c, d, c - r, d)
  s.lineTo(a + r, d)
  s.quadraticCurveTo(a, d, a, d - r)
  s.lineTo(a, b + r)
  s.quadraticCurveTo(a, b, a + r, b)
  return s
}
function circle(r, x = 0, y = 0) {
  const s = new T.Shape()
  s.absarc(x, y, r, 0, TAU)
  return s
}
function poly(...ps) {
  return new T.Shape(ps.map((p) => new T.Vector2(...p)))
}
function cut(s, ...holes) {
  s.holes.push(...holes)
  return s
}
const box = (x, y, z, w, h, d, a = 0) => new T.BoxGeometry(w, h, d).rotateZ(a).translate(x, y, z)
const both = [-1, 1],
  shafts = [-21.25, 21.25],
  fasteners = [
    [-46.6, 28.25],
    [46.6, 28.25],
    [-46.6, -28.25],
    [46.6, -28.25],
    [0, -22],
  ]
const capstans = [
  [-28, 2.55],
  [-14, 2.3],
  [14, 2.3],
  [28, 2.55],
]
for (const small of [false, true]) {
  const doc = new Document(),
    buf = doc.createBuffer(),
    scene = doc.createScene()
  const root = doc.createNode('Cassette').setScale([0.001, 0.001, 0.001])
  scene.addChild(root)
  doc.createExtension(KHRMeshQuantization).setRequired(true)
  const inst = doc.createExtension(EXTMeshGPUInstancing).setRequired(true)
  const paper = doc
    .createTexture('Tracklist')
    .setImage(await readFile('public/print.webp'))
    .setMimeType('image/webp')
  doc.createExtension(EXTTextureWebP).setRequired(true)
  const mat = {}
  for (let [name, [rgb, r, m = 0, a = 1]] of Object.entries(palette)) {
    const item = (mat[name] = doc
      .createMaterial(name)
      .setBaseColorFactor([...new T.Color(rgb).toArray(), a])
      .setRoughnessFactor(r)
      .setMetallicFactor(m))
    if (a < 1) item.setAlphaMode('BLEND')
    if (name === 'paper') item.setBaseColorTexture(paper).setDoubleSided(true)
  }
  const acc = (array, type = 'VEC3') => doc.createAccessor().setArray(array).setType(type).setBuffer(buf)
  function group(name, parent = root, x = 0, y = 0, z = 0) {
    const n = doc.createNode(name).setTranslation([x, y, z])
    parent.addChild(n)
    return n
  }
  const detail = small ? 3 : 6
  const plate = (s, z, d, b = 0, n = detail) =>
    new T.ExtrudeGeometry(s, {
      depth: d,
      bevelEnabled: b > 0,
      bevelSize: b,
      bevelThickness: b,
      bevelSegments: 1,
      curveSegments: n,
    }).translate(0, 0, z)
  const ring = (x, y, z, r, i, d, b = 0, n = small ? 10 : 18) =>
    plate(cut(circle(r, x, y), circle(i, x, y)), z, d, b, n)
  const cyl = (x, y, z, r, d, n = small ? 16 : 32) =>
    new T.CylinderGeometry(r, r, d, n).rotateX(Math.PI / 2).translate(x, y, z)
  // Merge by material. Ribs, pins and repeated hardware keep a single instanced draw.
  function shape(parent, name, material, parts, instances = null, uv = 'shell') {
    const g = mergeGeometries([parts].flat().map((p) => (p.index ? p.toNonIndexed() : p)))
    const { position: P, normal: N, uv: U } = g.attributes
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i),
        y = P.getY(i),
        z = P.getZ(i)
      if (uv === 'shell') U.setXY(i, x / 101 + 0.5, 0.5 - y / 64)
      if (uv === 'paper') U.setXY(i, x / 90 + 0.5, (26.75 - y) / 40)
      if (uv === 'pack') U.setXY(i, x / 40 + 0.5, 0.5 - y / 40)
      if (uv === 'metal') U.setXY(i, x / 5 + 0.5, 0.5 - y / 5)
      P.setXYZ(i, ...[x, y, z].map((v) => Math.round(v * 1000) / 1000))
    }
    const prim = doc
      .createPrimitive()
      .setMaterial(mat[material])
      .setAttribute(
        'POSITION',
        acc(Int16Array.from(P.array, (v) => Math.round((v * 32767) / 64))).setNormalized(true),
      )
      .setAttribute('NORMAL', acc(Int8Array.from(N.array, (v) => Math.round(v * 127))).setNormalized(true))
      .setAttribute(
        'TEXCOORD_0',
        acc(
          Uint16Array.from(U.array, (v) => Math.round(T.MathUtils.clamp(v, 0, 1) * 65535)),
          'VEC2',
        ).setNormalized(true),
      )
    const node = group(name, parent).setScale([64, 64, 64]).setMesh(doc.createMesh(name).addPrimitive(prim))
    if (instances) {
      const batch = inst
        .createInstancedMesh()
        .setAttribute(
          'TRANSLATION',
          acc(new Float32Array(instances.flatMap((p) => p.slice(0, 3).map((v) => v / 64)))),
        )
      if (instances[0].length > 3)
        batch.setAttribute(
          'ROTATION',
          acc(
            new Float32Array(instances.flatMap((p) => [0, 0, Math.sin(p[3] / 2), Math.cos(p[3] / 2)])),
            'VEC4',
          ),
        )
      node.setExtension('EXT_mesh_gpu_instancing', batch)
    }
    return node
  }
  const front = group('Shell'),
    rear = group('Rear'),
    rail = group('Rail'),
    hardware = group('Hardware')
  const holes = () => capstans.map(([x, r]) => circle(r, x, -26.65))
  // Outer surfaces stop short of the tape guides. Front and rear meet at a narrow dark seam.
  for (const face of [front, rear]) {
    const top = face === front
    const skin = cut(rect(99.7, 63.1, 3.45), ...holes(), ...fasteners.map(([x, y]) => circle(2.12, x, y)))
    if (top) skin.holes.push(rect(68.9, 19.45, 6.7))
    else skin.holes.push(...shafts.map((x) => circle(7.8, x)))
    const apron = cut(
      poly([-38.5, -31.65], [-34.2, -19.15], [34.2, -19.15], [38.5, -31.65]),
      ...holes(),
      circle(2.12, 0, -22),
    )
    shape(face, 'Housing', 'shell', [plate(skin, 3.52, 0.84, 0.35), plate(apron, 4.87, 0.83, 0.16)])
    if (!top) face.setRotation([0, 1, 0, 0])
    const walls = [],
      trims = []
    for (const side of both) {
      walls.push(box(side * 49.47, 0, 1.86, 1.04, 56.4, 3.38), box(side * 46.4, 31.08, 1.86, 1.3, 1.28, 3.38))
      // The open slots along the upper edge are write-protect cavities.
      walls.push(
        box(side * 33.1, 31.1, 1.86, 8.1, 1.26, 3.38),
        box(side * 41.44, 27.9, 1.86, 8.9, 1.04, 3.38),
      )
      for (const x of [37.52, 45.53]) walls.push(box(side * x, 29.54, 1.86, 1, 3.25, 3.38))
      for (const [x, w] of [
        [38, 17.25],
        [22, 5.1],
        [11.65, 5.75],
      ])
        walls.push(box(side * x, -31.02, 1.86, w, 1.58, 3.38))
      for (const s of [-1, 1]) trims.push(ring(side * 46.6, s * 28.25, 0.13, 2.82, 1.95, 3.48, 0, 8))
    }
    walls.push(box(0, 31.1, 1.86, 58.3, 1.26, 3.38))
    for (const [x, r] of capstans) trims.push(ring(x, -26.65, 5.84, r + 0.55, r, 0.12, 0.04, 9))
    shape(face, 'Edges', 'rim', walls)
    shape(face, 'Sockets', 'bevel', trims)
    // Return walls wrap the four corners. The thin central reveal remains open.
    const corners = []
    for (let sx of both)
      for (let sy of both)
        for (let j = 0; j < 7; j++) {
          let t = ((j + 0.5) * Math.PI) / 14
          corners.push(
            box(
              sx * (46.4 + 3.34 * Math.cos(t)),
              sy * (28.1 + 3.34 * Math.sin(t)),
              1.87,
              0.82,
              0.89,
              3.37,
              sx * sy * t,
            ),
          )
        }
    shape(face, 'Corner', 'shell', corners)
    const ribs = []
    for (let s of both) for (let j = 0; j < 42; j++) ribs.push([s * 47.48, -20.5 + j * 1.04, 4.78])
    shape(face, 'Ribs', 'bevel', box(0, 0, 0, 3.4, 0.42, 0.22), ribs)
    const dash = []
    for (const s of both) for (let i = 0; i < 6; i++) dash.push([s * (40.1 + i * 1.3), -21.83, 4.8])
    shape(face, 'Grips', 'rim', box(0, 0, 0, 0.52, 5, 0.24), dash)
  }
  // The clear insert is a separate piece behind a raised lip.
  shape(front, 'Lip', 'rim', plate(cut(rect(70.25, 20.89, 7.4), rect(68.6, 19.28, 6.65)), 4.78, 0.25, 0.065))
  shape(
    front,
    'Window',
    'clear',
    plate(cut(rect(69.45, 20.22, 6.88), ...shafts.map((x) => circle(8.31, x))), 3.24, 0.21, 0, 10),
  )
  shape(
    front,
    'Collars',
    'rim',
    shafts.map((x) => ring(x, 0, 3.38, 9.36, 7.98, 1.32, 0.1)),
  )
  const scale = []
  for (let i = -9; i <= 9; i++) scale.push(box(i * 1.04, -5.8, 3.55, 0.14, i % 3 === 0 ? 2.65 : 1.25, 0.065))
  scale.push(box(0, -7.5, 3.55, 20, 0.22, 0.065))
  shape(front, 'Scale', 'ink', scale)
  shape(front, 'TapeGauge', 'red', plate(poly([-1.25, -1.05], [1.25, -1.05], [0, -3.63]), 3.62, 0.12))
  shape(
    front,
    'TrackCue',
    'red',
    plate(poly([-1.04, 1.37], [1.1, 0], [-1.04, -1.37]), 5.28, 0.09),
  ).setTranslation([-4.85, 23.62, 0])
  shape(
    rear,
    'LightTrap',
    'rubber',
    plate(cut(rect(72, 24, 6), ...shafts.map((x) => circle(7.9, x))), 3.27, 0.23),
  )
  // The slip sheet sits inside the rear wall, clear of the two tape packs.
  // The concentric lands stop short of the rotating drive bosses at z = 3.07.
  const liner = cut(rect(92, 47.5, 5, 0, 4), ...shafts.map((x) => circle(8.1, x)))
  shape(rear, 'SlipSheet', 'liner', plate(liner, 3.04, 0.11, 0, 12))
  const lands = [],
    webs = []
  for (const side of both) {
    const x = side * 21.25
    lands.push(ring(x, 0, 2.8, 11.7, 10.9, 0.23), ring(x, 0, 2.81, 20.5, 20.03, 0.22))
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12
      webs.push(box(x + 15.85 * Math.cos(a), 15.85 * Math.sin(a), 2.95, 7.9, 0.31, 0.18, a))
    }
    lands.push(ring(side * 42.85, -23.28, 2.34, 3.1, 1.48, 0.8, 0, 10))
    for (let i = 0; i < 4; i++)
      webs.push(box(side * (39.8 - i * 2.15), 23.45, 2.86, 0.55, 5.4, 0.34, -side * 0.45))
    webs.push(box(side * 46, 2, 2.34, 0.7, 41, 1.62), box(side * 18, 26.95, 2.6, 35, 0.85, 0.86))
  }
  shape(rear, 'ThrustRings', 'bevel', lands)
  shape(rear, 'LinerRibs', 'rim', webs)
  // Raised fine rails along the label and a shallow, ribbed apron.
  const trim = [
    plate(cut(rect(92, 42, 3.15, 0, 6.75), rect(91.4, 41.4, 2.9, 0, 6.75)), 4.72, 0.12, 0.055),
    box(0, 29.57, 4.78, 83.2, 0.35, 0.15),
    box(0, -17.05, 4.78, 76, 0.38, 0.15),
  ]
  const channels = [box(0, 29.12, 4.76, 83.2, 0.46, 0.13), box(0, -16.56, 4.76, 76, 0.56, 0.13)]
  for (const side of both) {
    for (let i = 0; i < 6; i++) {
      const x = side * (34.2 + i * 1.16)
      trim.push(box(x, -16.54, 4.87, 0.46, 2.96, 0.19, -side * 0.47))
    }
    for (let i = 0; i < 8; i++) {
      const x = side * (4 + 2.55 * i)
      channels.push(box(x, -21.76, 5.9, 1.74, 2.28, 0.09, side * 0.28))
      trim.push(box(x + side * 0.28, -21.76, 5.96, 0.39, 2.28, 0.06, side * 0.28))
    }
    for (const x of [7, 21, 34]) {
      for (let i = 0; i < 4; i++)
        channels.push(box(x * side, -25.31 - i * 1.18, 5.91, x === 7 ? 6.5 : 5.1, 0.43, 0.095))
    }
    channels.push(box(side * 18, -30.44, 5.91, 34.6, 0.32, 0.09))
  }
  shape(front, 'ApronFlutes', 'rim', channels)
  shape(front, 'Trim', 'bevel', trim)
  const stock = cut(rect(90, 40, 2.2, 0, 6.75), rect(71, 21.5, 7.6))
  const label = new T.ShapeGeometry(stock, 12)
  const pos = label.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i)
    const lift = Math.max(0, Math.abs(x) - 42.7) * Math.max(0, Math.abs(y - 6.75) - 17)
    pos.setZ(i, 4.832 + 0.076 * lift)
  }
  label.computeVertexNormals()
  shape(front, 'Label', 'paper', label, null, 'paper')
  shape(
    front,
    'LabelBed',
    'rim',
    plate(cut(rect(91.22, 41.17, 2.86, 0, 6.75), rect(70.67, 21.11, 7.46)), 4.728, 0.054),
  )
  shape(rear, 'Stamp', 'bevel', plate(cut(rect(88, 40, 3, 0, 5), rect(86.85, 38.85, 2.65, 0, 5)), 4.72, 0.2))
  shape(
    rear,
    'BackRings',
    'rim',
    shafts.map((x) => ring(x, 0, 4.71, 9.8, 7.97, 0.32, 0.1)),
  )
  // Raised mould marks and aperture pointers are geometry, not painted details.
  const marks = []
  for (const [x, digit] of [
    [-31, '1'],
    [-28.8, '2'],
    [-26.6, '0'],
    [28.2, '6'],
    [30.4, '0'],
  ]) {
    const segs = { 1: 'bc', 2: 'abdeg', 0: 'abcdef', 6: 'acdefg' }[digit]
    for (const [i, [dx, dy, w, h]] of [
      [0, 1, 1.27, 0.23],
      [0.62, 0.5, 0.22, 1],
      [0.62, -0.5, 0.22, 1],
      [0, -1, 1.27, 0.23],
      [-0.62, -0.5, 0.22, 1],
      [-0.62, 0.5, 0.22, 1],
      [0, 0, 1.27, 0.23],
    ].entries()) {
      if (segs.includes('abcdefg'[i])) marks.push(box(x + dx, -21.7 + dy, 5.925, w, h, 0.14))
    }
  }
  shape(front, 'Mould', 'bevel', marks)
  const screwSites = fasteners.map(([x, y], i) => [x, i === 4 ? -22 : y, i === 4 ? 5.57 : 4.19, i * 0.53])
  shape(front, 'Wells', 'rubber', cyl(0, 0, -0.59, 2.09, 0.77), screwSites)
  shape(front, 'Washers', 'steel', ring(0, 0, -0.23, 1.89, 1.62, 0.24, 0.05, 10), screwSites, 'metal')
  const head = plate(
    cut(
      circle(1.54),
      poly(
        [-0.23, 1.12],
        [0.23, 1.12],
        [0.23, 0.23],
        [1.12, 0.23],
        [1.12, -0.23],
        [0.23, -0.23],
        [0.23, -1.12],
        [-0.23, -1.12],
        [-0.23, -0.23],
        [-1.12, -0.23],
        [-1.12, 0.23],
        [-0.23, 0.23],
      ),
    ),
    -0.165,
    0.24,
    0.08,
    11,
  )
  shape(hardware, 'Screws', 'screw', head, screwSites, 'metal')
  shape(hardware, 'Stems', 'steel', cyl(0, 0, -3.57, 0.83, 5.39, 12), screwSites, 'metal')
  // A thread ridge with a continuous pitch, shared by all five fasteners.
  const thread = []
  const turnsPerScrew = 6
  const slices = small ? 6 : 9
  for (let i = 0; i < turnsPerScrew * slices; i++) {
    const a = (TAU * i) / slices
    thread.push(
      new T.BoxGeometry(0.23, 6.34 / slices, 0.22)
        .rotateX(-0.135)
        .translate(0.85, 0, -1.35 - (0.76 * i) / slices)
        .rotateZ(a),
    )
  }
  shape(hardware, 'Threads', 'screw', thread, screwSites, 'metal')
  shape(
    rear,
    'Nut',
    'rim',
    cyl(0, 0, 3.85, 1.92, 1.31, 16),
    screwSites.map(([x, y]) => [x, y, 0]),
  )
  // Two freely rotating drive wheels and film wound on independent cores.
  for (const side of both) {
    const h = group(side < 0 ? 'Left' : 'Right', root, side * 21.25)
    shape(h, 'Hub', 'ivory', [
      ring(0, 0, -2.54, 10.58, 6.21, 5.08, 0.11),
      ring(0, 0, 2.63, 7.47, 6.28, 0.38, 0.06),
      ring(0, 0, -3.01, 7.47, 6.28, 0.38, 0.06),
    ])
    const positions = Array.from({ length: 6 }, (_, i) => {
      const a = (i * TAU) / 6
      return [Math.cos(a) * 5.4, Math.sin(a) * 5.4, 0, a]
    })
    shape(h, 'Teeth', 'teeth', plate(rect(1.85, 2.2, 0.27), -2.89, 5.78, 0.09, 2), positions)
    shape(h, 'Socket', 'rim', ring(0, 0, -2.64, 6.2, 4.31, 0.35, 0, 12))
    shape(
      h,
      'Indent',
      'rim',
      cyl(0, 0, 0, 0.64, 0.13, 10),
      positions.map(([x, y]) => [x * 1.66, y * 1.66, 2.666]),
    )
    // Thin drive rim and index paint remain visible through the shell collars.
    const drive = [ring(0, 0, 2.63, 10.34, 10.02, 0.14), ring(0, 0, 3.073, 7.72, 7.38, 0.09)]
    const flutes = []
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) * TAU) / 6
      drive.push(box(Math.cos(a) * 8.81, Math.sin(a) * 8.81, 2.73, 2.38, 0.58, 0.2, a))
      flutes.push(box(Math.cos(a) * 6.98, Math.sin(a) * 6.98, 3.11, 0.93, 0.3, 0.08, a))
    }
    shape(h, 'ReelFlange', 'teeth', drive)
    shape(h, 'Keyways', 'rim', flutes)
    shape(h, 'HubClamp', 'red', [
      box(8.96, 2.03, 2.75, 1.62, 1.65, 0.25, 0.2),
      box(6.86, 0, 3.18, 1.54, 1.62, 0.14),
      box(5.5, 0, 3.036, 1.27, 1.5, 0.1),
    ])
    const p = group(side < 0 ? 'Supply' : 'Takeup', root, side * 21.25)
    shape(p, 'Film', 'tape', ring(0, 0, -1.905, 20, 10.73, 3.81, 0, small ? 28 : 48), null, 'pack')
  }
  const rollers = both.map((s) => [s * 42.85, -23.28, 0])
  shape(rail, 'Rollers', 'ivory', ring(0, 0, -2.16, 4.36, 1.35, 4.32, 0.085, 10), rollers)
  shape(rail, 'Pins', 'steel', cyl(0, 0, 0, 1.29, 5.91), rollers, 'metal')
  shape(rail, 'Flanges', 'bevel', ring(0, 0, 2.25, 2.84, 1.77, 0.15, 0, 10), rollers)
  for (const s of both) {
    const guide = group(s < 0 ? 'LeftGuide' : 'RightGuide', rail, s * 42.85, -23.28)
    const slots = []
    for (let i = 0; i < 5; i++) {
      const a = (TAU * i) / 5
      slots.push(box(Math.cos(a) * 3.58, Math.sin(a) * 3.58, 2.32, 0.87, 0.48, 0.14, a))
    }
    shape(guide, 'GuideSlots', 'rim', slots)
  }
  shape(rail, 'PressurePad', 'felt', box(0, -28.06, 0, 6.15, 2.22, 4.65))
  shape(rail, 'Spring', 'bronze', [
    box(0, -26.82, 0, 12.8, 0.25, 4.44),
    ...both.map((s) => box(s * 9.5, -26.18, 0, 6.4, 0.25, 4.44, s * 0.195)),
  ])
  shape(rail, 'Shield', 'steel', [
    box(0, -24.95, 0, 21.8, 0.37, 5.16),
    ...both.map((s) => box(s * 10.86, -23.71, 0, 0.43, 2.54, 5.16)),
  ])
  shape(
    rail,
    'Guides',
    'rim',
    both.flatMap((s) => [
      box(s * 34.25, -27.14, 0, 1.54, 3.94, 5.54),
      box(s * 12.42, -24.99, 0, 0.86, 2.09, 5.34),
    ]),
  )
  shape(rail, 'Run', 'oxide', [
    box(0, -29.25, 0, 68.6, 0.14, 3.81),
    ...both.map((s) => box(38.99 * s, -28.38, 0, 9.55, 0.14, 3.81, s * 0.18)),
  ])
  // Round the lower two corners of the tape path.
  const turns = []
  for (const s of both)
    for (let i = 0; i < 8; i++) {
      let a = ((i + 0.5) * 1.47) / 8
      turns.push(
        box((42.85 + Math.sin(a) * 4.52) * s, -23.28 - 4.52 * Math.cos(a), 0, 0.87, 0.14, 3.81, s * a),
      )
    }
  shape(rail, 'Turns', 'oxide', turns)
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  await doc.transform(weld())
  const data = await io.writeBinary(doc),
    name = small ? 'compact' : 'studio'
  await writeFile('public/' + name + '.glb', data)
  await writeFile('public/' + name + '.bin', gzipSync(data, { level: 9 }))
  console.log(name, data.length, gzipSync(data, { level: 9 }).length)
}
