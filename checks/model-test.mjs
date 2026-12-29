import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { Box3, Vector3, Quaternion, Matrix4 } from 'three'
import { gunzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
await MeshoptDecoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
for (const name of ['studio', 'compact']) {
  const glb = await readFile('public/' + name + '.glb')
  const doc = await io.readBinary(glb),
    root = doc.getRoot()
  const nodes = root.listNodes()
  assert.deepEqual(gunzipSync(await readFile('public/' + name + '.bin')), glb)
  const bounds = new Box3()
  const required = [
    'Shell',
    'Rear',
    'Rail',
    'Left',
    'Right',
    'Supply',
    'Takeup',
    'Shield',
    'PressurePad',
    'Rollers',
    'Screws',
    'Window',
    'Label',
    'Ribs',
    'Teeth',
    'ThrustRings',
    'Threads',
    'Keyways',
    'GuideSlots',
    'TapeGauge',
    'TrackCue',
    'SlipSheet',
  ]
  for (const id of required)
    assert(
      nodes.some((n) => n.getName() === id),
      id,
    )
  const exts = root.listExtensionsRequired().map((e) => e.extensionName)
  assert(exts.includes('EXT_meshopt_compression'))
  assert(exts.includes('EXT_mesh_gpu_instancing'))
  let triangles = 0
  for (const node of nodes) {
    const count = node.getExtension('EXT_mesh_gpu_instancing')?.getAttribute('TRANSLATION').getCount() || 1
    const ext = node.getExtension('EXT_mesh_gpu_instancing')
    if (node.getName() === 'Teeth') assert.equal(count, 6)
    const world = new Matrix4().fromArray(node.getWorldMatrix())
    for (const p of node.getMesh()?.listPrimitives() || []) {
      const pos = p.getAttribute('POSITION')
      for (let instance = 0; instance < count; instance++) {
        const m = world.clone()
        if (ext) {
          const t = ext.getAttribute('TRANSLATION').getElement(instance, [])
          const r = ext.getAttribute('ROTATION')?.getElement(instance, []) || [0, 0, 0, 1]
          m.multiply(new Matrix4().compose(new Vector3(...t), new Quaternion(...r), new Vector3(1, 1, 1)))
        }
        for (let i = 0; i < pos.getCount(); i++)
          bounds.expandByPoint(new Vector3(...pos.getElement(i, [])).applyMatrix4(m))
      }
      triangles += (p.getIndices().getCount() / 3) * count
      assert(p.getAttribute('POSITION').getArray().every(Number.isFinite))
    }
  }
  console.log(name, triangles, 'triangles', glb.length, 'bytes')
  const mm = bounds.getSize(new Vector3()).multiplyScalar(1000).toArray()
  console.log('External dimensions (mm)', mm)
  assert(mm.every((n, i) => Math.abs(n - [100.4, 63.8, 12][i]) < 0.05))
  assert(triangles < 60000)
}
