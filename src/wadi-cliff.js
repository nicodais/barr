// Dry wash escarpments. The shoulders recede in broken slabs of varying
// hardness, with a low fan at the foot. Keep the same topology as the
// freestanding rock towers so that distant rings, rim and shadow grid agree.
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
) {
  const rnd = (i) => hash(seed, i, 6721)
  const h = Math.min(height, radius * (1.04 + 0.72 * rnd(0)))
  const width = 0.62 + 0.3 * rnd(1)
  const dip = (rnd(2) - 0.5) * 0.53
  const lean = (rnd(3) - 0.5) * 0.37
  const cap = 0.41 + 0.32 * rnd(4)
  const offset = rnd(5) * Math.PI * 2
  const joint = rnd(6) * Math.PI * 2
  const notch = rnd(7) * Math.PI * 2
  const skew = (rnd(8) - 0.5) * 0.37
  const columns = sectors + 1
  const beds = [0, 0.024, 0.036, -0.023]
  for (let i = 0; i <= sectors; i++) {
    const k = i % sectors
    const a = (k * Math.PI * 2) / sectors
    const x = Math.cos(a),
      z = Math.sin(a)
    // Planar flanks meet along irregular joints. The broad split narrows
    // towards the base where wind-blown sand buries the lower shelves.
    const edge = 1 / Math.pow(x ** 4 + z ** 4, 0.25)
    const face =
      0.86 +
      0.081 * Math.sin(3 * a + offset) +
      0.049 * Math.sin(5 * a + joint) +
      0.027 * Math.sin(13 * a + offset)
    const channel = Math.max(0, Math.cos(a - notch)) ** 26
    const split = Math.max(0, Math.sin(4 * a + joint)) ** 14
    const bench = Math.sin(a + offset)
    const side = Math.cos(a + joint)
    const tilt = 0.055 * Math.sin(3 * a + offset)
    const worn = (rnd(k + 100) - 0.5) * 0.039
    let previous = -Infinity
    for (let j = 0; j <= bands; j++) {
      const t = Math.max(0, (j - 2) / (bands - 2))
      const top = j === bands
      const bed = Math.max(0, Math.floor((j - 3) / 4))
      const hard = rnd(51 + bed)
      const chips = hash(seed + k, j, 813) - 0.5
      const ledge =
        j < 3 || j >= bands - 1 ? 0 : beds[(j - 3) % 4] * (0.72 + hard)
      const apron = Math.max(0, 1 - t * 3.8) ** 2
      const r = Math.min(
        1.12,
        edge *
          (face +
            worn -
            0.17 * channel * (0.26 + t) -
            0.081 * split +
            0.016 * chips) *
          (0.79 +
            0.21 * apron -
            (0.79 - cap) * t -
            0.067 * t ** 6 +
            ledge -
            (top ? 0.14 : 0)),
      )
      const u = r * x + lean * t
      const v = r * z * width + skew * t * 0.5
      const low = 1 - 0.23 * channel - 0.12 * split
      const y =
        j === 0
          ? -radius * 1.25
          : j === 1
            ? -h * 0.36
            : h *
                (t * (0.91 + tilt + 0.07 * side - 0.11 * channel) +
                  t ** 3 * (0.085 * bench - 0.073 * split) +
                  0.126 * ledge +
                  0.017 * chips) +
              radius * (dip * u + 0.065 * v)
      const id = j * columns + i
      // At the lip of an undercut the tilted beds can fold through each
      // other. Keep a continuous wall even on the steepest local dip.
      previous = Math.max(previous + 0.075, y)
      position.setXYZ(id, radius * u, previous, radius * v)
      const gain =
        low *
        (0.74 + 0.18 * hard + 0.21 * t + ledge * 1.84 + 0.13 * chips) *
        (j < 2 ? 0.54 : 1)
      color.setXYZ(
        id,
        rock.r * gain,
        rock.g * gain * (0.9 + 0.12 * hard),
        rock.b * gain * (0.83 + 0.19 * hard),
      )
    }
  }
  const last = (bands + 1) * columns
  position.setXYZ(
    last,
    radius * lean,
    h * 0.93 + radius * (dip * lean + 0.065 * skew * 0.5),
    radius * skew * 0.5,
  )
  color.setXYZ(last, rock.r, rock.g, rock.b)
}
