import {
  MeshBasicNodeMaterial,
  ShaderMaterial,
  RenderTarget,
  Frustum,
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
  smoothstep,
} from 'three/tsl'
import {
  basinX,
  basinZ,
  radius,
  inletX,
  channelStart,
  channelEnd,
  halfWidth,
} from './garden-layout.js'

// Conservative support of the horizontal disk and the long, narrow
// runnel against each frustum plane. Reject them independently. A single
// sphere wrapped around both often survives even when neither is visible.
export function seesWater(volume, center) {
  let bowl = true,
    run = true
  const dx = inletX - basinX,
    dz = (channelEnd + channelStart) / 2 - basinZ
  for (const plane of volume.planes) {
    const { x, z } = plane.normal
    const d = plane.distanceToPoint(center) + 0.005
    if (d < 0 && d * d > radius * radius * (x * x + z * z)) bowl = false
    if (
      d +
        x * dx +
        z * dz +
        Math.abs(x) * halfWidth +
        (Math.abs(z) * (channelEnd - channelStart)) / 2 <
      0
    )
      run = false
    if (!bowl && !run) return false
  }
  return true
}

function poolMaterial(gpu, target, projection, phase, day, basin) {
  if (gpu) {
    const m = new MeshBasicNodeMaterial()
    const p = positionWorld
    const clip = projection.mul(vec4(p, 1))
    const uv = clip.xy.div(clip.w).mul(vec2(0.5, -0.5)).add(0.5)
    const q = p.xz.sub(basin.xz)
    const a = q.y.mul(13).add(phase).add(q.x.mul(6).sin()).sin()
    const b = q.x.mul(33).add(q.y.mul(21)).sub(phase).sin()
    const ripple = a.mul(0.0028).add(b.mul(0.0014))
    const reflect = texture(
      target.texture,
      uv.add(vec2(ripple, ripple.mul(-2))),
    )
    const bank = smoothstep(1.52, 2.94, q.length().add(a.mul(0.081)))
    const bed = mix(vec3(0.022, 0.094, 0.079), vec3(0.146, 0.157, 0.071), bank)
      .mul(day)
      .mul(a.mul(b).mul(0.19).add(1))
    const grazing = cameraPosition.sub(p).normalize().y.abs().oneMinus()
    m.colorNode = mix(bed, reflect.rgb, grazing.pow(3).mul(0.65).add(0.27))
    return m
  }
  return new ShaderMaterial({
    uniforms: {
      projection,
      phase,
      day,
      basin,
      mirror: { value: target.texture },
    },
    vertexShader: `varying vec3 p;
      void main(){p=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform mat4 projection;
    varying vec3 p;
    uniform float phase,day;
    uniform vec3 basin;
    uniform sampler2D mirror;
    void main(){
      vec4 clip=projection*vec4(p,1.);
      vec2 uv=clip.xy/clip.w*.5+.5;
      vec2 q=p.xz-basin.xz;
      float a=sin(q.y*13.+phase+sin(q.x*6.));
      float b=sin(q.x*33.+q.y*21.-phase);
      float ripple=a*.0028+b*.0014;
      float bank=smoothstep(1.52,2.94,length(q)+a*.081);
      vec3 bed=mix(vec3(.022,.094,.079),vec3(.146,.157,.071),bank)*day*(1.+a*b*.19);
      float grazing=1.-abs(normalize(cameraPosition-p).y);
      vec3 reflected=texture2D(mirror,uv+ripple*vec2(1.,2.)).rgb;
      gl_FragColor=vec4(mix(bed,reflected,.27+.65*pow(grazing,3.)),1.);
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
    volume = new Frustum(),
    clip = new Matrix4()
  const projection = uniform(new Matrix4()),
    phase = uniform(0),
    day = uniform(1)
  const layer = 23,
    enable = (o) => o.layers.enable(layer)
  let region, props, water, original, eye, material, target, car
  // Resolve the banks before the first cover cells are cached, including
  // when the frame pacer skips rendering at a region change.
  function sync() {
    if (region !== g.settings.region || props !== g.worldProps) {
      if (water) water.material = original
      region = g.settings.region
      props = g.worldProps
      water = scene.getObjectByName('Oasis pool')
      g.waterline = water ? center : null
      if (water) {
        original = water.material
        if (water.userData.basin) center.fromArray(water.userData.basin)
        else {
          water.geometry.computeBoundingBox()
          water.geometry.boundingBox.getCenter(center)
        }
        for (const o of water.parent.children)
          if (o !== water) o.traverse(enable)
      }
    }
  }
  function reflect() {
    sync()
    if (!water) return
    const c = g.chase.camera
    if (
      center.distanceToSquared(c.position) > 52 * 52 ||
      center.y >= c.position.y
    ) {
      water.material = original
      return
    }
    c.getWorldDirection(aim)
    clip.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    volume.setFromProjectionMatrix(clip, c.coordinateSystem)
    if (!seesWater(volume, center)) {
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
      material = poolMaterial(
        gpu,
        target,
        projection,
        phase,
        day,
        uniform(center),
      )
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
  // Return the borrowed reflection material before the region releases its
  // own assets. A forced reload may reuse both the region id and root group.
  g.releasePool = () => {
    if (water) water.material = original
    water = original = props = region = null
    g.waterline = null
  }
  reflect.sync = sync
  return reflect
}
