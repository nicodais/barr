// Four dipping limestone beds. Pair the eroded underside with its brighter
// lip. Broader steps at the bottom collect talus, then the shoulder breaks
// into a tilted, fluted crest. Entries 0 and 1 are the buried skirt.
const levels = [
  0, 0, 0, 0.082, 0.18, 0.208, 0.256, 0.33, 0.39, 0.422, 0.49, 0.59, 0.665,
  0.696, 0.761, 0.835, 0.905, 0.947, 1,
]
const shelves = [
  0, 0, 0, -0.038, 0.012, 0.031, -0.055, -0.036, 0.014, 0.036, -0.065, -0.031,
  0.014, 0.043, -0.069, -0.046, 0.013, 0.017, -0.089,
]
export function cutWadi(
  position,
  color,
  bands,
  sectors,
  radius,
  height,
  seed,
  hash,
  rock,
  bank,
) {
  const rnd = (i) => hash(seed, i, 6721)
  const h = Math.min(height, radius * (0.91 + 0.57 * rnd(0)))
  const width = 0.73 + 0.16 * rnd(1)
  const span = 1.28 + 0.32 * rnd(10)
  const sign = rnd(2) > 0.5 ? 1 : -1
  const dip = sign * (0.14 + 0.21 * rnd(11))
  const lean = sign * (0.14 + 0.22 * rnd(3))
  const cap = 0.32 + 0.21 * rnd(4)
  const offset = rnd(5) * Math.PI * 2
  const joint = rnd(6) * Math.PI * 2
  const notch = rnd(7) * Math.PI * 2
  const skew = (rnd(8) - 0.5) * 0.21
  const columns = sectors + 1
  const hardness = [rnd(51), rnd(52), rnd(53), rnd(54)]
  for (let i = 0; i <= sectors; i++) {
    const k = i % sectors
    const a = (k * Math.PI * 2) / sectors
    const x = Math.cos(a),
      z = Math.sin(a)
    // Joint faces run through several beds. Widen the clefts uphill.
    const edge = 1 / Math.pow(x ** 4 + z ** 4, 0.25)
    const face =
      0.9 +
      0.067 * Math.sin(3 * a + offset) +
      0.053 * Math.sin(5 * a + joint) +
      0.029 * Math.sin(11 * a + offset) +
      (rnd(k + 100) - 0.5) * 0.045
    const channel = Math.max(0, Math.cos(a - notch)) ** 24
    const split = Math.max(0, Math.sin(4 * a + joint)) ** 12
    const lip = 0.073 * Math.sin(3 * a + joint) - 0.126 * split
    const low = 1 - 0.28 * channel - 0.17 * split
    let previous = -Infinity,
      drop = 0
    for (let j = 2; j <= bands; j++) {
      const t = levels[j]
      const hard = hardness[Math.max(0, (j - 3) >> 2)]
      const chips = hash(seed + k, j, 813) - 0.5
      const ledge = shelves[j] * (0.62 + hard * 0.71)
      const apron = Math.max(0, 1 - t * 3.2) ** 2
      const r =
        edge *
        (face - (0.062 + 0.184 * t) * channel - 0.093 * split + 0.026 * chips) *
        (0.79 + 0.21 * apron - (0.79 - cap) * t + ledge)
      const u = span * r * x + lean * t
      const v = width * r * z + skew * t
      const y =
        h * (t * (0.915 - 0.082 * channel) + t ** 3 * lip + 0.021 * chips) +
        radius * (dip * u + 0.067 * v)
      if (j === 2) {
        // On the downhill side, continue the sloping apron down to
        // the sand instead of exposing the vertical foundation. Share
        // this ground sample with the contact shadow calculation.
        if (bank && i === k) bank.feet[k] = bank.height(radius * u, radius * v)
        const foot = bank?.feet[k] ?? 0
        drop = Math.min(0, foot + radius * 0.083 - y)
        const base = Math.min(y + drop - 0.28, foot - 0.46)
        position.setXYZ(i, radius * u, base - 3.5, radius * v)
        position.setXYZ(columns + i, radius * u, base, radius * v)
        previous = base
      }
      const id = j * columns + i
      // On undercuts and steep dips, preserve ordering along the wall.
      previous = Math.max(previous + 0.075, y + drop * Math.max(0, 1 - t * 2.4))
      position.setXYZ(id, radius * u, previous, radius * v)
      const gain =
        low * (0.72 + 0.23 * hard + 0.22 * t + ledge * 1.92 + 0.12 * chips)
      if (j === 2) {
        for (const m of [i, columns + i])
          color.setXYZ(
            m,
            rock.r * gain * 0.54,
            rock.g * gain * 0.49,
            rock.b * gain * 0.45,
          )
      }
      color.setXYZ(
        id,
        rock.r * gain,
        rock.g * gain * (0.88 + 0.15 * hard),
        rock.b * gain * (0.81 + 0.2 * hard),
      )
    }
  }
  const last = (bands + 1) * columns
  position.setXYZ(
    last,
    radius * lean,
    h * 0.94 + radius * (dip * lean + 0.067 * skew),
    radius * skew,
  )
  color.setXYZ(last, rock.r, rock.g, rock.b)
}
