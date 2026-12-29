// Reuse the moving sun horizon for airborne particles. The ground map
// stores occlusion where sand lies. The extra float is the elevation of
// the highest terrain shadow passing through that column of air.
const clamp = (x) => Math.max(0, Math.min(1, x))
const ease = (x) => x * x * (3 - 2 * x)
function sample(a, n, x, y, missing) {
  if (x < 0 || y < 0 || x >= n - 1 || y >= n - 1) return missing
  const i = x | 0,
    j = y | 0,
    k = j * n + i
  const u = x - i,
    v = y - j
  return (
    (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) +
    (a[k + n] * (1 - u) + a[k + n + 1] * u) * v
  )
}

export function wakeLight(g) {
  let horizon, area, columns, cell
  const source = {
    body: false,
    bind(buffer, n, step, region) {
      horizon = buffer
      columns = n
      cell = step
      area = region
    },
    terrain(x, y, z, radius = 0.23) {
      if (!horizon) return 1
      const h = sample(
        horizon,
        columns,
        (x - area.x) / cell - 0.5,
        (z - area.y) / cell - 0.5,
        -1e5,
      )
      return ease(clamp(0.5 + (y - h + 0.32) / (0.8 + radius * 1.47)))
    },
    // Dust close behind a lens picks up its red light. Work in the
    // same tailgate frame as the reflection on the ground, including
    // bank, braking in a slide, and the single lens on a motorcycle.
    tail(x, y, z, radius) {
      const u = g.terrain.sand,
        p = u.uBrakeOrigin.value
      if (p.w < 0.007) return 0
      const dx = x - p.x,
        dy = y - p.y,
        dz = z - p.z
      const range = dx * dx + dy * dy + dz * dz
      if (range > 28) return 0
      const rear = u.uBrakeBack.value,
        side = u.uBrakeSide.value
      const along = dx * rear.x + dy * rear.y + dz * rear.z
      if (along < -0.36) return 0
      const across = Math.abs(dx * side.x + dy * side.y + dz * side.z)
      const d2 = Math.max(0, range + side.w * (side.w - 2 * across))
      const cone = clamp((along + 0.36) * 1.32) * clamp((5 - along) * 0.48)
      return (1.12 * p.w * cone) / (1 + 0.76 * d2 + 0.56 * radius * radius)
    },
    at(x, y, z, radius) {
      let light = source.terrain(x, y, z, radius)
      if (!light) return 0
      const u = g.terrain.sand,
        sun = g.sunDir,
        p = g.renderPos
      const dx = x - p.x,
        dy = y - p.y,
        dz = z - p.z
      if (source.plume?.scale) light *= source.plume.light(dx, dy, dz)
      if (!source.body) return light
      // Only particles behind the cab can lose their direct light.
      const t = -(sun.x * dx + sun.y * dy + sun.z * dz)
      if (t <= 0) return light
      const right = u.uCastU.value,
        up = u.uCastV.value
      const map = u.uBodyMap.value.image,
        n = map.width
      const a = (0.5 + dx * right.x + dy * right.y + dz * right.z) * n - 0.5
      const b = (0.5 + dx * up.x + dy * up.y + dz * up.z) * n - 0.5
      if (a <= 0 || b <= 0 || a >= n - 1 || b >= n - 1) return light
      const softness = clamp(radius * 0.56 + t * 0.014)
      const offset = 0.32 + softness * 4.72
      const m = source.cover ?? map.data
      // Filter by the parcel's extent to soften shadow edges as it expands.
      const broad =
        sample(m, n, a - offset, b, 0) +
        sample(m, n, a + offset, b, 0) +
        sample(m, n, a, b - offset, 0) +
        sample(m, n, a, b + offset, 0)
      const mask = (sample(m, n, a, b, 0) * 2 + broad) / 1530
      return light * (1 - 0.96 * mask * ease(clamp(t / 1.15)))
    },
  }
  return source
}

// The same phase and transmission term in the GL point-sprite and
// WebGPU quad implementations. Orient the bright side toward the sun.
import { glsl } from './glsl.js'
export const wakeSource = `fn wakePigment(q:vec2f,shape:f32,density:f32,shade:vec3f,forwardGlow:f32,sun:vec2f,exposure:f32,tail:f32)->vec3f{
 let offset=q*2.;
 let radius=length(offset);
 let fleck=smoothstep(.24,.78,shape);
 let lightSide=dot(offset,sun);
 let rim=smoothstep(.12,.82,radius+.22*(.45-fleck));
 let lift=.68+.47*shape+q.y*.23;
 let body=1.-density*(.22+.21*fleck);
 let glint=mix(.029,.32,rim)*(.81+.43*fleck);
 let scatter=vec3f(1.26,.778,.41)*glint*forwardGlow;
 let direct=clamp(.78+.53*lightSide+.105*fleck,.226,1.42);
 let sky=vec3f(.27,.322,.39);
 let ochre=mix(vec3f(1.),vec3f(.88,.664,.534),density);
 let key=sky+(vec3f(1.)-sky)*exposure*direct;
 let lamp=vec3f(1.,.046,.013)*tail*(.58+.67*fleck);
 return shade*ochre*mix(1.,lift,density)*key+scatter*exposure*body+lamp;
}`
export const wakeGL = glsl(
  wakeSource,
  ['scatter', 'sky', 'ochre', 'key', 'lamp'],
  ['offset'],
)
