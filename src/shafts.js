import {
  Mesh,
  MeshBasicNodeMaterial,
  ShaderMaterial,
  Vector3,
  CylinderGeometry,
  AdditiveBlending,
} from 'three/webgpu'
import { wgslFn, positionGeometry, uniform, vec4, vec3 } from 'three/tsl'

// Integrate single scattering between the front and exit of each headlamp
// frustum. The ray and density are in lamp space. Shortening the frustum
// at the first sand intersection prevents light shining through dune faces.
function integral(gpu) {
  const f = gpu ? 'f32' : 'float',
    v = gpu ? 'vec3f' : 'vec3'
  const start = gpu
    ? 'fn beam(p:vec3f,eye:vec3f,reach:f32)->f32'
    : 'float beam(vec3 p,vec3 eye,float reach)'
  const scalar = gpu ? 'let' : f,
    vector = gpu ? 'let' : v
  return (
    start +
    `{
   ${vector} ray=normalize(p-eye);
   ${scalar} r=.18+.29*p.z;
   ${scalar} D=dot(ray.xy,ray.xy)-.0841*ray.z*ray.z;
   ${scalar} B=dot(p.xy,ray.xy)-r*.29*ray.z;
   ${scalar} C=dot(p.xy,p.xy)-r*r;
   ${scalar} discriminant=max(.0,B*B-D*C);
   ${gpu ? 'var' : f} span=32.;
   if(abs(ray.z)>.00001){
      span=max(-p.z/ray.z,(reach-p.z)/ray.z);
   }
   if(abs(D)>.00001){
      ${scalar} exitT=(-B+sqrt(discriminant))/D;
      if(exitT>.0001){span=min(span,exitT);}
   }
   ${scalar} stepSize=clamp(span,0.,32.)/8.;
   ${gpu ? 'var' : f} strength=0.;
   for(${gpu ? 'var i=0' : 'int i=0'};i<8;i++){
      ${vector} q=p+ray*((${f}(i)+.5)*stepSize);
      ${scalar} radius=.18+.29*q.z;
      ${scalar} d=(q.x*q.x+3.8*q.y*q.y)/max(.0001,radius*radius);
      ${scalar} extinction=(1.-smoothstep(reach*.48,reach,q.z))*smoothstep(0.,.22,q.z);
      strength+=extinction*(1.-smoothstep(.02,.97,d))/(1.+q.z*.48+q.z*q.z*.025);
   }
   return strength*stepSize*(.28+.24*max(0.,-ray.z));
 } `
  )
}
export function headlights(g, gpu) {
  const { lights, group } = g.headlights
  const axis = new Vector3(0, 0, 1),
    dir = new Vector3(),
    sample = new Vector3()
  const body = new CylinderGeometry(0.18 + 0.29 * 32, 0.18, 32, 18)
    .rotateX(Math.PI / 2)
    .translate(0, 0, 16)
  const volume = gpu ? wgslFn(integral(true)) : null
  const pair = lights.map((light) => {
    const eye = uniform(new Vector3()),
      reach = uniform(24),
      strength = uniform(0)
    const options = {
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    }
    let material
    if (gpu) {
      material = new MeshBasicNodeMaterial(options)
      material.fragmentNode = vec4(
        vec3(1, 0.806, 0.532),
        volume(positionGeometry, eye, reach).mul(strength),
      )
    } else {
      material = new ShaderMaterial({
        ...options,
        uniforms: { eye, reach, strength },
        vertexShader:
          'varying vec3 beamPos; void main(){beamPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec3 beamPos; uniform vec3 eye; uniform float reach,strength;
          ${integral(false)}
          void main(){
            gl_FragColor=vec4(1.,.806,.532,beam(beamPos,eye,reach)*strength);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      })
    }
    const mesh = new Mesh(body, material)
    mesh.name = 'Suspended dust in headlamp'
    mesh.visible = false
    mesh.renderOrder = 10
    group.add(mesh)
    return { mesh, light, eye, reach, strength }
  })
  return () => {
    const sun = g.sunDir,
      head = g.headlights
    const twilight = Math.max(0, Math.min(1, (0.085 - sun.y) * 6.5))
    if (!g.extreme.destroyed && sun.y > -0.2)
      head.setNight(Math.max(g.timeOfDay.state.night, twilight * 0.21))
    for (const { light, mesh, eye, reach, strength } of pair) {
      mesh.visible =
        head.intensity > 0.042 && !g.extreme.destroyed && g.view.root.visible
      if (!mesh.visible) continue
      // A longer, tighter beam for the driving line. The atmospheric
      // cone is still clipped by terrain, including convex dune crests.
      const night = Math.min(
        1,
        Math.max(0, (g.timeOfDay.state.night - 0.25) * 1.9),
      )
      light.target.position.y = -3.4 + 2.09 * night
      light.intensity = head.intensity * (26 + 30 * night)
      light.angle = 0.62 - 0.247 * night
      light.penumbra = 0.75 - 0.16 * night
      light.color.setRGB(1, 0.765 + 0.071 * night, 0.485 + 0.17 * night)
      dir.copy(light.target.position).sub(light.position).normalize()
      mesh.position.copy(light.position)
      mesh.quaternion.setFromUnitVectors(axis, dir)
      mesh.updateWorldMatrix(true, false)
      mesh.worldToLocal(eye.value.copy(g.chase.camera.position))
      let len = 32
      for (let z = 1; z <= 32; z += 2) {
        sample.set(0, 0, z).applyMatrix4(mesh.matrixWorld)
        if (sample.y < g.groundAt(sample.x, sample.z) - 0.06 * z) {
          len = Math.max(3, z)
          break
        }
      }
      reach.value = len
      strength.value =
        head.intensity *
        (0.078 +
          0.08 * Math.min(1, g.timeOfDay.state.haze) +
          0.072 * g.weather.intensity)
    }
  }
}
