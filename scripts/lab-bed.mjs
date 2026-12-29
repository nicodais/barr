import { bedPhysics } from '../src/transport.js'
import { localTracks } from '../src/stream.js'
import { trackStepper, contactPatches } from '../src/treads.js'
import { enableSoil } from '../src/soil.js'
export function instrument(car, bed, options = {}) {
  Object.assign(bed, {
    uniforms: {
      uContactSize: { value: 193 },
      uHeading: { value: { x: 0, y: 1 } },
    },
    cx: 0,
    cz: 0,
    changed: new Set(),
    texture: {},
    pixels: new Uint8Array(193 ** 2 * 4),
    clear() {
      this.changed.clear()
      this.marks.clear()
    },
  })
  const g = {
    vehicle: car,
    settings: { vehicle: { body: options.type || 'wagon' } },
    psi: options.pressure === 1 ? 35 : options.pressure === 0 ? 15 : 22,
  }
  localTracks(bed)
  const detail = {
    sweep() {},
    center(x, z) {
      const normal = bed.incline
      if (normal) {
        // The analytic plane through the origin under this test track.
        const map = (bed.patchY ??= new Float32Array(625))
        for (let k = 0; k < 625; k++) {
          const u = x + 2 * (((k / 25) | 0) - 12),
            v = z + 2 * ((k % 25) - 12)
          map[k] = -(u * normal.x + v * normal.z) / normal.y
        }
      }
      bed.cx = x
      bed.cz = z
    },
    finish() {},
    reset() {},
  }
  enableSoil(car, bed)
  const stepper = trackStepper(
    g,
    bed,
    bedPhysics(bed),
    contactPatches(g, bed, detail),
  )
  bed.advance = (dt, controls) => stepper(dt, controls, () => 0)
}
