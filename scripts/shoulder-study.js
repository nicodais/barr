// rally-study.py --region lahbab --mode 1 --mobile --capture
//   --script scripts/shoulder-study.js --shots sunrise,crest,high,pan,gates,run,drift,pass
// Compare launch poses and steering traces across renderer and terrain changes.
;() => {
  function survey() {
    // Sample the actual game ground at the physics spacing. Keep just
    // three columns and include the outer edges of all six banks.
    let prev = new Float64Array(363),
      curr = prev.slice(),
      next = prev.slice()
    let grade = 0,
      bend = 0
    for (let x = -704; x <= 64; x += 2) {
      for (let i = 0; i < next.length; i++)
        next[i] = Desert.ground(x, -1024 + 2 * i)
      if (x >= -700)
        for (let i = 1; i < next.length - 1; i++) {
          const dx = next[i] - prev[i],
            dz = curr[i + 1] - curr[i - 1]
          grade = Math.max(grade, Math.hypot(dx, dz) / 4)
          bend = Math.max(
            bend,
            Math.abs(next[i] + prev[i] - 2 * curr[i]),
            Math.abs(curr[i + 1] + curr[i - 1] - 2 * curr[i]),
          )
        }
      const tmp = prev
      prev = curr
      curr = next
      next = tmp
    }
    const heights = [
      [-99, 90],
      [102, 92],
      [-128, 197],
      [147, 258],
      [78, 389],
      [7, 501],
    ].map(([s, d]) =>
      Desert.ground(
        -44 + 0.5 * s - Math.sqrt(0.75) * d,
        -424 - Math.sqrt(0.75) * s - 0.5 * d,
      ),
    )
    if (!Number.isFinite(grade + bend)) throw Error('Invalid Lahbab surface')
    return { grade: (Math.atan(grade) * 180) / Math.PI, bend, heights }
  }
  window.stage = (name) => {
    restoreCamera()
    if (name === 'sunrise') {
      light(0.135)
      drive(12)
    }
    if (name === 'crest') pose(0, 4, -3, 0, -6, 154, 23)
    if (name === 'high') {
      pose(0, 53, -23, 0, -2, 150, 52)
      return survey()
    }
    if (name === 'pan') pose(92, 30, 40, -22, -3, 94, 50)
    if (name === 'gates') {
      light(0.56)
      drive(3)
    }
    if (name === 'run') {
      light(0.76)
      drive(78, 1)
    }
    if (name === 'drift') drive(41, 1, 0.28)
    if (name === 'pass') drive(65, 1, -0.17)
    return window.textureBudget()
  }
}
