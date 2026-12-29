// Compare the co-packed visual material with the simulator on fresh
// world coordinates, including after multiple moving-atlas handovers.
;() => {
  const g = game,
    sand = g.terrain.sand

  window.stage = (name) => {
    drive(name === 'entry' ? 66 : 136, 1, 0.015)
    const area = sand.uReliefArea.value
    const { data, width } = sand.uReliefMap.value.image
    const cell = 1 / (width * area.z)
    const errors = []
    let min = 1,
      max = 0,
      missing = 0,
      total = 0
    for (let iz = 0; iz < width; iz++) {
      const z = area.y + cell * (iz + 0.5)
      if (Math.abs(z - g.curPos.z) > 76) continue
      for (let ix = 0; ix < width; ix++) {
        const x = area.x + cell * (ix + 0.5)
        const k = 4 * (ix + iz * width)
        if (Math.abs(x - g.curPos.x) > 76) continue
        total++
        if (!data[k + 3]) {
          missing++
          continue
        }
        const sample = terrainProbe(x, z)
        const amount = data[k + 2] / 255
        min = Math.min(min, amount)
        max = Math.max(max, amount)
        errors.push(
          Math.max(
            Math.abs(sample.softness - amount),
            Math.abs(sample.iron - data[k + 3] / 255),
          ),
        )
      }
    }
    errors.sort((a, b) => a - b)
    const pct = (q) =>
      Number(errors[Math.floor((errors.length - 1) * q)].toFixed(6))
    const result = {
      vertices: total,
      missing,
      min,
      max,
      median: pct(0.5),
      p95: pct(0.95),
      worst: pct(1),
      x: area.x,
      z: area.y,
    }
    if (missing > total * 0.1 || result.p95 > 0.04)
      throw Error('Atlas mismatch ' + JSON.stringify(result))
    return result
  }
}
