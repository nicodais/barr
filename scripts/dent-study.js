// Controlled minor impacts in the live vehicle before and after repair.
// Save a checksum per panel after each hit to compare the two releases.
;() => {
  const g = game
  window.stage = (name) => {
    drive(5)
    const frame = g.view.root.children[0].children[0]
    const attrs = frame.children
      .filter(
        (m) =>
          m.isMesh &&
          !m.geometry.attributes.position.isInterleavedBufferAttribute &&
          m.position.lengthSq() === 0 &&
          Math.abs(m.quaternion.w) >= 0.99999,
      )
      .map((m) => m.geometry.attributes.position)
    if (!attrs.length) throw Error('No vehicle panels')
    const pristine = attrs.map((p) => p.array.slice())
    // Optional live run checks the actual WebGL or WebGPU upload path.
    // First drive into a spray, then hit separate panels before one draw.
    if (name === 'live') return present(attrs, pristine)
    if (name !== 'checks') throw Error('Unknown dent study')
    let changed = 0,
      sent = 0,
      whole = 0,
      calls = 0,
      max = 0
    const sequence = [
      ['shocks', 12],
      ['shocks', 7],
      ['motor', 13],
      ['shell', 10],
      ['shocks', 9],
      ['motor', 17],
      ['shell', 9],
      null,
    ]
    const hashes = [],
      costs = []
    const update = g.wear.update
    let ms = 0
    g.wear.update = function (...args) {
      const start = performance.now()
      update.apply(this, args)
      ms += performance.now() - start
    }
    for (let loop = 0; loop < 5; loop++) {
      const batch = []
      for (const change of sequence) {
        const versions = attrs.map((p) => {
          p.clearUpdateRanges()
          return p.version
        })
        if (change) g.wear.hitPart(...change)
        else g.wear.repair()
        ms = 0
        drive(1)
        batch.push(ms)
        if (loop > 0) continue
        let hash = 0
        for (let i = 0; i < attrs.length; i++) {
          const p = attrs[i]
          if (p.version !== versions[i]) {
            changed++
            const size = p.array.byteLength
            const ranges = p.updateRanges
            max = Math.max(max, ranges.length)
            calls += ranges.length || 1
            sent += ranges.length
              ? ranges.reduce(
                  (sum, a) => sum + a.count * p.array.BYTES_PER_ELEMENT,
                  0,
                )
              : size
            whole += size
          }
          const b = new Uint8Array(
            p.array.buffer,
            p.array.byteOffset,
            p.array.byteLength,
          )
          for (let j = 0; j < b.length; j++)
            hash = Math.imul(hash ^ b[j], 16777619)
        }
        hashes.push(hash)
      }
      costs.push(batch.map((x) => Math.round(x * 100) / 100))
      for (let i = 0; i < attrs.length; i++) {
        const arr = attrs[i].array
        if (arr.some((x, j) => x !== pristine[i][j]))
          throw Error('Repair mismatch ' + i)
      }
    }
    return {
      panels: attrs.length,
      vertices: attrs.reduce((s, p) => s + p.count, 0),
      sent,
      whole,
      changed,
      calls,
      max,
      hashes,
      costs,
    }
  }

  async function present(attrs, pristine) {
    const w = g.wear
    const panel = g.damageHud.respawn
    const spray = g.sandSpray.geometry
    const draw = () => liveFrame(() => drive(1, 1))
    drive(44, 1, 0.12)
    // WebGL creates its first buffer with bufferData and only consumes
    // explicit ranges on the next updateBuffer. Exercise both paths.
    await draw()
    const version = spray.index.version
    await draw()
    if (!g.sandSpray.mesh.visible) throw Error('No visible spray')
    if (spray.index.version === version || spray.index.updateRanges.length)
      throw Error('Spray index update was not uploaded')
    const original = attrs.map((p) => p.version)
    for (const part of ['shocks', 'shell', 'motor']) {
      w.hitPart(part, 14)
      drive(1, 1)
    }
    const edited = attrs.filter((p, i) => p.version !== original[i])
    if (!edited.length || edited.some((p) => p.updateRanges.length !== 1))
      throw Error('Missing or fragmented dent')
    await draw()
    const painted = edited.filter((p) => !p.updateRanges.length)
    if (!painted.length) throw Error('Missing panel upload')
    w.hitPart('motor', 100)
    await draw()
    if (
      panel.hidden ||
      !panel.textContent.includes('5') ||
      !g.extreme.destroyed
    )
      throw Error('Missing impact countdown')
    await draw()
    drive(74)
    await draw()
    if (!(w.towProgress > 0.45 && w.towProgress < 0.55))
      throw Error('Stalled timer')
    drive(76)
    await draw()
    if (!panel.hidden || g.extreme.destroyed || w.health !== 100)
      throw Error('Tow did not finish')
    if (attrs.some((p, i) => p.array.some((v, k) => v !== pristine[i][k])))
      throw Error('Tow failed to restore original panels')
    drive(17, 1)
    await draw()
    const speed = g.vehicle.telemetry.speedKph
    if (speed <= 2) throw Error('Cannot drive after tow')
    return { changed: edited.length, uploaded: painted.length, speed }
  }
}
