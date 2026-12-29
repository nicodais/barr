// Sample the same Liwa slide from behind the car and from the ridge.
// Count lit and shadowed plumes in addition to recording the footage.
;() => {
  const g = game
  let previous = ''
  window.stage = (name) => {
    restoreCamera()
    const [hour, angle] = name.split('-')
    if (!previous) {
      light(0.788)
      drive(44)
      drive(72, 1)
      drive(13, 1, 0.51, 0, 0.52)
      drive(12, 0.96, 0.46, 0, 0.59)
    }
    if (previous !== hour) {
      light(
        { sunset: 0.776, day: 0.42, dawn: 0.118, dusk: 0.87, night: 0.973 }[
          hour
        ],
      )
      drive(1, 0.82, -0.31, 0, 0.33, 60)
    }
    previous = hour
    if (angle === 'side') pose(4.47, -0.23, -2.81, 0.37, -0.52, -1.53, 48)
    if (angle === 'front') pose(4.7, 1.44, 6.23, 0, -0.31, -1, 52)
    if (angle === 'sun') pose(-4.25, -0.32, -5.4, 0, -0.31, -1, 38)
    if (angle === 'rear') pose(-1.13, 0.41, -5.8, 0, -0.41, -1.56, 49)
    if (angle === 'high') pose(0.16, 5.34, -4.38, 0, -0.35, -1.53, 56)
    const d = g.dust
    let lit = 0,
      shade = 0,
      partial = 0
    for (let i = 0; i < d.activeLimit; i++) {
      if (d.alphas[i] < 0.002 || d.lifetimes[i] <= 0) continue
      const p = d.positions,
        a = g.wakeLight.at(
          p[i * 3],
          p[i * 3 + 1],
          p[i * 3 + 2],
          d.sizes[i] * 0.5,
        )
      if (!Number.isFinite(a) || a < 0 || a > 1) throw Error('Invalid lighting')
      if (a > 0.97) lit++
      else if (a < 0.35) shade++
      else partial++
    }
    return { lit, shade, partial }
  }
}
