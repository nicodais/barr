// Measure the same moving cloud from fixed cameras under several solar elevations.
;() => {
  const g = game,
    d = g.dust
  let last = '',
    index = 0
  window.stage = async (name) => {
    restoreCamera()
    const [hour, angle, phase] = name.split('-')
    if (!last) {
      light(0.788)
      drive(44)
      drive(72, 1)
      drive(13, 1, 0.51, 0, 0.52)
      drive(12, 0.96, 0.46, 0, 0.59)
    }
    if (hour !== last) {
      light(
        { sunset: 0.776, day: 0.42, dawn: 0.118, dusk: 0.87, night: 0.973 }[
          hour
        ],
      )
      drive(1, 0.82, -0.31, 0, 0.33, 60)
      last = hour
    }
    if (angle === 'side') pose(6, 0.62, -3.72, 0, -0.25, -1.5, 47)
    if (angle === 'track') pose(-0.55, 0.65, -6.2, 0, -0.6, -1.4, 52)
    if (angle === 'ahead') pose(-0.28, 9, -3.71, 0, -0.51, -3.67, 65)
    if (angle === 'hill') pose(3.2, 4.16, 2.73, 0, -0.42, -2.12, 62)
    if (angle === 'long') pose(-10, 7, 2, 0, -0.31, -3.13, 53)
    const feedback = g.wakeLight.plume
    if (feedback) feedback.disabled = phase === 'flat'
    const measure = index++ === 0
    let used = 0,
      sum = 0,
      dense = 0,
      big = 0,
      peak = 0
    const cloud = []
    for (let i = 0; i < d.activeLimit; i++) {
      const a = d.alphas[i]
      if (a < 0.002 || d.lifetimes[i] <= 0) continue
      const r = d.sizes[i],
        b = d.geometry.attributes.aDense?.array[i] ?? 1
      used++
      sum += a
      dense += a * b
      peak = Math.max(peak, r)
      big += r * r
      if (measure)
        cloud.push(
          [
            d.positions[3 * i] - g.renderPos.x,
            d.positions[3 * i + 1] - g.renderPos.y,
            d.positions[3 * i + 2] - g.renderPos.z,
            r,
            a,
            b,
          ].map((x) => +x.toFixed(3)),
        )
    }
    if (measure) window.raceData = cloud
    inspectFrame(() => {})
    const v = g.terrain.sand.uBodyMap.value.image.data
    let max = 0,
      amount = 0
    if (v.length === 96 * 96 * 4) {
      for (let k = 1; k < v.length; k += 4) {
        max = Math.max(max, v[k])
        amount += v[k]
      }
      if (phase === 'flat' && amount) throw Error('Fog residual')
      if (hour === 'night' && amount) throw Error('Cloud shadow at night')
      if (hour === 'sunset' && phase !== 'flat' && max === 0)
        throw Error('Missing plume')
    }
    return [used, sum, dense, big, peak, max, amount].map((v) => +v.toFixed(3))
  }
}
