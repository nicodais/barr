// Use rally-study.py --mobile --cold --lite --shots study. Observe the
// real backend writes while occasionally stepping without submitting a
// frame. Rebuild a mirror of each map and check every byte after drawing.
;() => {
  const r = game.rig.renderer
  const bed = game.terrain.surface
  const maps = [bed.texture, bed.tread.map].map((map) => ({
    map,
    mirror: map.image.data.slice(),
    bytes: 0,
    fullBytes: 0,
    calls: 0,
    partial: 0,
    submitted: 0,
    peak: 0,
  }))
  function record(data, y, w, h) {
    if (!ArrayBuffer.isView(data)) return
    for (const row of maps) {
      const { map, mirror } = row
      if (data.buffer !== map.image.data.buffer) continue
      if (data.byteLength !== w * h * 4 || w !== map.image.width)
        throw Error('Unexpected sand map layout')
      if (!row.submitted++) row.fullBytes += mirror.length
      row.calls++
      if (h !== map.image.height) row.partial++
      row.bytes += data.byteLength
      mirror.set(data, y * w * 4)
    }
  }
  const gpu = r.isWebGPURenderer
  const api = gpu ? r.backend.device.queue : r.getContext()
  const key = gpu ? 'writeTexture' : 'texSubImage2D'
  const fn = api[key]
  // Count client array bytes, excluding the earlier loading pass,
  // GPU copies and textures other than the two sand maps.
  const launch = []
  const create = api.bufferData,
    update = api.bufferSubData
  let bytes = 0
  function buffer(view, offset = 0, length) {
    if (!ArrayBuffer.isView(view)) return
    const stride = view.BYTES_PER_ELEMENT || 1
    bytes += length ? length * stride : view.byteLength - offset * stride
  }
  window.stage = async () => {
    if (!gpu) {
      api.bufferData = function (...a) {
        buffer(a[1], a[3], a[4])
        return create.apply(this, a)
      }
      api.bufferSubData = function (...a) {
        buffer(a[2], a[3], a[4])
        return update.apply(this, a)
      }
    }
    api[key] = function (...args) {
      if (gpu)
        record(args[1], args[0].origin?.y || 0, args[3].width, args[3].height)
      else {
        const data = args[8]
        if (ArrayBuffer.isView(data)) {
          // The two sand fields are RGBA8. Count only their texture
          // transfers in the launch sample alongside geometry streams.
          if (maps.some((row) => row.map.image.data.buffer === data.buffer))
            bytes += data.byteLength
          record(data, args[3], args[4], args[5])
        }
      }
      return fn.apply(this, args)
    }
    try {
      for (const [i, n] of [
        1, 1, 1, 1, 1, 1, 4, 9, 20, 1, 1, 24, 1, 4, 8, 1, 12, 32,
      ].entries()) {
        const steer = i < 12 ? 0 : i < 16 ? -0.55 : 0.38
        const handbrake = i === 14 ? 0.5 : 0
        if (n > 1) drive(n - 1, 1, steer, 0, handbrake)
        bytes = 0
        await liveFrame(() => drive(1, 1, steer, 0, handbrake))
        if (!gpu && i < 6) launch.push(bytes)
        for (const row of maps) {
          const { map, mirror } = row
          const data = map.image.data
          for (let j = 0; j < mirror.length; j++) {
            if (mirror[j] !== data[j])
              throw Error(
                'Missed texel on ' +
                  map.image.width +
                  ' at frame ' +
                  i +
                  ' byte ' +
                  j,
              )
          }
          row.peak = Math.max(row.peak, row.submitted)
          row.submitted = 0
        }
      }
      const fields = maps.map(({ map, mirror, submitted, ...results }) => {
        if (
          !results.calls ||
          results.peak > 4 ||
          (map.sandRows && !results.partial)
        )
          throw Error(
            'Unexpected sand upload counts ' + JSON.stringify(results),
          )
        return { width: map.image.width, ...results }
      })
      return { fields, launch, capacity: game.grains.starts.count }
    } finally {
      if (!gpu) {
        api.bufferData = create
        api.bufferSubData = update
      }
      api[key] = fn
    }
  }
}
