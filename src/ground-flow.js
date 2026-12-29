import { Vector3 } from 'three/webgpu'
import { glsl } from './glsl.js'

// Recover translation from the same speed, travel angle and vertical
// velocity available during a replay. No second Rapier read. Transform
// into the chase camera while respecting the off-centre phone projection.
// At (u,v), scene motion = (velocity.xy + (u,v)*velocity.z) * inverseDepth.
// The tyre plane estimates that depth, including on banked turns.
// No velocity target, depth copy, history or camera shake in the estimate.
export function groundFlow(g, topDown) {
  const sign = topDown ? -1 : 1
  const velocity = new Vector3(),
    plane = new Vector3()
  const normal = new Vector3(),
    eye = new Vector3(),
    nose = new Vector3()
  const flow = { velocity, plane, update }
  function update(amount) {
    if (!amount) {
      plane.set(0, 0, 0)
      velocity.set(0, 0, 0)
      return flow
    }
    const camera = g.chase.camera
    const t = g.vehicle.telemetry
    const proj = camera.projectionMatrix.elements
    const fx = proj[0] * 0.5,
      fy = sign * proj[5] * 0.5
    const cx = 0.5 - proj[8] * 0.5,
      cy = 0.5 - sign * proj[9] * 0.5
    const view = camera.matrixWorldInverse
    // The sign convention is that positive slip points toward -X.
    nose.set(0, 0, 1).applyQuaternion(g.renderQuat)
    const angle = Math.atan2(nose.x, nose.z) - (t.slipAngle || 0)
    const f = t.forwardSpeed < 0 ? -1 : 1
    const vertical = Math.max(
      -0.91,
      Math.min(
        0.91,
        (t.verticalSpeed || 0) / Math.max(1, t.speed || t.speedKph / 3.6),
      ),
    )
    const flat = f * Math.sqrt(1 - vertical * vertical)
    velocity
      .set(flat * Math.sin(angle), vertical, flat * Math.cos(angle))
      .transformDirection(view)
    const forward = -velocity.z
    velocity.set(
      -fx * velocity.x - cx * forward,
      -fy * velocity.y - cy * forward,
      forward,
    )
    velocity.multiplyScalar(amount * 5.5)
    let contacts = 0
    normal.set(0, 0, 0)
    for (const w of g.visualContacts) {
      if (!w.contact || !(w.normalY > 0)) continue
      normal.x += w.normalX
      normal.y += w.normalY
      normal.z += w.normalZ
      contacts++
    }
    // Blend back to horizontal near a crest. Keep the estimated plane
    // below the camera even when it crosses a concave transition.
    normal.y += Math.max(1.62, 4 - contacts)
    normal.normalize()
    const h = Math.max(
      1.32,
      0.87 + eye.subVectors(camera.position, g.renderPos).dot(normal),
    )
    normal.transformDirection(view)
    const x = -normal.x / (fx * h)
    const y = -normal.y / (fy * h)
    plane.set(x, y, normal.z / h - cx * x - cy * y)
    return flow
  }
  return flow
}

// Bound the shutter by a smooth rolloff in screen space. The vehicle
// silhouette remains protected through a sideways slide.
export const flowSource = `fn groundPath(st:vec2f,plane:vec3f,velocity:vec3f,focus:vec4f,aspect:f32)->vec2f{
 let inverseZ=max(.0,dot(plane,vec3f(st,1.)));
 let local=abs(st-focus.xy)/max(vec2f(.015),focus.zw);
 let protect=smoothstep(1.59,5.25,dot(local*local,local*local));
 let strength=smoothstep(.035,.28,inverseZ)*protect;
 let path=(velocity.xy+st*velocity.z)*inverseZ*strength;
 let units=vec2f(path.x*aspect,path.y);
 return path*inverseSqrt(1.+dot(units,units)*1700.);
}`
export const flowGL = glsl(flowSource, [], ['local', 'path', 'units']).replace(
  'inverseSqrt',
  'inversesqrt',
)
