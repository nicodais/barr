import {
  Box3,
  BufferGeometry,
  BufferAttribute,
  StreamDrawUsage,
  Mesh,
} from 'three/webgpu'

// A second ring of the actual desert, sampled at 16 m centres. Use the same
// builder, edges, vertex colours and light as the driving surface. Do not
// create a second physics world or hundreds of draw calls at the horizon.
const radius = 8,
  width = 2 * radius + 1,
  n = width * width,
  points = 81,
  elements = 384
const wrap = (i) => ((i % width) + width) % width
const attrs = ['position', 'normal', 'color']
const tileIndex = new Uint16Array(elements)
let l = 0
for (let i = 0; i < 8; i++)
  for (let j = 0; j < 8; j++) {
    const a = i * 9 + j
    tileIndex.set([a, a + 1, a + 10, a + 10, a + 9, a], l)
    l += 6
  }
export function foothills(
  game,
  build = globalThis.window?.Desert?.farTile,
  mobile = false,
) {
  const terrain = game.terrain
  if (!build || !terrain?.group) return () => {}
  const geo = new BufferGeometry()
  // r180 resends dynamic attributes on every WebGPU draw. These pools
  // have explicit dirty ranges, so use the version-tracked stream path.
  const stream = (array, size) =>
    new BufferAttribute(array, size).setUsage(StreamDrawUsage)
  for (const key of attrs)
    geo.setAttribute(key, stream(new Float32Array(n * points * 3), 3))
  geo.setIndex(stream(new Uint16Array(n * elements), 1))
  geo.setDrawRange(0, 0)
  const mesh = new Mesh(geo, terrain.material)
  mesh.name = 'Outer dunes'
  mesh.renderOrder = 1
  mesh.frustumCulled = false
  mesh.visible = false
  game.rig.scene.add(mesh)
  const cells = Array.from({ length: n }, (_, slot) => ({
    slot,
    visible: false,
    drawn: false,
    box: new Box3(),
    triangles: Uint16Array.from(tileIndex, (i) => i + slot * points),
    active: false,
    ready: false,
  }))
  // Keep every tile available to the daylight and reflection samplers.
  // Only the submitted index list depends on the current camera. An
  // 8-ring world fits in 23,409 vertices, including unused slots.
  const pending = []
  let lastVolume = null
  function submit(volume) {
    lastVolume = volume
    // WebGPU promotes a 16-bit index to a new 32-bit array on upload.
    // Always write to the live attribute when a sector comes into view.
    const index = geo.index
    let count = 0,
      start = Infinity,
      end = 0
    for (const c of cells) {
      const show = c.visible && (!volume || volume.intersectsBox(c.box))
      if (show && (!c.drawn || c.index !== count)) {
        index.array.set(c.triangles, count)
        c.index = count
        start = Math.min(start, count)
        end = count + elements
      }
      c.drawn = show
      if (show) count += elements
    }
    geo.setDrawRange(0, count)
    mesh.visible = count > 0
    if (end) {
      // A second camera or a skipped draw can leave a pending range.
      const pending = index.updateRanges[0]
      if (pending) {
        start = Math.min(start, pending.start)
        end = Math.max(end, pending.start + pending.count)
      }
      index.clearUpdateRanges()
      index.addUpdateRange(start, end - start)
      index.needsUpdate = true
    }
  }
  terrain.distant = {
    version: 0,
    submit,
    get loading() {
      return (mobile && sx === undefined) || pending.length > 0
    },
    height(cx, cz, x, z) {
      const c = cells[wrap(cx) * width + wrap(cz)]
      if (!c.ready || !c.active || c.cx !== cx || c.cz !== cz) return
      const u = x / 16 - cx * 8,
        v = z / 16 - cz * 8
      const i = Math.min(7, Math.floor(u)),
        j = Math.min(7, Math.floor(v))
      const a = u - i,
        b = v - j,
        p = geo.attributes.position.array
      const k = (c.slot * points + i * 9 + j) * 3 + 1
      return (
        p[k] * (1 - Math.max(a, b)) +
        p[k + (a > b ? 27 : 3)] * Math.abs(a - b) +
        p[k + 30] * Math.min(a, b)
      )
    },
    sample(fn) {
      for (const c of cells)
        if (c.visible)
          fn(geo.attributes.position.array, c.cx, c.cz, c.slot * points * 3, 9)
    },
  }
  let scratch,
    sx,
    sz,
    region = null,
    course = null,
    limit,
    lastChunks,
    drawn = 0,
    previousRevision,
    steps = 0
  const cache = {}
  // The chase transform is copied at line-up. Asset waits can run earlier,
  // so use the actual spawn position even when renderPos is still zero.
  // Keep the opening sun atlas on the same 8×8 grid as terrainShade.
  // Priming it while assets decode avoids lighting a half-built horizon
  // and rebuilding its shadow map as soon as the driver accelerates.
  terrain.distant.prefill = () =>
    extend(game.timeOfDay.state, game.curPos ?? game.renderPos, true)
  if (mobile) {
    terrain.distant.primeLight = () => {
      if (sx === undefined || pending.at(-1)?.sun) terrain.distant.prefill()
      return !!pending.at(-1)?.sun
    }
  }
  return extend
  function extend(t, eye, loading = false) {
    const x = Math.floor(eye.x / 64),
      z = Math.floor(eye.z / 64)
    const view = terrain.profile.viewDistance
    const changed =
      region !== game.settings.region || course !== game.lap?.course
    let dirty = false
    if (x !== sx || z !== sz || view !== limit || changed) {
      sx = x
      sz = z
      limit = view
      course = game.lap?.course
      region = game.settings.region
      pending.length = 0
      for (const c of cells) {
        c.active = false
        if (changed) c.ready = false
      }
      const sunX = Math.round(eye.x / 128) - 4
      const sunZ = Math.round(eye.z / 128) - 4
      for (let i = -radius; i <= radius; i++)
        for (let j = -radius; j <= radius; j++) {
          const cx = Math.floor(x / 2) + i,
            cz = Math.floor(z / 2) + j
          const dist = Math.hypot(cx * 128 + 64 - eye.x, cz * 128 + 64 - eye.z)
          if (dist > 1088 || dist < view - 186) continue
          const c = cells[wrap(cx) * width + wrap(cz)]
          c.active = true
          if (c.cx !== cx || c.cz !== cz) {
            c.key = cx + ',' + cz
            c.cx = cx
            c.cz = cz
            c.ready = false
          }
          if (!c.ready) {
            // Fill the exposed skyline before spending the first frames
            // duplicating the ground beneath a resident driving tile.
            c.backup = mobile && !!terrain.chunks.get(c.key)?.mesh
            c.sun =
              mobile &&
              !c.backup &&
              cx >= sunX &&
              cx < sunX + 8 &&
              cz >= sunZ &&
              cz < sunZ + 8
            c.dist = dist
            pending.push(c)
          }
        }
      pending.sort(
        (a, b) => a.sun - b.sun || b.backup - a.backup || b.dist - a.dist,
      )
      dirty = true
    }
    // Fill closest first. Bound the work on the first frames after a teleport.
    // Keep the horizon streaming during a fast start, but leave room for
    // a near tile build, steering and sand contacts on the same frame.
    const built = terrain.revision !== previousRevision
    previousRevision = terrain.revision
    const prime = loading && mobile && pending.at(-1)?.sun
    const start = performance.now(),
      budget = prime ? 8 : mobile ? (built ? 1 : 3) : steps++ < 40 ? 8 : 3
    for (let i = 0; i < budget && pending.length; i++) {
      const c = pending.pop()
      scratch = build(c.cx, c.cz, 8, undefined, scratch, cache)
      const offset = c.slot * points * 3
      for (const key of attrs) {
        const a = geo.attributes[key]
        a.array.set(
          scratch.attributes[key].array.subarray(0, points * 3),
          offset,
        )
        // Coalesce when rendering is paused or a WebGPU device is suspended.
        if (a.updateRanges.length >= 64) {
          a.clearUpdateRanges()
          a.addUpdateRange(0, a.array.length)
        } else if (a.updateRanges[0]?.count !== a.array.length)
          a.addUpdateRange(offset, points * 3)
        a.needsUpdate = true
      }
      const positions = geo.attributes.position.array
      let floor = Infinity,
        roof = -Infinity
      for (let j = offset + 1; j < offset + 3 * points; j += 3) {
        floor = Math.min(floor, positions[j])
        roof = Math.max(roof, positions[j])
      }
      c.box.min.set(c.cx * 128 - 1, floor - 1, c.cz * 128 - 1)
      c.box.max.set(c.cx * 128 + 129, roof + 1, c.cz * 128 + 129)
      c.ready = true
      dirty = true
      if (prime && !pending.at(-1)?.sun) break
      if (performance.now() - start > (prime ? 3 : mobile ? 0.8 : 1.6)) break
    }
    // Draw just the outer tiles. A real chunk takes precedence as soon as its
    // mesh has arrived, even if the physics chunk was queued much earlier.
    if (
      dirty ||
      terrain.chunks.size !== lastChunks ||
      terrain.pending.length ||
      drawn
    ) {
      lastChunks = terrain.chunks.size
      drawn = terrain.pending.length
      for (const c of cells) {
        const visible = !!(
          c.active &&
          c.ready &&
          !terrain.chunks.get(c.key)?.mesh
        )
        if (visible !== c.visible) dirty = true
        c.visible = visible
      }
      if (dirty) {
        terrain.distant.version++
        submit(lastVolume)
      }
    }
    mesh.material = terrain.material
    let extent = 920
    // A new inner slot often sits under a fully built driving tile.
    // Only a real gap needs fog. Hiding pending backups as well made
    // the horizon flash into thick haze for one frame at cell changes.
    for (let i = pending.length - 1; i >= 0; i--) {
      const c = pending[i]
      if (c.dist - 118 >= extent) continue
      if (terrain.chunks.get(c.key)?.mesh) continue
      extent = Math.max(view * 0.94, c.dist - 118)
      if (extent === view * 0.94) break
    }
    const fog = game.rig.fog
    fog.far = Math.max(fog.far, Math.min(t.fogFar * 1.11, extent))
    const high = Math.max(0, game.sunDir?.y || 0)
    fog.near =
      fog.far * (0.217 + 0.033 * high + 0.085 * high * high - 0.127 * t.haze)
  }
}
