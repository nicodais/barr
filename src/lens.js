import { prepareScenery } from './grid-start.js'
import { glsl } from './glsl.js'
import { groundFlow, flowSource, flowGL } from './ground-flow.js'
import { contour, resolve, contourGL, clarity } from './contours.js'
import {
  RenderTarget,
  HalfFloatType,
  PostProcessing,
  Vector2,
  Vector3,
  Vector4,
} from 'three/webgpu'
import {
  Fn,
  If,
  wgslFn,
  uniform,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
  mix,
  smoothstep,
} from 'three/tsl'

// Project the body into the actual chase view. Keep the tailgate and
// horizon readable, including in portrait framing and during a slide.
export function shutter(g, topDown) {
  const point = new Vector3(),
    focus = new Vector4()
  return () => {
    const c = g.chase.camera
    c.updateMatrixWorld()
    if (g.onboard) return focus.set(0.5, topDown ? 0.97 : 0.03, 0.63, 0.25)
    // Project the corners using the real suspension attitude and camera.
    // An ellipse estimated from steering angle smears the hooks on a
    // landing, especially with a short chase lens or a near-side wheel.
    const body = g.settings?.vehicle?.body
    const bike = body === 'moto',
      small = body === 'buggy'
    const half = bike ? 0.53 : small ? 1.06 : 1.139
    const reach = bike ? 1.32 : small ? 1.93 : 2.56
    const height = bike ? 1.42 : small ? 1.08 : 1.25
    let left = Infinity,
      right = -Infinity,
      bottom = Infinity,
      top = -Infinity
    for (let i = 0; i < 8; i++) {
      point
        .set(
          i & 1 ? half : -half,
          i & 2 ? height : -1.21,
          i & 4 ? reach : -reach,
        )
        .applyQuaternion(g.renderQuat)
        .add(g.renderPos)
        .applyMatrix4(c.matrixWorldInverse)
      // Near-plane cut. Hold the blur until the chase arm clears the shell.
      if (point.z >= -0.12) return focus.set(0.5, 0.5, 1, 1)
      point.applyMatrix4(c.projectionMatrix)
      left = Math.min(left, point.x)
      right = Math.max(right, point.x)
      bottom = Math.min(bottom, point.y)
      top = Math.max(top, point.y)
    }
    focus.set(
      0.5 + (left + right) * 0.25,
      0.5 + (bottom + top) * (topDown ? -0.25 : 0.25),
      (right - left) * 0.266,
      (top - bottom) * 0.266,
    )
    return focus
  }
}
export function shutterAmount(g, phone) {
  const speed = Math.abs(g.vehicle.telemetry.speedKph)
  if (
    g.photo.active ||
    g.choosing ||
    g.paused ||
    g.chase.reducedMotion ||
    !g.view.root.visible ||
    g.extreme.destroyed
  )
    return 0
  const motion = Math.min(1, Math.max(0, (speed - 32) / 110))
  return motion * (phone ? 0.022 : 0.034)
}
// Use the existing photo target on WebGL 2. It already owns the game's
// single tone-map pass. Never allocate a second colour or velocity buffer.
// A thin layer just above the horizon refracts light in the hot hours.
// Modulate the existing image taps, with no new framebuffers. Keep heat
// off the vehicle and conserve the full image when reduced motion is on.
const refractAir = `fn airBand(st:vec2f,p:vec4f,f:vec4f)->vec2f{
 let d=st.y-p.y;
 let local=(st-f.xy)/max(f.zw,vec2f(.015));
 let edge=(1.-smoothstep(.006,.097,abs(d)))*smoothstep(1.4,2.8,dot(local,local));
 let wave=sin(360.*d+st.x*64.+p.x*1.7)+.56*sin(st.x*196.-p.x*2.43+d*143.);
 return st+vec2f(0.,wave*edge*p.z);
}`
const airGL = glsl(refractAir, [], ['local'])
function climate(g, sign) {
  const wind = new Vector4(0, 0.5, 0, 1)
  let now = 0,
    exposure = 1
  return () => {
    const t = performance.now() * 0.001,
      dt = Math.min(0.07, t - now)
    now = t
    const c = g.chase.camera,
      e = c.matrixWorld.elements,
      m = c.projectionMatrix.elements
    const horizon =
      0.5 + sign * 0.5 * ((m[5] * e[9]) / Math.max(0.1, e[5]) - m[9])
    const sun = Math.max(0, Math.min(1, ((g.sunDir?.y || 0) - 0.24) * 2.6))
    const off =
      g.chase.reducedMotion || g.photo.active || g.paused || g.choosing
    const sky = Math.max(-0.5, Math.min(0.5, e[9]))
    const ev = 1 + sun * sky * 0.18
    exposure += (ev - exposure) * (1 - Math.exp(-dt * 3))
    return wind.set(
      t % 628.31853,
      horizon,
      off
        ? 0
        : sign * sun * (g.settings?.region === 'liwa' ? 0.00178 : 0.00136),
      off ? 1 : exposure,
    )
  }
}
export function compatLens(g, phone) {
  const p = g.photo,
    r = g.rig.renderer,
    focus = shutter(g, false)
  const gl = r.getContext()
  const hdr = !!gl.getExtension('EXT_color_buffer_float')
  const u = p.material.uniforms
  if (!hdr)
    return () =>
      p.active
        ? p.render(r, g.rig.scene, g.chase.camera)
        : r.render(g.rig.scene, g.chase.camera)
  p.target.samples = 0
  const flow = groundFlow(g, false)
  const air = climate(g, 1)
  u.uAir = { value: air() }
  u.uTravel = { value: flow.velocity }
  u.uSlope = { value: flow.plane }
  u.uRatio = { value: 1 }
  u.uFocus = { value: new Vector4() }
  u.uPixel = { value: new Vector2() }
  p.material.fragmentShader =
    contourGL +
    '\n' +
    airGL +
    '\n' +
    flowGL +
    '\nuniform vec4 uFocus, uAir; uniform vec3 uTravel, uSlope; uniform float uRatio; uniform vec2 uPixel;\n' +
    p.material.fragmentShader.replace(
      'gl_FragColor = texture2D(uScene, vUv);',
      `
    vec2 st=airBand(vUv,uAir,uFocus);
    vec2 path=groundPath(st,uSlope,uTravel,uFocus,uRatio);
    float blur=length(path*vec2(uRatio,1.));
    vec3 src=texture2D(uScene,st).rgb;
    vec3 color=src;
    vec3 sum;
    ${
      phone
        ? `if(blur>=.006){
      // At full shutter weight the silhouette filter contributes zero.
      // The four path samples also give the highlights their motion.
      sum=(textureLod(uScene,st-path*.5,0.).rgb+textureLod(uScene,st+path*.5,0.).rgb+
        textureLod(uScene,st+path,0.).rgb+textureLod(uScene,st-path,0.).rgb)*.25;
      color=(src+sum*2.)/3.;
    }else`
        : ''
    }{
    if(blur>.0003){
      color=(src*2.+texture2D(uScene,st-path*.5).rgb+texture2D(uScene,st+path*.5).rgb+
        texture2D(uScene,st+path).rgb+texture2D(uScene,st-path).rgb)/6.;
    }
    vec3 nw=texture2D(uScene,st-uPixel).rgb;
    vec3 se=texture2D(uScene,st+uPixel).rgb;
    vec3 ne=texture2D(uScene,st+vec2(uPixel.x,-uPixel.y)).rgb;
    vec3 sw=texture2D(uScene,st+vec2(-uPixel.x,uPixel.y)).rgb;
    sum=(nw+se+ne+sw)*.25;
    vec4 line=contour(nw,se,ne,sw,src);
    if(line.w>.046 && blur<.006){
      vec2 offset=line.xy*uPixel;
      vec3 p=textureLod(uScene,st+offset,0.).rgb;
      vec3 q=textureLod(uScene,st-offset,0.).rgb;
      vec3 smoothed=resolveContour(src,sum,p,q,line);
      color=mix(color,smoothed,1.-smoothstep(.0004,.006,blur));
    }
    color=clarity(color,src,sum,blur);
    }
    color+=min(max(sum-1.08,vec3(0.)),vec3(3.))*vec3(.064,.056,.041);
    float lum=dot(color,vec3(.2126,.7152,.0722));
    float shadows=1.-smoothstep(.024,.32,lum);
    color=mix(color,vec3(lum),.048)*mix(vec3(.875,.965,1.118),vec3(1.035,1.006,.955),1.-shadows);
    gl_FragColor=vec4(max(vec3(0.),color*uAir.w+shadows*vec3(.003,.004,.005)),1.);
 `,
    )
  return () => {
    const { width, height } = r.domElement
    p.target.setSize(width, height)
    u.uAir.value = air()
    u.uPixel.value.set(0.925 / width, 0.925 / height)
    u.uFocus.value.copy(focus())
    u.uRatio.value = width / height
    flow.update(shutterAmount(g, phone))
    if (p.active) return p.render(r, g.rig.scene, g.chase.camera)
    u.uFilter.value = 0
    u.uVignette.value = 0.205
    try {
      r.setRenderTarget(p.target)
      r.render(g.rig.scene, g.chase.camera)
    } finally {
      r.setRenderTarget(null)
    }
    r.render(p.quadScene, p.quadCamera)
  }
}
// Work in linear HDR until the final renderer pass. The exposure curve and
// sRGB transfer are applied once, also when a still is saved in photo mode.
const develop =
  wgslFn(`fn develop(col:vec3f,bloom:vec3f,st:vec2f,grain:f32,grade:f32,falloff:f32)->vec3f{
 var c=max(col+min(bloom,vec3f(3.))*vec3f(.071,.059,.044),vec3f(.0));
 let radius=distance(st,vec2f(.5));
 let shade=dot(c,vec3f(.2126,.7152,.0722));
 let lift=1.-smoothstep(.024,.32,shade);
 c=mix(c,vec3f(shade),.058);
 c=c*mix(vec3f(.875,.965,1.118),vec3f(1.035,1.006,.955),1.-lift);
 c+=vec3f(.003,.004,.005)*lift;
 if(grade==1.){c=c*vec3f(1.23,1.025,.827)+vec3f(.012,.004,.0);}
 if(grade==2.){c=mix(c,vec3f(shade),.21)*.8+vec3f(.021,.016,.017);}
 if(grade==3.){c=c*vec3f(.81,1.04,1.19);}
 if(grade==4.){c=vec3f(max(.0,1.08*shade-.006));}
 let noise=fract(52.982*fract(dot(st*vec2f(1320.,787.)+grain,vec2f(.06711056,.00583715))));
 let vig=1.-smoothstep(.225,.80,radius)*falloff;
 return max(c*vig*(1.+.017*(noise-.5)),vec3f(0.));
}`)
export function lens(g, phone) {
  const r = g.rig.renderer,
    canvas = r.domElement
  const rt = new RenderTarget(1, 1, {
    type: HalfFloatType,
    samples: 0,
  })
  const image = texture(rt.texture)
  const flow = groundFlow(g, true)
  const travel = uniform(flow.velocity),
    slope = uniform(flow.plane),
    ratio = uniform(1),
    fall = uniform(0.38),
    mode = uniform(0),
    seed = uniform(0),
    pixel = uniform(new Vector2())
  const updateFocus = shutter(g, true)
  const focus = uniform(new Vector4())
  const weather = climate(g, -1),
    air = uniform(weather())
  const st = wgslFn(refractAir)(uv(), air, focus).toVar()
  const size = wgslFn(flowSource)(st, slope, travel, focus, ratio).toVar()
  const get = (q) => image.sample(q.clamp(0.0001, 0.9999)).level(0).rgb
  const sample = get(st).toVar()
  let color = sample
  // Unroll the desktop shutter only. On the phone path the samples
  // below are shared between motion integration and edge reconstruction.
  const taps = phone ? 1 : 7
  for (let i = 1; i < taps; i++)
    color = color.add(
      get(
        st.add(
          size.mul(((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 2) / (taps - 1)),
        ),
      ),
    )
  color = color.div(taps)
  // Reconstruct silhouette edges using the highlight samples on both
  // backends. A multisampled HDR colour/depth pair can dwarf the scene.
  const neighbors = [vec2(-1, -1), vec2(1, 1), vec2(1, -1), vec2(-1, 1)].map(
    (offset) => get(st.add(pixel.mul(offset))),
  )
  const average = (nodes) => nodes.reduce((a, b) => a.add(b)).mul(0.25)
  const light = average(neighbors.map((t) => t.sub(1.05).max(0)))
  const blur = size.mul(vec2(ratio, 1)).length().toVar()
  const blend = smoothstep(0.0004, 0.006, blur)
  const mean = average(neighbors).toVar()
  if (phone) {
    const axis = wgslFn(contour)(...neighbors, sample)
    // Most of the sky and the entire protected car are stationary.
    // Skip the two long shutter taps there. Flat areas do not need
    // the two cross-edge taps either. No second post-process target.
    color = Fn(() => {
      const result = vec3(sample).toVar()
      If(blur.greaterThan(0.0004).or(axis.w.greaterThan(0.046)), () => {
        const shift = mix(axis.xy.mul(pixel), size.mul(0.5), blend)
        const p = get(st.add(shift)).toVar(),
          q = get(st.sub(shift)).toVar()
        result.assign(wgslFn(resolve)(sample, mean, p, q, axis))
        If(blur.greaterThan(0.0004), () => {
          const motion = sample
            .mul(2)
            .add(p)
            .add(q)
            .add(get(st.add(size)))
            .add(get(st.sub(size)))
            .div(6)
          result.assign(mix(result, motion, blend))
        })
      })
      return result
    })()
  } else {
    // Sample across the edge at rest, along the projected motion at speed.
    const axis = wgslFn(contour)(...neighbors, sample).toVar()
    const shift = mix(axis.xy.mul(pixel), size.mul(0.5), blend)
    const p = get(st.add(shift)),
      q = get(st.sub(shift))
    const result = wgslFn(resolve)(sample, mean, p, q, axis)
    color = mix(result, color, blend)
  }
  color = wgslFn(clarity)(color, sample, mean, blur)
  const developed = vec4(
    develop(color.mul(air.w), light, st, seed, mode, fall),
    1,
  )
  // Apply ACES and the output colour transform in this same pass. A plain
  // QuadMesh would ask Three to allocate another full-size HDR target.
  const output = new PostProcessing(r, developed)
  let opening = true

  function present() {
    const photo = g.photo.active,
      c = g.chase.camera

    air.value = weather()
    focus.value.copy(updateFocus())

    try {
      rt.setSize(canvas.width, canvas.height)
      const radius = 0.925
      pixel.value.set(radius / canvas.width, radius / canvas.height)
      ratio.value = canvas.width / canvas.height
      flow.update(shutterAmount(g, phone))
      fall.value = photo ? g.photo.vignette : 0.244
      seed.value = 0
      mode.value = photo
        ? ['none', 'golden', 'faded', 'cool', 'noir'].indexOf(g.photo.filter)
        : 0
      r.setRenderTarget(rt)
      if (opening) {
        opening = false
        startView(c)
      } else r.render(g.rig.scene, c)
    } finally {
      r.setRenderTarget(null)
    }
    output.render()
  }
  // Include the empty tyre and spray buffers in the hidden opening frame.
  // Contact opacity starts at zero until the wheels settle on the grid.
  // A separate compile scene would have a different lighting cache key.
  function startView(camera) {
    const effects = [
      g.grains.mesh,
      g.tracks.mesh,
      g.contactShadow.mesh,
      g.dust.billboard,
      g.plumes.billboard,
      g.sandSpray.mesh,
      g.sandSpray.skips,
    ]
    const before = effects.map((m) => [m.visible, m.frustumCulled])
    try {
      for (const mesh of effects) {
        mesh.visible = true
        mesh.frustumCulled = false
      }
      const draw = () => r.render(g.rig.scene, camera)
      if (phone) prepareScenery(g, draw)
      else draw()
    } finally {
      effects.forEach((m, i) => {
        m.visible = before[i][0]
        m.frustumCulled = before[i][1]
      })
    }
  }
  return present
}
