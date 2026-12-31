// Observe actual Three buffer updates without touching game state or
// bypassing the driver. Use --cold --mobile --lite --shots study with
// rally-study.py, optionally --gpu --phone-profile.
;() => {
  const g = game,
    r = g.rig.renderer,
    scene = g.rig.scene
  const gpu = !!r.isWebGPURenderer
  const api = gpu ? r.backend.device.queue : r.getContext()
  const method = gpu ? 'writeBuffer' : 'bufferSubData'
  const owners = new Map(),
    totals = {},
    original = api[method]
  const mesh = scene.getObjectByName('Outer dunes')
  const attributes = [
    ['outer', mesh.geometry],
    ['patch', g.terrain.surface.mesh.geometry],
    ['erg', scene.getObjectByName('Erg')?.geometry],
    ['ridges', g.rig.ridges?.mesh.geometry],
  ]
  function identify() {
    for (const [name, geo] of attributes) {
      if (!geo) continue
      for (const attr of Object.values(geo.attributes))
        owners.set(attr.array.buffer, name)
      if (geo.index) owners.set(geo.index.array.buffer, name + 'Idx')
    }
  }
  window.stage = async () => {
    const frames = []
    // Begin with the real launch draw. Replay every subsequent write,
    // including the driver byte offset. Deferred hidden triangles may
    // be stale, but the visible part must match every submitted index.
    const patch = g.terrain.surface.mesh.geometry
    const copies = {
      patchIdx: patch.index.array.slice(),
      outerIdx: mesh.geometry.index.array.slice(),
    }
    let bytes = 0
    identify()
    api[method] = function (...args) {
      const data = args[2]
      const size = data.BYTES_PER_ELEMENT || 1
      const n = args[4]
        ? args[4] * size
        : data.byteLength - (args[3] || 0) * size
      if (!Number.isFinite(n)) throw Error('Buffer measurement failed')
      bytes += n
      const key = owners.get(data.buffer) || 'other'
      const copy = copies[key]
      if (copy) {
        const start = args[3] || 0
        copy.set(data.subarray(start, start + n / size), args[1] / size)
      }
      totals[key] = (totals[key] || 0) + n
      return original.apply(this, args)
    }
    try {
      for (const [i, n] of [
        0, 0, 1, 1, 1, 1, 1, 1, 5, 16, 32, 16, 1, 15, 1, 5, 36, 0,
      ].entries()) {
        const steer = i < 10 ? 0 : i < 14 ? 0.61 : -0.4
        if (n > 1) drive(n - 1, 1, steer)
        bytes = 0
        await liveFrame(() => (n ? drive(1, 1, steer) : Desert.draw()))
        frames.push(bytes)
        for (const [geo, copy] of [
          [patch, copies.patchIdx],
          [mesh.geometry, copies.outerIdx],
        ]) {
          const end = Math.min(geo.index.count, geo.drawRange.count)
          for (let j = 0; j < end; j++)
            if (geo.index.array[j] !== copy[j])
              throw Error('Stale terrain index at frame ' + i + ' offset ' + j)
        }
        identify()
      }
    } finally {
      api[method] = original
    }
    if (!totals.other || !mesh.visible) throw Error('Missing submissions')
    return {
      gpu,
      frames,
      totals,
      indexBytes: mesh.geometry.index.array.BYTES_PER_ELEMENT,
      total: frames.reduce((a, b) => a + b),
      pose: logbook.at(-1),
    }
  }
}
