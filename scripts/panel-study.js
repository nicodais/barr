// Check the renderer with panel culling both enabled and disabled in
// the same live scene. The second render gets the complete index buffer.
;() => {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const g = game
  const pixels = async () => {
    const [url] = await shoot()
    const photo = new Image()
    photo.src = url
    await photo.decode()
    if (canvas.width !== photo.width || canvas.height !== photo.height) {
      canvas.width = photo.width
      canvas.height = photo.height
    }
    ctx.drawImage(photo, 0, 0)
    return ctx.getImageData(0, 0, photo.width, photo.height).data
  }
  const inspect = (img1, img2) => {
    let sum = 0,
      peak = 0,
      changed = 0,
      large = 0
    for (let i = 0; i < img1.length; i += 4) {
      let d = 0
      for (let j = i; j < i + 3; j++)
        d = Math.max(d, Math.abs(img1[j] - img2[j]))
      peak = Math.max(d, peak)
      sum += d
      if (d > 0) changed++
      if (d > 16) large++
    }
    return { peak, changed, large, mean: +((4 * sum) / img1.length).toFixed(4) }
  }
  window.stage = async (name) => {
    if (name !== g.settings.vehicle.body) {
      g.settings.vehicle.body = name
      g.applyBodyTuning()
      g.rebuildVehicleView()
      g.restartRun(true)
    }
    drive(99)
    if (!Desert.mobile) throw Error('Run the panel study with --mobile')
    g.chase.reducedMotion = true
    const view = g.view,
      original = view.chaseFaces
    const snapshots = []
    let skipped
    const measure = (cam) => {
      original?.(cam)
      if (!cam) return
      skipped = 0
      view.root.traverseVisible((o) => {
        const geometry = o.geometry
        if (!geometry?.index || !Number.isFinite(geometry.drawRange.count))
          return
        skipped += (geometry.index.count - geometry.drawRange.count) / 3
      })
    }
    try {
      for (const [x, y, z] of [
        [0, 2.85, -7.3],
        [2.4, 2.1, -5.2],
        [5.9, 1.45, -1.2],
        [0.15, 1.4, 6],
        [1, 1.3, -3.6],
      ]) {
        orbit(x, y, z, 0, 0.33, 0, 55)
        view.chaseFaces = measure
        const rendered = await pixels()
        view.chaseFaces = undefined
        const full = await pixels()
        const report = inspect(rendered, full)
        snapshots.push({ skipped, ...report })
        if (
          report.mean > 1 ||
          report.large > canvas.width * canvas.height * 0.002
        )
          throw Error(
            'Visible panel mismatch ' +
              name +
              ' at ' +
              [x, y, z] +
              ' ' +
              JSON.stringify(report),
          )
      }
      if (!snapshots[0].skipped || snapshots[3].skipped)
        throw Error(
          'Expected a smaller rear pass and complete front on ' + name,
        )
      return { name, snapshots }
    } finally {
      view.chaseFaces = original
    }
  }
}
