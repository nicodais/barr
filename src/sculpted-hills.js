// The small hills and rock ramps are static ellipses. Most terrain queries
// miss every one. Compute the axes once at area load and reject outlying
// samples before rotating. Keep the original order of operations inside.
export function sculptedHills(forms) {
  const hills = forms.map(({ x, z, lengthR, widthR, height, angle }) => ({
    x,
    z,
    lengthR,
    widthR,
    height,
    reach: Math.max(lengthR, widthR),
    c: Math.cos(angle),
    s: Math.sin(angle),
  }))
  return (x, z) => {
    let rise = 0
    for (let i = 0; i < hills.length; i++) {
      const hill = hills[i]
      const dx = x - hill.x
      if (Math.abs(dx) > hill.reach) continue
      const dz = z - hill.z
      if (Math.abs(dz) > hill.reach) continue
      const a = (dx * hill.c + dz * hill.s) / hill.lengthR
      const b = (-dx * hill.s + dz * hill.c) / hill.widthR
      const r = Math.sqrt(a * a + b * b)
      if (r < 1) rise += hill.height * (1 - r * r) * (1 - r * r)
    }
    return rise
  }
}
