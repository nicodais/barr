// Fit one tangent plane under each visible dust parcel. This gives the
// sprite a soft intersection against the dune without resolving, copying
// or sampling the framebuffer depth on a phone.
import { BufferAttribute, DynamicDrawUsage } from 'three/webgpu'
import { groundAt } from './spindrift.js'
export function tangent(bed, pos, i, packed, j) {
  const x = pos[3 * i],
    z = pos[3 * i + 2]
  const h = groundAt(bed, x, z)
  const table = bed.patchN
  if (!table || h < -900) {
    packed.setXYZW(j, 0, 1, 0, 10)
    return
  }
  const a = Math.round((x - bed.cx) * 0.5) + 12
  const b = Math.round((z - bed.cz) * 0.5) + 12
  const k = 3 * (25 * a + b)
  const ny = table[k + 1]
  packed.setXYZW(j, table[k], ny, table[k + 2], (pos[3 * i + 1] - h) * ny)
}
export function compatibilityDust(game) {
  const d = game.dust,
    bed = game.terrain.surface
  const floor = new BufferAttribute(
    new Float32Array(4 * d.alphas.length),
    4,
  ).setUsage(DynamicDrawUsage)
  const penumbra = new BufferAttribute(
    new Float32Array(2 * d.alphas.length),
    2,
  ).setUsage(DynamicDrawUsage)
  d.geometry.setAttribute('aExposure', penumbra)
  d.geometry.setAttribute('aBed', floor)
  return () => {
    if (!d.points.visible) return
    let last = 0
    for (let i = 0; i < d.activeLimit; i++) {
      if (d.alphas[i] < 0.002 || d.lifetimes[i] <= 0) continue
      const p = d.positions
      penumbra.setXY(
        i,
        game.wakeLight.at(
          p[i * 3],
          p[i * 3 + 1],
          p[i * 3 + 2],
          d.sizes[i] * 0.5,
        ),
        game.wakeLight.tail(
          p[i * 3],
          p[i * 3 + 1],
          p[i * 3 + 2],
          d.sizes[i] * 0.5,
        ),
      )
      tangent(bed, d.positions, i, floor, i)
      last = i + 1
    }
    d.geometry.setDrawRange(0, last)
    if (last) {
      penumbra.clearUpdateRanges()
      penumbra.addUpdateRange(0, last * 2)
      penumbra.needsUpdate = true
      floor.clearUpdateRanges()
      floor.addUpdateRange(0, last * 4)
      floor.needsUpdate = true
    }
  }
}
