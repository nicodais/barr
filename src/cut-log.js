// Log the actual tyre sweeps on the 30 Hz simulation clock, even on
// phones rendering fewer frames. Keep a little longer than the 8 s
// transform history. There is no camera, texture or collider per step.
const size = 288
export function cutLog() {
  const frames = Array.from({ length: size }, () => ({
    x: 0,
    z: 0,
    time: 0,
    count: 0,
    paths: [{}, {}, {}, {}],
  }))
  let first = 0,
    count = 0,
    current
  const frame = (i) => frames[(first + i) % size]
  function begin(x, z, time) {
    if (count === size) {
      first = (first + 1) % size
      count--
    }
    current = frame(count++)
    current.x = x
    current.z = z
    current.time = time
    current.count = 0
  }
  function add(path) {
    const dest = current.paths[current.count++]
    // Copy by value: the next wheel immediately overwrites path.
    dest.x = path.x
    dest.z = path.z
    dest.ux = path.ux
    dest.uz = path.uz
    dest.travel = path.travel
    dest.roll = path.roll
    dest.bike = path.bike
    dest.body = path.body
    dest.phase = path.phase
    dest.half = path.half
    dest.depth = path.depth
    dest.soft = path.soft
    dest.bank = path.bank
    dest.slip = path.slip
    dest.slide = path.slide
  }
  function bound(time) {
    let a = 0,
      b = count
    while (a < b) {
      const i = (a + b) >> 1
      if (frame(i).time <= time + 1e-7) a = i + 1
      else b = i
    }
    return a
  }
  return {
    begin,
    add,
    frame,
    bound,
    clear() {
      first = count = 0
    },
    get count() {
      return count
    },
  }
}
