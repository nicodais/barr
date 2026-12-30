import { wakeSource } from './wake-light.js'
import { tangent } from './soft-dust.js'
import { mobile, limited } from './performance.js'
import {
  Mesh,
  InstancedBufferGeometry,
  InstancedBufferAttribute,
  PlaneGeometry,
  MeshBasicNodeMaterial,
  DoubleSide,
  DynamicDrawUsage,
  StreamDrawUsage,
  StorageInstancedBufferAttribute,
} from 'three/webgpu'
import {
  Fn,
  instanceIndex,
  storage,
  wgslFn,
  uniform,
  smoothstep,
  attribute,
  texture,
  positionGeometry,
  positionWorld,
  cameraPosition,
  cameraWorldMatrix,
  cameraViewMatrix,
  cameraProjectionMatrix,
  vec2,
  vec3,
  vec4,
  uv,
  dot,
  varying,
  max,
} from 'three/tsl'

const pigmentLight = wgslFn(wakeSource)
const denseWake =
  wgslFn(`fn wheelDust(q:vec2f,s:f32,opacity:f32,density:f32,shade:vec3f,glow:f32,mask:f32)->vec4f {
 let radius=length(q);
 let rim=1.-smoothstep(.065,.49,radius+(.5-s)*.33);
 let fleck=pow(max(1.-radius*2.,0.),1.64);
 let noise=smoothstep(.04,.67,s);
 let volume=mix(fleck,rim*noise,density);
 let fade=mix(mask,1.,(1.-density)*.14);
 let light=mix(1.,.51+.72*s+q.y*.52,density);
 let back=glow*(.07+radius*.64);
 let grain=mix(vec3f(1.),vec3f(.865,.683,.537),density);
 let rgb=shade*grain*light+vec3f(1.16,.69,.35)*back;
 return vec4f(rgb,clamp(volume*opacity*fade,0.,.87));
}`)

// WebGPU does not support programmable point sizes. Expand active particles to
// camera-facing quads, retaining the simulation's per-wheel contact velocities.
function billboards(g, source, kind) {
  const src = source.points
  const attrs = src.geometry.attributes
  const plane = new PlaneGeometry(1, 1),
    geo = new InstancedBufferGeometry().copy(plane)
  const a = new InstancedBufferAttribute(
    new Float32Array(attrs.position.count * 4),
    4,
  ).setUsage(DynamicDrawUsage)
  const b = new InstancedBufferAttribute(
    new Float32Array(attrs.position.count * 4),
    4,
  ).setUsage(DynamicDrawUsage)
  const floor =
    kind === 'wake'
      ? new InstancedBufferAttribute(
          new Float32Array(attrs.position.count * 4),
          4,
        ).setUsage(DynamicDrawUsage)
      : null
  const tail = floor
    ? new InstancedBufferAttribute(
        new Float32Array(attrs.position.count),
        1,
      ).setUsage(DynamicDrawUsage)
    : null
  if (floor) {
    geo.setAttribute('puffFloor', floor)
    geo.setAttribute('tailLight', tail)
  }
  geo.setAttribute('puffOrigin', a)
  geo.setAttribute('puffData', b)
  const center = attribute('puffOrigin', 'vec4'),
    d = attribute('puffData', 'vec4')
  const quad = positionGeometry.xy
  const m = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  m.name = kind
  const distance = center.xyz.distance(cameraPosition)
  const size = center.w.min(distance.mul(0.45))
  const extent = kind === 'wind' ? vec2(1.9, 0.65) : vec2(1.02, 1)
  const offset = cameraWorldMatrix.mul(
    vec4(quad.mul(size).mul(extent), 0, 0),
  ).xyz
  m.positionNode = center.xyz.add(offset)
  const q = uv().sub(0.5)
  const ray = positionWorld.sub(cameraPosition).normalize()
  const cab = uniform(g.renderPos).sub(cameraPosition).normalize()
  const mask = smoothstep(0.107, 0.32, ray.distance(cab)).mul(0.988).add(0.012)
  const day = uniform(1)
  const glow = dot(ray, uniform(g.sunDir))
    .max(0)
    .pow(7)
    .mul(day)
    .mul(smoothstep(0.0, 0.1, uniform(g.sunDir).y))
  const sampler = g.dust.material.uniforms.uNoise.value
  const coord = q.mul(8).add(d.z)
  const noise = (t) => texture(sampler, coord.mul(t / 128)).r
  const fractal = noise(1.05)
    .mul(0.52)
    .add(noise(2.23).mul(0.3))
    .add(noise(4.63).mul(0.18))
  let alpha = d.x.mul(smoothstep(0.74, 3.1, distance))
  if (floor) {
    const plane = attribute('puffFloor', 'vec4')
    const gap = varying(dot(plane.xyz, offset).add(plane.w))
    alpha = alpha.mul(smoothstep(0.005, 0.255, gap))
  }
  const material = src.material
  const pigment = uniform(material.uniforms.uColor.value)
  if (floor) {
    const key = varying(cameraViewMatrix.mul(vec4(uniform(g.sunDir), 0)).xy)
    const volume = denseWake(q, fractal, alpha, d.y, pigment, glow, mask)
    m.fragmentNode = vec4(
      pigmentLight(
        q,
        fractal,
        d.y,
        pigment,
        glow,
        key,
        d.w,
        attribute('tailLight', 'float'),
      ),
      volume.a,
    )
  } else m.fragmentNode = denseWake(q, fractal, alpha, d.y, pigment, glow, mask)
  const mesh = new Mesh(geo, m)
  mesh.frustumCulled = false
  mesh.renderOrder = src.renderOrder
  source.billboard = mesh
  src.visible = false
  g.rig.scene.add(mesh)
  return () => {
    if (g.highlights?.active && kind !== 'wind') {
      mesh.visible = false
      return
    }
    day.value = 1 - g.timeOfDay.state.night
    const pos = attrs.position.array,
      sizes = attrs.aSize.array,
      opacities = attrs.aAlpha.array
    let count = 0
    const end = floor ? source.activeLimit : opacities.length
    for (let i = 0; i < end; i++) {
      if (opacities[i] < 0.002 || sizes[i] <= 0 || pos[i * 3 + 1] < -1000)
        continue
      if (floor) {
        tangent(g.terrain.surface, pos, i, floor, count)
        tail.setX(
          count,
          g.wakeLight.tail(
            pos[3 * i],
            pos[3 * i + 1],
            pos[3 * i + 2],
            sizes[i] * 0.5,
          ),
        )
      }
      a.setXYZW(count, pos[3 * i], pos[3 * i + 1], pos[3 * i + 2], sizes[i])
      const density = attrs.aDense
        ? attrs.aDense.array[i]
        : kind === 'wind'
          ? 0.32
          : 0.68
      b.setXYZW(
        count,
        opacities[i],
        density,
        attrs.aSeed?.array[i] ?? i * 3.17,
        floor
          ? g.wakeLight.at(
              pos[3 * i],
              pos[3 * i + 1],
              pos[3 * i + 2],
              sizes[i] * 0.5,
            )
          : 1,
      )
      count++
    }
    src.visible = false
    mesh.visible = count > 0
    geo.instanceCount = count
    if (count > 0) {
      a.needsUpdate = b.needsUpdate = true
      if (floor) tail.needsUpdate = floor.needsUpdate = true
    }
  }
}

