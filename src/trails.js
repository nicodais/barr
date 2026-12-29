import { DynamicDrawUsage } from 'three/webgpu'
// The coarse tail beyond the fine tread field. One ring of vertices and a
// second ring of connecting edges per tyre. The previous engine copied,
// aged and uploaded all 1,400 samples on every frame, even at a standstill.
// Keep the source engine's distance sampling, discontinuities and UV phase.
export function lastingTrails(g) {
  const t = g.tracks,
    geo = t.geometry,
    mat = t.material
  const points = t.positions.length / 12,
    edges = points - 1
  if (edges * 12 !== t.indices.length) throw Error('Unexpected trail capacity')
  const a = geo.attributes,
    idx = geo.index
  for (const attr of [a.position, a.aTrack, a.aAlpha, idx])
    attr.setUsage(DynamicDrawUsage)
  const clock = (t.trailClock = { value: 0 })
  mat.uniforms.uTrailTime = clock
  mat.vertexShader =
    'uniform float uTrailTime;\n' +
    mat.vertexShader.replace(
      'vAlpha = aAlpha;',
      `float age=clamp((uTrailTime-aAlpha)/210.,0.,1.);
    vAlpha=.4*(1.-age*age*age);`,
    )
  // Fade through the fine displacement grid instead of hovering above it.
  mat.fragmentShader = mat.fragmentShader.replace(
    'mix(.8,1.0,smoothstep(uPatchArea.z-2.0,uPatchArea.z',
    'mix(.06,1.0,smoothstep(9.0,uPatchArea.z',
  )
  const rings = [ring(), ring()]
  function ring() {
    return {
      v: -1,
      e: -1,
      last: -1,
      tail: { head: false, distance: 0 },
      tip: { head: false, distance: 0 },
    }
  }
  // When a replay hides these buffers the renderer won't consume upload
  // ranges. Collapse accumulated edits into one bounded write in that case.
  function changed(attr, start, count) {
    const ranges = attr.updateRanges
    if (ranges.length && ranges[0].count === attr.array.length) {
      attr.needsUpdate = true
      return
    }
    if (ranges.length >= 8) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, attr.array.length)
    } else attr.addUpdateRange(start, count)
    attr.needsUpdate = true
  }
  const clear = t.clear.bind(t)
  t.clear = () => {
    clear()
    clock.value = 0
    rings[0] = ring()
    rings[1] = ring()
    t.indexCount = 0
    idx.array.fill(0)
    changed(idx, 0, idx.array.length)
  }
  t.pushSegment = (lane, w, previous, replace = false) => {
    const r = rings[lane]
    const x = w.contactX,
      y = w.contactY,
      z = w.contactZ
    const dx = x - previous.x,
      dz = z - previous.z
    const nx = w.normalX,
      ny = w.normalY,
      nz = w.normalZ
    const vx = -dz * ny,
      vy = dz * nx - dx * nz,
      vz = dx * ny
    const bike = g.settings.vehicle.body === 'moto'
    const p = g.vehicle.soil?.wheels[2 + lane]
    const width =
      (bike ? 0.086 : 0.177) + Math.min(1, p?.bank || 0) * (bike ? 0.04 : 0.077)
    const m = width / Math.sqrt(Math.max(0.000001, vx * vx + vy * vy + vz * vz))
    const head = t.headNext[lane]
    t.headNext[lane] = false
    const path = t.segments[lane]
    const distance = (t.distances[lane] += Math.sqrt(dx * dx + dz * dz))
    // Only the two newest distances are needed to decide whether to
    // extend the trailing sample or begin a fresh pair of triangles.
    if (!replace) {
      const old = r.v
      r.v = (old + 1) % points
      if (old !== -1) {
        r.e = (r.e + 1) % edges
        const k = (r.e * 2 + lane) * 6
        const from = 2 * (old + lane * points),
          to = 2 * (r.v + lane * points)
        const table = idx.array
        if (head) table.fill(0, k, k + 6)
        else {
          table[k] = from
          table[k + 1] = from + 1
          table[k + 2] = to
          table[k + 3] = from + 1
          table[k + 4] = to + 1
          table[k + 5] = to
        }
        changed(idx, k, 6)
        t.indexCount = Math.max(t.indexCount, k + 6)
      }
      const swap = r.tail
      r.tail = r.tip
      r.tip = swap
      if (old !== -1) {
        path[0] = r.tail
        path[1] = r.tip
      } else path[0] = r.tip
    }
    r.tip.distance = distance
    r.tip.head = head
    r.last = clock.value
    const k = (r.v + lane * points) * 2
    const X = x + nx * 0.024,
      Y = y + ny * 0.024,
      Z = z + nz * 0.024
    a.position.setXYZ(k, X - vx * m, Y - vy * m, Z - vz * m)
    a.position.setXYZ(k + 1, X + vx * m, Y + vy * m, Z + vz * m)
    a.aTrack.setXY(k, 0, distance)
    a.aTrack.setXY(k + 1, 1, distance)
    a.aAlpha.array[k] = a.aAlpha.array[k + 1] = clock.value
    changed(a.position, k * 3, 6)
    changed(a.aTrack, k * 2, 4)
    changed(a.aAlpha, k, 2)
  }
  t.ageAndUpload = (dt) => {
    clock.value += dt
    if (
      t.indexCount &&
      clock.value - Math.max(rings[0].last, rings[1].last) >= 210
    )
      t.clear()
    geo.setDrawRange(0, t.indexCount)
  }
  t.clear()
}
