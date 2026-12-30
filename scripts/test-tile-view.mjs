import assert from 'node:assert/strict'
import {
  BufferGeometry,
  BufferAttribute,
  PerspectiveCamera,
  Vector4,
  Matrix4,
  Frustum,
  Box3,
  WebGLCoordinateSystem,
  WebGPUCoordinateSystem,
} from 'three/webgpu'
import { terrainCut } from '../src/terrain-cut.js'

// Use all four grid resolutions, including negative coordinates and the
// odd far edge. The visible subset must be a subsequence of the original.
const camera = new PerspectiveCamera()
const frustum = new Frustum(),
  matrix = new Matrix4(),
  cell = new Box3()
let removed = 0,
  views = 0,
  visible = 0
for (const n of [64, 32, 16, 8]) {
  const step = 128 / n
  const count = (n + 1) * (n + 1)
  const a = new Float32Array((count + 8 * (n + 1)) * 3)
  const flat = []
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const k = i * (n + 1) + j
      flat.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1)
    }
  const skirts = n * 4 * 6
  // Sentinel edge indices detect a missing, duplicated or reordered skirt.
  for (let i = 0; i < skirts; i++) flat.push(count + (i % (8 * (n + 1))))
  const source = new Uint16Array(flat)
  const g = new BufferGeometry()
  const p = new BufferAttribute(a, 3)
  g.setAttribute('position', p)
  g.userData.resolution = n
  g.setIndex(new BufferAttribute(source, 1))
  const box = new Vector4(0, 0, 24, 1)
  const terrain = {
    chunks: [{ mesh: { geometry: g } }],
    surface: { mesh: { visible: true } },
    sand: { uPatchArea: { value: box } },
  }
  const trim = terrainCut(terrain)
  const meshSeat = (u, v, fall) => {
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const x = u + i * step,
          z = v + j * step
        p.setXYZ(
          i * (n + 1) + j,
          x,
          Math.sin(x * 0.066) * 23 + Math.cos(z * 0.041) * 19 - fall,
          z,
        )
      }
    for (let i = count; i < p.count; i++)
      p.setXYZ(i, u + 64, -40 - fall, v + 64)
    p.needsUpdate = true
    g.computeBoundingSphere()
  }
  let u = -256,
    v = -128,
    fall = 0
  meshSeat(u, v, fall)
  const attr = g.index
  const uploaded = new Uint32Array(source)
  for (let k = 0; k < 120; k++) {
    if (k === 57) {
      u = 128
      v = -640
      fall = 56
      meshSeat(u, v, fall)
    }
    if (k === 30) attr.array = new Uint32Array(attr.array)
    camera.coordinateSystem =
      k % 2 ? WebGLCoordinateSystem : WebGPUCoordinateSystem
    camera.aspect = [320 / 568, 844 / 390, 1.33][k % 3]
    camera.fov = 33 + ((k * 17) % 62)
    const angle = k * 0.4
    camera.position.set(
      u + 64 + Math.cos(angle) * 58,
      18 + 13 * Math.sin(k * 0.71) - fall,
      v + 64 + Math.sin(angle) * 58,
    )
    camera.lookAt(
      u + 64 + 35 * Math.sin(angle),
      -fall,
      v + 64 + 35 * Math.cos(angle),
    )
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
      camera.coordinateSystem,
    )
    box.set(
      u + 64 + ((k % 6) - 3) * 18,
      v + 64 + ((k % 11) - 5) * 12,
      24,
      k % 5 ? 1 : 0,
    )
    terrain.surface.mesh.visible = k % 7 !== 1
    const before = attr.array
    const skipped = trim(frustum)
    if (before !== source) assert.equal(attr.array, before)
    const version = attr.version
    assert.equal(trim(frustum), skipped)
    assert.equal(attr.version, version)
    assert.equal(g.index, attr)
    assert(attr.updateRanges.length <= 1)
    assert.equal(g.drawRange.start, 0)
    assert.equal(
      Math.min(attr.count, g.drawRange.count),
      attr.count - 3 * skipped,
    )
    let used = 0
    const out = attr.array
    for (let i = 0; i < n * n * 6; i += 6) {
      const j = flat[i]
      const covered =
        box.w &&
        terrain.surface.mesh.visible &&
        p.getX(j) >= box.x - 23.65 &&
        p.getZ(j) >= box.y - 23.65 &&
        p.getX(j) + step <= box.x + 23.65 &&
        p.getZ(j) + step <= box.y + 23.65
      if (out[used] === j) {
        assert(!covered)
        for (let d = 0; d < 6; d++) assert.equal(out[used++], flat[i + d])
        visible++
      } else if (!covered) {
        // Independent 1-cell bounds, tighter than the runtime block test.
        let low = Infinity,
          high = -Infinity
        for (let d = 0; d < 6; d++) {
          const h = p.getY(flat[i + d])
          low = Math.min(low, h)
          high = Math.max(high, h)
        }
        cell.min.set(p.getX(j), low, p.getZ(j))
        cell.max.set(p.getX(j) + step, high, p.getZ(j) + step)
        assert(!frustum.intersectsBox(cell), 'visible terrain cell dropped')
        removed++
      }
    }
    for (let d = 0; d < skirts; d++)
      assert.equal(out[used++], flat[n * n * 6 + d])
    assert.equal(used, attr.count - 3 * skipped)
    // Apply only the declared ranges to a separate simulated GPU buffer.
    // Delay some draws to test coalescing while a tile is offscreen.
    if (k % 8 < 5) {
      for (const range of attr.updateRanges) {
        assert(range.start >= 0 && range.start % 6 === 0)
        assert(range.count > 0 && range.start + range.count <= used)
        uploaded.set(
          out.subarray(range.start, range.start + range.count),
          range.start,
        )
      }
      for (let j = 0; j < used; j++) assert.equal(uploaded[j], out[j])
      attr.clearUpdateRanges()
    }
    views++
  }
  box.w = 0
  assert.equal(trim(null), 0)
  assert.deepEqual(Array.from(attr.array), flat)
  assert.deepEqual(Array.from(source), flat)
}
assert(removed > 150000 && visible > 150000)
console.log('Terrain draw checks', { views, visible, removed })