// Both paths integrate exactly the same launch data. The first two columns
// are the centre/opacity and the projected streak axes. Three's WGSL parser
// supports square matrices. The unused constant columns never go to memory.
const flight =
  wgslFn(`fn sandFlight(origin:vec4f,launch:vec4f,ground:vec4f,seconds:f32,camSpeed:vec3f,view:mat4x4f,focal:f32)->mat4x4f{
 let t=clamp(seconds-origin.w,0.,1.66);
 let drag=exp(-.72*t);
 let path=launch.xyz*((1.-drag)/.72)-vec3f(0.,5.55*t*t,0.);
 let eye=(view*vec4f(origin.xyz+path,1.)).xyz;
 let z=-eye.z;
 if(seconds<origin.w||t>1.65||dot(path,ground.xyz)<-.04||z<.45||z>52.){return mat4x4f(vec4f(.0,.0,1.,.0),vec4f(0.),vec4f(0.),vec4f(0.));}
 let vel=launch.xyz*drag-vec3f(0.,11.1*t,0.)-camSpeed;
 let local=(view*vec4f(vel,0.)).xyz;
 let projected=local.xy+local.z*eye.xy/z;
 let speed=max(length(projected),.01);
 let dir=projected/speed;
 let pixel=z/focal;
 let r=clamp(launch.w,.49*pixel,1.39*pixel);
 let streak=min(4.25*pixel,speed*.00195);
 let axes=vec4f(dir*(r+streak),vec2f(-dir.y,dir.x)*r);
 let opacity=smoothstep(.55,2.6,z)*(1.-smoothstep(.95,1.6,t))*min(1.,launch.w/r)*(.96-.39*streak/(r+streak));
 return mat4x4f(vec4f(eye,opacity),axes,vec4f(0.),vec4f(0.));
}`)

// Large rings project each grain once per displayed frame, instead of once
// for every corner. Only new launches cross from the CPU. The two output
// arrays double as vertex buffers, with no readback or second physics clock.
function computeFlight(g, time, speed, focal) {
  const { geometry, mesh } = g.grains
  const r = g.rig.renderer
  const camera = g.chase.camera
  const view = uniform(camera.matrixWorldInverse)
  const capacity = g.grains.starts.count
  function stream(name, field) {
    const data = field ? g.grains[field].array : capacity
    const attr = new StorageInstancedBufferAttribute(data, 4)
    if (field) g.grains[field] = attr.setUsage(StreamDrawUsage)
    geometry.setAttribute(name, attr)
    const node = storage(attr, 'vec4', capacity)
    return field ? node.toReadOnly() : node
  }
  const origin = stream('aStart', 'starts')
  const launch = stream('aThrow', 'launches')
  const ground = stream('aGround', 'grounds')
  const centers = stream('aCenter')
  const spans = stream('aAxes')
  const kernel = Fn(() => {
    const i = instanceIndex
    const data = flight(
      origin.element(i),
      launch.element(i),
      ground.element(i),
      time,
      speed,
      view,
      focal,
    ).toVar()
    centers.element(i).assign(data.element(0))
    spans.element(i).assign(data.element(1))
  })().compute(capacity)
  // Build bindings and pipelines during the loading screen.
  r.compute(kernel, 1)
  return () => {
    const count = geometry.instanceCount
    if (!mesh.visible || count === 0) return
    camera.updateMatrixWorld()
    r.compute(kernel, count)
  }
}

