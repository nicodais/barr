// Generate the five mechanical textures off the game thread during asset prep.
const rate = 18000
// Short reusable mechanical textures. Use a fixed seed for repeatable tests.
// A grain is a high tick followed by one of several decaying plate resonances.
// Pitch follows surface speed, avoiding a new AudioNode for every sand grain.
function resonances() {
  let seed = 0x6ddc4
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const angular = (2 * Math.PI) / rate
  function buffer(seconds, generate) {
    const d = new Float32Array(Math.round(seconds * rate))
    generate(d)
    let peak = 1
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]))
    for (let i = 0; i < d.length; i++) d[i] /= peak
    return d
  }
  const sand = buffer(2.17, (d) => {
    for (let i = 0; i < 492; i++) {
      const n = (rand() * d.length) | 0,
        pitch = angular * (0.78 + 0.55 * rand()),
        a = 0.026 + 0.64 * rand() ** 4,
        ring = rand() > 0.58 ? 739 : 1143
      let env = a
      for (let j = 0; j < 183; j++) {
        d[(n + j) % d.length] +=
          env *
          (0.41 * Math.sin(j * pitch * ring) +
            0.21 * Math.sin(j * pitch * 2280) +
            (rand() - 0.5) * (j < 18 ? 0.93 : 0.22))
        env *= 0.974
      }
    }
  })
  const jet = buffer(1, (d) => {
    // Near-band hiss with a wandering bearing harmonic, kept just underneath
    // the induction noise. Fade the edges to prevent a periodic click.
    let a = 0,
      b = 0
    for (let i = 0; i < d.length; i++) {
      a += (rand() - 0.5 - a) * 0.83
      b += (a - b) * 0.45
      d[i] =
        Math.min(1, i / 80, (d.length - i - 1) / 80) *
        (a -
          b +
          0.055 *
            Math.sin(1100 * angular * i + 2.1 * Math.sin(angular * i * 9)))
    }
  })
  const lift = buffer(0.34, (d) => {
    let a = 0,
      y = 0
    for (let i = 0; i < d.length; i++) {
      const u = i / d.length
      a += (rand() - 0.5 - a) * (0.88 - 0.68 * u)
      y += (a - y) * 0.26
      const flutter = 1 - 0.62 * Math.sin(u * (32 - 10 * u)) ** 2
      d[i] = (a - y) * flutter * Math.min(1, i / 173) * (1 - u) ** 1.75 * 2.25
    }
  })
  const burble = buffer(0.23, (d) => {
    for (const [offset, strength] of [
      [0, 1],
      [0.047, 0.54],
      [0.104, 0.31],
    ]) {
      const start = Math.round(offset * rate)
      let air = 0
      for (let j = 0; j < 2040; j++) {
        const time = j / rate
        air += (rand() - 0.5 - air) * 0.61
        const attack = Math.min(1, j / 9)
        const bottom =
          Math.sin(angular * j * (126 - time * 514)) +
          0.42 * Math.sin(angular * j * (311 - time * 1480))
        d[j + start] +=
          strength *
          attack *
          (air * Math.exp(-time * 104) * 1.72 +
            bottom * Math.exp(-time * 53) * 0.58)
      }
    }
  })
  const mount = buffer(0.245, (d) => {
    let pitch = 0,
      speed = 0
    for (let i = 0; i < d.length; i++) {
      const u = i / d.length
      speed += (rand() - 0.5 - speed) * 0.048
      pitch += angular * (138 + 86 * u + speed * 177 + 14 * Math.sin(u * 22))
      const force = Math.sin(u * Math.PI) ** 2
      d[i] =
        force *
        (0.41 + speed) *
        ((rand() - 0.5) * 0.34 +
          Math.sin(pitch) +
          0.31 * Math.sin(pitch * 2.02))
    }
  })
  return { sand, jet, lift, burble, mount }
}

for (const samples of Object.values(resonances())) {
  const pcm = Buffer.alloc(4 + samples.length * 2)
  pcm.writeUInt32LE(samples.length)
  for (let i = 0; i < samples.length; i++)
    pcm.writeInt16LE(Math.round(samples[i] * 32767), 4 + i * 2)
  process.stdout.write(pcm)
}
