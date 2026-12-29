// A single Liwa run driven entirely through controller inputs.
// Capture the slide at 60 Hz to play it back at half speed at 30 fps.
// The rest is in real time. Only the camera is staged for the close-ups.
;() => {
  let frame = -1
  window.stage = (number) => {
    restoreCamera()
    const i = Number(number)
    if (!(i > frame)) throw Error('Use ascending frame numbers')
    if (frame < 0) {
      light(0.785)
      drive(44)
      drive(18, 1)
    }
    while (frame < i) {
      frame++
      if (frame < 47) drive(1, 1)
      else if (frame < 75) drive(1, 0.95, -0.63, 0, 0.55, 60)
      else if (frame < 99) drive(1, 0.75, 0.27, 0, 0, 60)
      else drive(1, 1)
    }
    if (i < 27) {
      const t = i / 26
      pose(
        -3.78 + 1.78 * t,
        1.26 + 1.85 * t,
        -5.31 - 1.58 * t,
        -0.2,
        -0.22,
        -0.49,
        57,
      )
    } else if (i >= 48 && i < 103) {
      const t = (i - 48) / 54
      pose(
        5.03 - 1.69 * t,
        0.21 + 0.13 * t,
        -2.31 - 2.67 * t,
        0.07 + 0.6 * t,
        -0.29 - 0.31 * t,
        -0.51 - 0.88 * t,
        52,
      )
    }
    const s = game.vehicle.soil
    return [s.heave, s.side, s.bank, ...s.wheels.map((w) => w.sink)].map((v) =>
      Math.round(v * 1000),
    )
  }
}
