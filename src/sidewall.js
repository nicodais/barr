import { Vector2, Vector3, Vector4, Quaternion } from 'three/webgpu'
import { tyreLoad } from './treads.js'

// A tyre rotates beneath a contact patch which stays aligned with the sand.
// q.yz is the support normal in the spinning tyre's plane. The shoulder
// bulges above the floor, the bead and the rigid rim must never stretch.
export const squashGPU = `fn flexTyre(p:vec3f,q:vec4f)->vec3f {
 let d=dot(p.yz,q.yz)+.4245;
 let band=1.-smoothstep(.018,.14,d);
 let skin=smoothstep(0.,.104,abs(p.x));
 let bulge=(.32+.41*smoothstep(.004,.052,d))*skin*sign(p.x);
 let push=(bulge+q.x)*q.w*band;
 let lift=min(q.w,max(0.,q.w-.86*d));
 return p+vec3f(push,q.yz*lift);
}`
export function tyreMaterial(old, uniform, index = 0, film = null) {
  const next = old.clone()
  next.compression = uniform
  next.wheelIndex = index
  next.deposits = new Vector2()
  next.customProgramCacheKey = () => 'flex-tyre-v2'
  next.onBeforeCompile = (program) => {
    program.uniforms.uWall = { value: uniform }
    if (film) {
      program.uniforms.uWallFilm = { value: next.deposits }
      program.fragmentShader =
        'uniform vec2 uWallFilm; varying vec2 vRubber;\n' +
        program.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.218,.108,.045),min(.81,dot(vRubber,vec2(.042+.274*uWallFilm.x,.698*uWallFilm.y))));`,
        )
    }
    program.vertexShader =
      'uniform vec4 uWall; attribute vec2 rubberMask; varying vec2 vRubber;\n' +
      program.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
   vRubber=rubberMask;
   vec4 q=uWall;
   float d=dot(position.yz,q.yz)+.4245;
   float band=1.-smoothstep(.018,.14,d);
   float skin=smoothstep(0.,.104,abs(position.x));
   float bulge=(.32+.41*smoothstep(.004,.052,d))*skin*sign(position.x);
   float push=(bulge+q.x)*q.w*band;
   float lift=min(q.w,max(0.,q.w-.86*d));
   transformed+=vec3(push,q.yz*lift);`,
      )
  }
  return next
}
export function wallTravel(w, psi) {
  if (!w || w.press <= 0) return 0
  const depth =
    (0.021 - 0.007 * tyreLoad(psi)) *
    (1 + 0.16 * w.bank) *
    Math.min(1.68, w.press)
  return Math.min(0.044, depth)
}

export function sidewalls(g) {
  const normal = new Vector3(),
    orientation = new Quaternion()
  let last
  function fit(view) {
    if (view.wheels.length !== 4) return
    const tyres = view.wheels.map((m, i) => {
      const o = m.userData.spin.children[0]
      const cert = new Vector4(0, 1, 0, 0)
      o.material = tyreMaterial(o.material, cert, i, g.sandFilm)
      return o.material
    })
    const release = view.dispose.bind(view),
      update = view.update.bind(view)
    view.dispose = () => {
      for (const m of tyres) m.dispose()
      release()
    }
    function apply(wheels) {
      const soil = g.vehicle.soil,
        replay = g.highlights?.state
      for (let i = 0; i < 4; i++) {
        const w = wheels[i],
          p = replay?.wheels[i] || soil?.wheels[i],
          q = tyres[i].compression
        tyres[i].deposits.set(
          g.sandFilm?.getComponent(i) || 0,
          g.choosing ? 0 : p?.fill || 0,
        )
        if (
          !w?.contact ||
          !p ||
          (g.highlights?.active && !replay) ||
          g.choosing
        ) {
          q.set(0, 1, 0, 0)
          continue
        }
        const mount = view.wheels[i],
          spin = mount.userData.spin
        normal.set(w.normalX, w.normalY, w.normalZ)
        orientation
          .copy(view.root.quaternion)
          .multiply(mount.quaternion)
          .invert()
        normal.applyQuaternion(orientation)
        // Do not pull the hub into the body during an impact or a rollover.
        const delta =
          wallTravel(p, replay?.psi ?? g.psi) *
          Math.max(0, Math.min(1, normal.y * 1.26))
        mount.position.y -= delta
        normal.x = 0
        normal
          .normalize()
          .applyQuaternion(orientation.copy(spin.quaternion).invert())
        q.set(
          -0.46 * p.shear * p.bank,
          normal.y,
          normal.z,
          delta / spin.scale.y,
        )
      }
    }
    view.update = (wheels, speed) => {
      update(wheels, speed)
      apply(wheels)
    }
    apply(g.vehicle.wheels)
  }
  return () => {
    if (last === g.view) return
    last = g.view
    fit(last)
  }
}
