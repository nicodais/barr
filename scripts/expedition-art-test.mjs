import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three/webgpu'
import { events, expeditionCourse } from '../src/expedition.js'
import { expeditionArt } from '../src/expedition-art.js'

// Run from the project root with node scripts/expedition-art-test.mjs.
// Budgets deliberately count visible draws before frustum culling.
async function check(id, mobile, pro) {
  const course = expeditionCourse(id, pro)
  const g = {
    rig: { scene: new T.Scene() },
    groundAt: (x, z) => course.height(x, z, () => 22),
    timeOfDay: { state: { night: 0 } },
    terrain: { peaks: [] },
  }
  const start = performance.now()
  const assembly = expeditionArt(g, course, mobile)
  await assembly.ready
  const cost = Math.round(performance.now() - start)
  const { root } = assembly
  let calls = 0,
    tris = 0,
    limit = Infinity,
    low = null,
    vehicles = 0,
    maxError = 0,
    overhead = Infinity
  const matrix = new T.Matrix4(),
    v = new T.Vector3()
  for (let s = 0; s <= course.length; s += 5) {
    g.timeOfDay.state.night = s / course.length
    assembly.update(1 / 60, s / 19, s, s - 120)
    root.updateMatrixWorld(true)
    let draws = 0,
      n = 0,
      parked = 0
    root.traverseVisible((m) => {
      if (!m.isMesh) return
      draws++
      const geo = m.geometry,
        p = geo.attributes.position
      const count = Math.min(geo.index.count, geo.drawRange.count)
      assert(
        geo.drawRange.start >= 0 &&
          geo.drawRange.start + count <= geo.index.count,
      )
      n += (count / 3) * (m.isInstancedMesh ? m.count : 1)
      if (m.isInstancedMesh) {
        parked++
        for (let k = 0; k < 4; k++) {
          m.getMatrixAt(k, matrix)
          v.setFromMatrixPosition(matrix).applyMatrix4(m.matrixWorld)
          const residual = Math.abs(v.y - g.groundAt(v.x, v.z) - 0.441)
          maxError = Math.max(maxError, residual)
        }
      }
      if (m.userData.checked && (id !== 'storm' || s % 100)) return
      m.userData.checked = true
      for (const v of Object.values(geo.attributes))
        assert(v.array.every(Number.isFinite), m.name)
      assert(geo.index.array.every((x) => x < p.count))
      if (id === 'storm' && !s) {
        const start = course.point(0)
        const high = g.groundAt(start.x, start.z) + 14
        const wings = new Set()
        for (let i = 0; i < p.count; i++) {
          const uv = geo.attributes.uv.getY(i)
          if (uv > 0.55 || geo.attributes.color.getW(i) < 0.79) continue
          v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)
          // Portrait screen, 60° vertical lens, leave a small side margin.
          const dx = v.x - start.x
          if (v.y > high && Math.abs(dx) < (v.z - start.z) * 0.25)
            wings.add(Math.sign(dx))
        }
        assert(wings.has(-1) && wings.has(1))
      }
      if (id === 'storm' || m.material.transparent) return
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)
        const d = Math.abs(course.side(v.x, v.z)) - course.width
        if (id === 'festival' && d < 4) {
          overhead = Math.min(overhead, v.y - g.groundAt(v.x, v.z))
          continue
        }
        if (d < limit) {
          limit = d
          low = [m.name, +course.forward(v.x, v.z).toFixed(1)]
        }
      }
    })
    calls = Math.max(draws, calls)
    tris = Math.max(tris, n)
    vehicles = Math.max(vehicles, parked)
  }
  console.log(
    id,
    mobile ? 'phone' : 'desktop',
    JSON.stringify({
      calls,
      tris,
      limit: +limit.toFixed(3),
      low,
      vehicles,
      maxError: +maxError.toFixed(3),
      overhead: +overhead.toFixed(2),
      cost,
    }),
  )
  assert(tris > 0 && tris <= (mobile ? 35000 : 80000))
  assert(calls > 0 && calls <= 15)
  if (id !== 'storm') assert(limit >= 4)
  if (id === 'storm') {
    const front = root.children[0]
    assembly.update(1 / 60, 10, 420, 12)
    assert(!front.visible)
    assembly.update(1 / 60, 12, 66, 66)
    assert(front.visible)
    assert(front.material.opacity > 0.9)
  }
  if (id === 'canyon') {
    assert(g.terrain.peaks.length)
    g.terrain.peaks = []
    assembly.update(1 / 60, 3, 11)
    assert(g.terrain.peaks.length)
  }
  if (id === 'festival') {
    assert.equal(vehicles, 2)
    assert(overhead > 9 && Number.isFinite(overhead))
    assert(maxError < 0.1)
  }
  assembly.dispose()
  assembly.dispose()
  assert.equal(g.rig.scene.children.length, 0)
  assert.equal(g.terrain.peaks.length, 0)
  if (id === 'festival' && mobile && !pro) {
    const pending = expeditionArt(g, course, mobile)
    pending.dispose()
    await pending.ready
    assert.equal(pending.root.children.length, 0)
    assert.equal(g.rig.scene.children.length, 0)
  }
}

for (const mobile of [true, false])
  for (const { id } of events) {
    if (!['moreeb', 'quarter', 'canyon', 'storm', 'festival'].includes(id))
      continue
    const save = {
      fetch: globalThis.fetch,
      window: globalThis.window,
      document: globalThis.document,
    }
    try {
      if (id === 'festival') {
        globalThis.window = { shamalAsset: (path) => path }
        const canvas = {
          getContext: () => ({
            fillRect() {},
            fillText() {},
            save() {},
            restore() {},
            translate() {},
            rotate() {},
          }),
        }
        globalThis.document = { createElement: () => canvas }
        globalThis.fetch = async (path) => ({
          ok: true,
          arrayBuffer: async () =>
            Uint8Array.from(fs.readFileSync('assets' + path)).buffer,
        })
      }
      await check(id, mobile, false)
      await check(id, mobile, true)
    } finally {
      Object.assign(globalThis, save)
    }
  }
