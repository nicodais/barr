import { Group } from 'three/webgpu'
import { kit } from './parts.js'

// The distant wall preserves the tapered profile, broken parapet, window
// reveals and door. Close up there are over 1,400 individually bevelled
// blocks. Below a pixel wide the bevels flicker, especially without MSAA.
export function towerProfile(group, x, y, z) {
  const K = kit(),
    wall = 'cloth'
  const cone = (h) => 4.38 - (h * 1.4) / 19
  for (let i = 0; i < 10; i++) {
    const lo = i ? 1.9 * i : -3.4,
      hi = 1.9 * (i + 1)
    K.tube(
      wall,
      [0x907456, 0x977856, 0x967a60, 0x927259][i % 4],
      [0, lo, 0],
      [0, hi, 0],
      cone(lo),
      cone(hi),
      32,
      true,
    )
  }
  K.tube(wall, 0x775b40, [0, 19, 0], [0, 19.1, 0], 3.02, 3.02, 32)
  K.tube(wall, 0xa9886c, [0, 19, 0], [0, 19.75, 0], 3.4, 3.38, 32, true)
  K.tube(wall, 0x896245, [0, 19.06, 0], [0, 19.13, 0], 3.5, 3.5, 32, true)
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7
    if (Math.cos(a - 2.2) > 0.35 && i % 3 !== 0) continue
    K.box(
      wall,
      0x967857,
      [Math.cos(a) * 3.25, 20.35, Math.sin(a) * 3.25],
      [1.05, 1.15 - (i % 3) * 0.3, 0.62],
      0,
      [0, -a, 0],
    )
  }
  K.box(wall, 0x442e21, [0, 6.4, 4.04], [1.6, 2.25, 0.2])
  for (let i = 0; i < 12; i++) {
    const h = i < 6 ? 11.5 : 15.4,
      a = (i * Math.PI) / 3 + (i < 6 ? 0 : 0.5)
    const r = cone(h)
    K.box(
      wall,
      0x382820,
      [r * Math.cos(a), h, r * Math.sin(a)],
      [0.19, 1.02, 0.25],
      0,
      [0, -a, 0],
    )
  }
  const proxy = new Group()
  proxy.position.set(x, y, z)
  K.finish(proxy, 'Distant watchtower')
  proxy.visible = false
  const detailed = group.children.slice()
  group.add(proxy)
  group.chooseDetail = (eye) => {
    const d = proxy.position.distanceToSquared(eye)
    // Two separate thresholds avoid switching back and forth on a crest.
    const far = proxy.visible ? d > 119 ** 2 : d > 146 ** 2
    if (far === proxy.visible) return
    proxy.visible = far
    for (const m of detailed) m.visible = !far
  }
}
