import { createCassette } from './renderer.jsx'
if (!self.requestAnimationFrame) throw Error('Worker frame callbacks unavailable')
const rig = createCassette((data) => self.postMessage(data))
self.onmessage = ({ data }) => rig.receive(data)
