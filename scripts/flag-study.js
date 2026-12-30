// rally-study.py --mobile --mode 3 --side --region badayer --script scripts/flag-study.js --shots 0,1,2,3,4,5
// Inspect the actual instance matrices after each terrain reload. Keep the
// car outside the collection circle so flags remain visible for inspection.
;() => {
  const g = game
  const { run, markers, showFlags } = g.challenge
  const [poles, fabric] = markers.children
  const camera = g.chase.camera
  const matrix = camera.matrix.clone()
  window.stage = (label) => {
    const flag = Number(label)
    const { x, z } = run.spots[flag]
    g.placeOnCourse(x, z - 29, 0, 0)
    drive(40)
    showFlags(0, flag)
    if (poles.count !== 96 || fabric.geometry.drawRange.count !== 576)
      throw Error('Incomplete survey batch')
    let max = 0
    for (const offset of [0, 4, 7, 10, 13]) {
      poles.getMatrixAt(16 * flag + offset, matrix)
      const m = matrix.elements
      const y = Desert.trafficHeight(m[12], m[14])
      const error = Math.abs(m[13] - m[5] * 0.5 - y + (offset ? 0.43 : 0.9))
      if (!(error < 0.002))
        throw Error('Support missed the sand: ' + [label, offset, error])
      max = Math.max(error, max)
    }
    const y = Desert.trafficHeight(x, z)
    camera.position.set(
      x - 7,
      Math.max(y + 5, Desert.trafficHeight(x - 7, z - 17) + 2),
      z - 17,
    )
    camera.lookAt(x, y + 3.7, z)
    camera.updateMatrixWorld()
    Desert.field(g)
    return {
      flag,
      maxMillimetres: +(max * 1000).toFixed(2),
      posts: poles.count,
    }
  }
}