function grains(g) {
  const { mesh, uniforms } = g.grains
  // Three's WebGPU backend unconditionally resends DynamicDrawUsage
  // buffers, including the entire ring while the last grains are falling.
  // Only new emissions change the data.
  for (const name of ['aStart', 'aThrow', 'aGround'])
    mesh.geometry.attributes[name].setUsage(StreamDrawUsage)
  const m = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  const time = uniform(0),
    focal = uniform(480)
  const start = attribute('aStart', 'vec4'),
    launch = attribute('aThrow', 'vec4'),
    ground = attribute('aGround', 'vec4')
  const speed = uniform(uniforms.uCameraSpeed.value)
  // Avoid the extra dispatch on tile GPUs at the everyday phone presets.
  const compute =
    !limited &&
    (!mobile || g.tier === 'high') &&
    g.rig.renderer.backend.device.limits.maxStorageBuffersPerShaderStage >= 5
  const project = compute ? computeFlight(g, time, speed, focal) : null
  g.grains.flight = compute ? 'compute' : 'vertex'
  const data = compute
    ? null
    : flight(
        start,
        launch,
        ground,
        time,
        speed,
        cameraViewMatrix,
        focal,
      ).toVar()
  const local = compute ? attribute('aCenter', 'vec4') : data.element(0)
  const axes = compute ? attribute('aAxes', 'vec4') : data.element(1)
  const travel = axes.xy
    .mul(positionGeometry.x)
    .add(axes.zw.mul(positionGeometry.y))
  m.vertexNode = cameraProjectionMatrix.mul(
    vec4(local.xyz.add(vec3(travel, 0)), 1),
  )
  const q = varying(positionGeometry.xy)
  const alpha = smoothstep(0.22, 1, dot(q, q)).oneMinus().mul(varying(local.w))
  m.fragmentNode = vec4(
    uniform(uniforms.uColor.value)
      .mul(vec3(1.25, 0.855, 0.55))
      .mul(varying(ground.w)),
    alpha,
  )
  mesh.material = m
  return () => {
    time.value = uniforms.uTime.value
    focal.value = Math.max(
      1,
      uniforms.uHeight.value *
        g.chase.camera.projectionMatrix.elements[5] *
        0.5,
    )
    project?.()
  }
}
function tracks(g) {
  const m = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  })
  m.forceSinglePass = true
  const t = attribute('aTrack', 'vec2'),
    start = attribute('aAlpha', 'float')
  const clock = uniform(0).onRenderUpdate(() => g.tracks.trailClock.value)
  const age = clock.sub(start).div(210).clamp(0, 1)
  const a = age.mul(age).mul(age).oneMinus().mul(0.4)
  const tire = t.x.sub(0.5).abs()
  const envelope = smoothstep(0.34, 0.5, tire).oneMinus()
  const tread = smoothstep(0.25, 0.45, t.y.mul(50).add(tire.mul(8)).sin())
  const area = uniform(g.terrain.sand.uPatchArea.value),
    delta = positionWorld.xz.sub(area.xy).abs()
  const fade = smoothstep(9, area.z, max(delta.x, delta.y)).mul(0.94).add(0.06)
  m.colorNode = vec3(0.097, 0.044, 0.025)
  m.opacityNode = a.mul(envelope).mul(tread.mul(0.32).add(0.55)).mul(fade)
  g.tracks.mesh.material = m
  const contact = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  contact.colorNode = vec3(0.021, 0.012, 0.009)
  contact.opacityNode = smoothstep(0.1, 0.53, uv().sub(0.5).length())
    .oneMinus()
    .mul(
      uniform(0).onRenderUpdate(
        () => g.contactShadow.material.uniforms.uOpacity.value,
      ),
    )
  g.contactShadow.mesh.material = contact
  // The ground basis uses forward × normal for its right vector, so its
  // determinant is negative on every landing. WebGPU keys the pipeline
  // on winding. Match that first contact while the quad is still clear
  // to avoid recompiling it as the suspension settles on the grid.
  if (g.contactShadow.strength === 0) {
    const mesh = g.contactShadow.mesh
    mesh.matrix.makeScale(-1, 1, 1)
    mesh.matrixWorldNeedsUpdate = true
  }
}
export function sandFX(g) {
  const fx = [
    billboards(g, g.dust, 'wake'),
    billboards(g, g.plumes, 'wind'),
    grains(g),
  ]
  tracks(g)
  return () => {
    for (const f of fx) f()
  }
}
