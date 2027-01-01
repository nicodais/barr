import { enableSoil } from './soil.js'
import { Tracks } from './stream.js'

// Rapier compiles parts of its WASM lazily. Exercise the shipped chassis,
// wheel queries and suspension on a disposable 8 m pad while the first
// image is in the GPU queue. This helper only receives constructors. It
// has no access to the live world, game clock, inputs or track history.
export function prepareDrive(physics, Vehicle) {
  const pad = new physics.World({ x: 0, y: -12, z: 0 })
  try {
    pad.createCollider(
      physics.ColliderDesc.heightfield(
        4,
        4,
        new Float32Array(25),
        { x: 8, y: 1, z: 8 },
        physics.HeightFieldFlags.FIX_INTERNAL_EDGES,
      ),
    )
    const car = new Vehicle(physics, pad, { x: 0, y: 1, z: 0, yaw: 0 })
    car.body.enableCcd(true)
    enableSoil(car, { marks: new Tracks(), time: 0 })
    const input = { throttle: 0.7, steer: 0.12, brake: 0, handbrake: 0 }
    // The first step registers colliders. The next two reach the contact
    // and loaded-wheel paths, which depend on the preceding ray hits.
    pad.step()
    car.update(input, pad.timestep)
    pad.step()
    car.update(input, pad.timestep)
    return car.telemetry.wheelsOnGround
  } finally {
    // The world owns its controllers, shapes, broadphase and query pipeline.
    pad.free()
  }
}
