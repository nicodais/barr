import { footing } from './footing.js'
import { groundAt } from './spindrift.js'

// Both traffic rigs have 2.90 m between axles and a 1.60 m track. Their
// instance origin is on the tyre contact plane, before the ride-height lift.
const track = 0.8,
  axle = 1.45
export function trafficHeight(g, x, z) {
  const bed = g.terrain.surface
  if (bed?.patchY && Math.abs(x - bed.cx) < 24 && Math.abs(z - bed.cz) < 24) {
    const y = groundAt(bed, x, z, true)
    if (y > -900) return y
  }
  return footing(g, x, z)
}

// Fit a YXZ rotation, then project the rigid tyre footprint back onto the
// mesh. On a steep cross slope the rotated track is narrower and the
// outer tyres move fore/aft. Averaging the four unrotated points lets a
// ridge run right through the chassis. Resolve the highest support instead.
export function seatConvoy(g, p) {
  const { x, z, fx, fz } = p
  const dx = axle * fx,
    dz = axle * fz,
    sx = track * fz,
    sz = -track * fx
  const fr = trafficHeight(g, x + dx + sx, z + dz + sz)
  const fl = trafficHeight(g, x + dx - sx, z + dz - sz)
  const rr = trafficHeight(g, x - dx + sx, z - dz + sz)
  const rl = trafficHeight(g, x - dx - sx, z - dz - sz)
  const pitch = (p.pitch = -Math.atan((fr + fl - rr - rl) / (4 * axle)))
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  const roll = (p.roll = Math.atan(((fr + rr - fl - rl) * cp) / (4 * track)))
  const cr = Math.cos(roll),
    sr = Math.sin(roll)
  const ax = dx * cp,
    az = dz * cp,
    ay = -axle * sp
  const rx = sx * cr + track * fx * sp * sr
  const rz = sz * cr + track * fz * sp * sr
  const ry = track * cp * sr
  // Leave at most a shallow tread impression. Also support the centre
  // skid plate and both bumpers when crossing a sharp hollow or crest.
  const noseX = ax * 1.55,
    noseZ = az * 1.55,
    lift = ay * 1.55
  p.y =
    Math.max(
      trafficHeight(g, x + ax + rx, z + az + rz) - ay - ry,
      trafficHeight(g, x + ax - rx, z + az - rz) - ay + ry,
      trafficHeight(g, x - ax + rx, z - az + rz) + ay - ry,
      trafficHeight(g, x - ax - rx, z - az - rz) + ay + ry,
      trafficHeight(g, x, z) - 0.25,
      trafficHeight(g, x + noseX, z + noseZ) - lift - 0.34,
      trafficHeight(g, x - noseX, z - noseZ) + lift - 0.34,
    ) - 0.015
  return p
}
