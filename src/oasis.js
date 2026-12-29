import {
  MeshBasicNodeMaterial,
  ShaderMaterial,
  RenderTarget,
  Matrix4,
  Vector3,
  HalfFloatType,
  UnsignedByteType,
} from 'three/webgpu'
import {
  uniform,
  vec2,
  vec3,
  vec4,
  texture,
  positionWorld,
  cameraPosition,
  mix,
} from 'three/tsl'

function poolMaterial(gpu, target, projection, phase, day) {
  if (gpu) {
    const m = new MeshBasicNodeMaterial()
    const p = positionWorld
    const clip = projection.mul(vec4(p, 1))
    const uv = clip.xy.div(clip.w).mul(vec2(0.5, -0.5)).add(0.5)
    const ripple = p.z
      .mul(13)
      .add(phase)
      .add(p.x.mul(6).sin())
      .sin()
      .mul(0.004)
      .add(p.x.mul(33).add(p.z.mul(21)).sub(phase).sin().mul(0.002))
    const reflect = texture(target.texture, uv.add(vec2(ripple, ripple.mul(2))))
    const grazing = cameraPosition.sub(p).normalize().y.abs().oneMinus()
    m.colorNode = mix(
      vec3(0.026, 0.105, 0.09).mul(day),
      reflect.rgb,
      grazing.pow(3).mul(0.65).add(0.27),
    )
    return m
  }
  return new ShaderMaterial({
    uniforms: { projection, phase, day, mirror: { value: target.texture } },
    vertexShader: `varying vec3 p;
      void main(){p=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform mat4 projection;
    varying vec3 p;
    uniform float phase,day;
    uniform sampler2D mirror;
    void main(){
      vec4 clip=projection*vec4(p,1.);
      vec2 uv=clip.xy/clip.w*.5+.5;
      float ripple=sin(p.z*13.+phase+sin(p.x*6.))*.004+sin(p.x*33.+p.z*21.-phase)*.002;
      float grazing=1.-abs(normalize(cameraPosition-p).y);
      vec3 reflected=texture2D(mirror,uv+ripple*vec2(1.,2.)).rgb;
      gl_FragColor=vec4(mix(vec3(.026,.105,.09)*day,reflected,.27+.65*pow(grazing,3.)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
}

// A mirrored camera only sees the sky, shore, palms and vehicle. Keep the
// terrain, water surface and other render passes out of the reflection layer.
export function oasis(g, gpu, phone) {
  const { scene, renderer: r, sky, ridges } = g.rig
  const center = new Vector3(),
    aim = new Vector3(),
    offset = new Vector3()
  const projection = uniform(new Matrix4()),
    phase = uniform(0),
    day = uniform(1)
  const layer = 23,
    enable = (o) => o.layers.enable(layer)
  let region, water, original, eye, material, target, car
  return () => {
    if (region !== g.settings.region) {
      region = g.settings.region
      water = scene.getObjectByName('Oasis pool')
      g.waterline = water ? center : null
      if (water) {
        original = water.material
        water.geometry.computeBoundingBox()
        const bounds = water.geometry.boundingBox
        bounds.getCenter(center)
        center.y = bounds.max.y
        for (const o of water.parent.children)
          if (o !== water) o.traverse(enable)
      }
    }
    if (!water) return
    const c = g.chase.camera
    offset.subVectors(center, c.position)
    c.getWorldDirection(aim)
    const distance = offset.length()
    if (
      distance > 52 ||
      offset.y >= 0 ||
      offset.dot(aim) <
        distance *
          Math.cos(
            ((c.getEffectiveFOV() * Math.PI) / 360) * Math.max(1, c.aspect),
          ) -
          3.5
    ) {
      water.material = original
      return
    }
    if (!target) {
      const size = phone ? 160 : 320
      const type =
        gpu || r.extensions.has('EXT_color_buffer_float')
          ? HalfFloatType
          : UnsignedByteType
      target = new RenderTarget(size, size, { type })
      material = poolMaterial(gpu, target, projection, phase, day)
      eye = c.clone(false)
      eye.layers.set(layer)
      scene.traverse((o) => {
        if (o.isLight) enable(o)
      })
      enable(sky.mesh)
      enable(ridges.mesh)
    }
    if (car !== g.view.root) {
      car = g.view.root
      car.traverse(enable)
    }
    water.material = material
    phase.value = g.terrain.sand.uSandTime.value * 1.5
    day.value = 1 - 0.88 * g.timeOfDay.state.night
    eye.position.copy(c.position)
    eye.position.y = 2 * center.y - eye.position.y
    aim.y *= -1
    eye.up.set(0, 1, 0).applyQuaternion(c.quaternion)
    eye.up.y *= -1
    eye.lookAt(aim.add(eye.position))
    eye.coordinateSystem = c.coordinateSystem
    eye.projectionMatrix.copy(c.projectionMatrix)
    eye.projectionMatrixInverse.copy(c.projectionMatrixInverse)
    eye.updateMatrixWorld()
    projection.value.multiplyMatrices(
      eye.projectionMatrix,
      eye.matrixWorldInverse,
    )
    const previous = r.getRenderTarget(),
      update = r.shadowMap.autoUpdate
    try {
      r.shadowMap.autoUpdate = false
      r.setRenderTarget(target)
      r.render(scene, eye)
    } finally {
      r.setRenderTarget(previous)
      r.shadowMap.autoUpdate = update
    }
  }
}
