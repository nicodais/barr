// The wheel opening and the long body loft use different longitudinal
// stations, sometimes only millimetres apart. Area-weighted triangle normals
// lean toward the longer diagonal and make the shoulder reflection chatter.
// Differentiate the two panel guides instead. Do this before the static
// occlusion bake, so the highlights and the paint see the same surface.
export function skin(build, rows, sign, section) {
  const mesh = build(rows, sign < 0)
  const n = mesh.attributes.normal
  let k = 0
  for (const row of rows) {
    const z = row[0][2]
    const back = section(z - 0.005),
      front = section(z + 0.005)
    // The pickup bed and cab meet on the same profile. Use the complete
    // section at both lips, including the bed's (omitted) centre point.
    const center = section(z)
    for (let i = 0; i < row.length; i++) {
      const a = center[Math.max(0, i - 1)]
      const b = center[i]
      const c = center[Math.min(i + 1, center.length - 1)]
      const l = 1 / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1)
      const r = 1 / (Math.hypot(c[0] - b[0], c[1] - b[1]) || 1)
      const x = (b[1] - a[1]) * l + (c[1] - b[1]) * r
      const y = (a[0] - b[0]) * l + (b[0] - c[0]) * r
      const tangentX = (front[i][0] - back[i][0]) * 100
      const tangentY = (front[i][1] - back[i][1]) * 100
      const w = -x * tangentX - y * tangentY
      const scale = 1 / (Math.hypot(x, y, w) || 1)
      n.setXYZ(k++, sign * x * scale, y * scale, w * scale)
    }
  }
  return mesh
}
