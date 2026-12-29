import { Vector3 } from 'three/webgpu'
import { treadLayer } from './treads.js'

// Borrow the existing patch mesh and texture objects without running
// physics or mutating the live texture bytes. The two staging arrays are
// allocated once when this player first watches a replay. Their size is
// independent of clip length, playback speed and number of seeks.
export function replayCuts(g) {
  const bed = g.terrain.surface,
    log = bed?.cutLog
  if (!log) return null
  const u = g.terrain.sand
  const tread = u.uTreadField.value,
    area = u.uTreadBox.value
  const coarse = u.uContactMap.value,
    patch = u.uPatchArea.value
  const layer = treadLayer({}, tread.image.width === 320)
  const blank = new Uint8Array(coarse.image.data.length)
  new Uint32Array(blank.buffer).fill(
    new Uint32Array(Uint8Array.of(128, 0, 128, 128).buffer)[0],
  )
  const original = area.clone(),
    origin = patch.clone()
  const proxy = {
    forward: new Vector3(),
    settings: g.settings,
    vehicle: { soil: {} },
  }
  let last = 0,
    first = 0,
    open = false,
    cx,
    cz,
    storedFine,
    storedCoarse,
    visible
  function start(from) {
    if (open || !log.count || !Number.isFinite(bed.cx + bed.cz)) return
    open = true
    first = last = log.bound(from - 1 / 30)
    layer.reset()
    cx = bed.cx
    cz = bed.cz
    visible = bed.mesh.visible
    original.copy(area)
    origin.copy(patch)
    storedFine = tread.image.data
    storedCoarse = coarse.image.data
    coarse.image.data = blank
    coarse.needsUpdate = true
    tread.image.data = layer.map.image.data
    tread.needsUpdate = true
    bed.mesh.visible = true
    patch.w = 1
  }
  function draw(frame) {
    if (!open) return
    const p = frame.position,
      x = Math.round(p.x / 8) * 8,
      z = Math.round(p.z / 8) * 8
    if (x !== bed.cx || z !== bed.cz) bed.recenter(x, z)
    const next = log.bound(frame.bedTime)
    if (next < last) {
      layer.reset()
      last = first
    }
    for (; last < next; last++) {
      const f = log.frame(last)
      layer.center(f.x, f.z, f.time)
      for (let i = 0; i < f.count; i++) layer.sweep(f.paths[i], f.time)
    }
    layer.finish()
    // Replace the temporary bow from the previous frame, even during
    // quarter-speed playback when the simulation step has not changed.
    proxy.forward.set(0, 0, 1).applyQuaternion(frame.rotation)
    proxy.visualContacts = proxy.vehicle.soil.wheels = frame.wheels
    layer.dress(proxy)
    area.copy(layer.area)
    tread.needsUpdate = true
  }
  function close() {
    if (!open) return
    open = false
    coarse.image.data = storedCoarse
    tread.image.data = storedFine
    coarse.needsUpdate = tread.needsUpdate = true
    area.copy(original)
    if (bed.cx !== cx || bed.cz !== cz) bed.recenter(cx, cz)
    patch.copy(origin)
    bed.mesh.visible = visible
  }
  return {
    start,
    draw,
    close,
    get active() {
      return open
    },
  }
}
