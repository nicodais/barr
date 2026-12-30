import { mobile, limited } from './performance.js'
import { nativeSand } from './native-sand.js'
import { packSand, packedMaps } from './sand-channels.js'
import { cutLight } from './cut-light.js'
import { transmission } from './plume.js'
import {
  waves,
  sandDomain,
  sheetDomain,
  sheetLift,
  sandSort,
  grains,
  mineralColor,
  chassisShade,
  footprintShade,
  brakeReflection,
  wornLane,
  lightThroughSand,
  looseSandF90,
} from './surfaces.js'
import { MeshPhysicalNodeMaterial, PhysicalLightingModel } from 'three/webgpu'
import {
  BRDF_GGX,
  BRDF_Lambert,
  diffuseColor,
  normalView,
  roughness,
  specularColor,
  Fn,
  If,
  wgslFn,
  texture,
  uniform,
  positionGeometry,
  positionWorld,
  normalWorldGeometry,
  vertexColor,
  cameraPosition,
  cameraViewMatrix,
  vec2,
  vec3,
  vec4,
  float,
  mix,
  smoothstep,
  abs,
  max,
  dot,
  step,
} from 'three/tsl'

// Three r183 uses unit grazing reflectance for direct light, even on a
// low-specular dielectric. It turns a sunlit row of sand into a mirror.
// Use single-scatter GGX with the grain response on both ground layers.
// This also skips two DFG lookups per direct light. The sky, ambient
// occlusion and image-based lighting keep the physical material model.
class SandLighting extends PhysicalLightingModel {
  direct({ lightDirection, lightColor, reflectedLight }) {
    const irradiance = dot(normalView, lightDirection)
      .clamp()
      .mul(lightColor)
      .toVar()
    // Sand has zero metalness everywhere, including the compressed bed.
    const diffuse = BRDF_Lambert({ diffuseColor: diffuseColor.rgb })
    const reflection = BRDF_GGX({
      lightDirection,
      f0: specularColor,
      f90: looseSandF90,
      roughness,
    })
    reflectedLight.directDiffuse.addAssign(irradiance.mul(diffuse))
    reflectedLight.directSpecular.addAssign(irradiance.mul(reflection))
  }
}

// Domain warping keeps long dunes, secondary ribs and the fine wind-driven ripples on different scales.
// The same field controls pigmentation and the slope of the lit surface.
const shadeCut = wgslFn(cutLight)
const extinction = wgslFn(transmission)
const sorting = wgslFn(sandSort)
const swells = wgslFn(waves)
const flowUV = wgslFn(sandDomain)
const sheetUV = wgslFn(sheetDomain)
const bedRise = wgslFn(sheetLift)
const minerals = wgslFn(grains)
const tint = wgslFn(mineralColor)
const trail = wgslFn(wornLane)
const scatter = wgslFn(lightThroughSand)
// Drift the loose layer through three bands of filtered noise. The broad
// gusts move more slowly than wind streaks, with no repeating wave front.
function mobileLayer(g, coord, clock) {
  const noise = texture(g.dust.material.uniforms.uNoise.value)
  const sample = (p) => noise.sample(p.div(128)).level(0).r
  const u = coord.x,
    v = coord.y,
    adv = u.sub(clock.mul(3.65))
  const shear = sample(vec2(adv.mul(0.19), v.mul(0.48)))
    .sub(0.5)
    .mul(0.94)
  const lane = v.add(shear)
  const front = sample(vec2(u.mul(0.131).sub(clock.mul(0.335)), v.mul(0.33)))
  const gust = sample(vec2(adv.mul(0.46), lane.mul(1.26)))
  const strand = sample(vec2(adv.mul(0.88).sub(clock.mul(0.73)), lane.mul(6.1)))
  const wash = smoothstep(0.4, 0.83, front.mul(0.47).add(gust.mul(0.53)))
  const wisps = smoothstep(0.2, 0.85, strand.mul(0.71).add(gust.mul(0.29)))
  return wash.mul(wisps.mul(0.85).add(0.15))
}
const reflectBrake = wgslFn(brakeReflection)
const sandShade = wgslFn(chassisShade)
const shoe = wgslFn(footprintShade)

export async function duneMaps(resolve, renderer, cache) {
  const ripple = resolve('aerial_beach_01', 'normal')
  const pair = await nativeSand(renderer, mobile, limited)
  if (pair) {
    await Promise.allSettled([ripple.shamalReady])
    window.Desert.sandChannels = pair
    ripple.anisotropy = 4
    return packedMaps(pair, ripple)
  }
  const maps = []
  for (const layer of ['color', 'normal', 'roughness']) {
    for (const scan of ['aerial_beach_01', 'dense_sand']) {
      const t = resolve(scan, layer)
      t.anisotropy = 4
      maps.push(t)
    }
  }
  // Fully decode before drawing the low sun. Allow an individual missing
  // scan to degrade to Three's default texture as in the compatibility path.
  await Promise.allSettled(maps.map((t) => t.shamalReady))
  const scans = [maps[0], maps[2], maps[1], maps[3], maps[4], maps[5]]
  scans.pigment = 'r'
  if (mobile) {
    const packed = packSand(scans, cache)
    window.Desert.sandChannels = packed
    if (packed) return packedMaps(packed, ripple)
  }
  return scans
}

export function fitSand(g, maps) {
  const u = g.terrain.sand,
    area = uniform(u.uPatchArea.value),
    reliefArea = uniform(u.uReliefArea.value),
    wind = uniform(u.uWind.value),
    sun = uniform(g.sunDir)
  const clock = uniform(0),
    storm = uniform(0),
    castU = uniform(u.uCastU.value),
    castV = uniform(u.uCastV.value),
    truck = uniform(u.uTruck.value),
    heading = uniform(u.uHeading.value)
  const veilScale = uniform(0)
  const size = u.uContactSize.value
  const contact = texture(u.uContactMap.value)
  const read = (p) =>
    contact
      .sample(
        p
          .sub(area.xy)
          .div(area.z.mul(2))
          .mul((size - 1) / size)
          .add(0.5),
      )
      .level(0)
  const bound = (p) => max(abs(p.x.sub(area.x)), abs(p.y.sub(area.y)))
  const height = (p) =>
    read(p)
      .r.mul(255)
      .sub(128)
      .mul(0.12 / 127)
      .mul(smoothstep(0, 2, area.z.sub(bound(p))))
  function create(local) {
    const m = new MeshPhysicalNodeMaterial({
      metalness: 0,
      roughness: 0.93,
      ior: 1.35,
      specularIntensity: 0.31,
      envMapIntensity: 0.14,
    })
    m.setupLightingModel = () => new SandLighting()
    const fieldBox = uniform(u.uTreadBox.value)
    const p = positionWorld.xz
    if (local) {
      // The coarser physical cut settles under the fresher lug detail.
      // Fade at the boundary so a wrapped cell never displaces another rut.
      const site = positionGeometry.xz
      const h = height(site)
      const r = texture(u.uTreadField.value, site.mul(fieldBox.z)).level(0).r
      const displaced = r
        .mul(255)
        .sub(128)
        .mul(0.12 / 127)
      // Positive values above 74 mm reserve extra headroom
      // for short-lived piles. Normal derivatives are decoded on the CPU.
      const heightFine = displaced.add(displaced.sub(0.074).max(0).mul(2))
      const edge = site.sub(fieldBox.xy).abs()
      const strength = fieldBox.w
        .mul(smoothstep(0.012, 0.098, heightFine).mul(0.33).add(0.53))
        .mul(smoothstep(0.002, 0.016, displaced.abs()))
        .mul(smoothstep(4.8, 8.4, max(edge.x, edge.y)).oneMinus())
      const cut = mix(h, heightFine, strength).toVar()
      const axis = vec2(
        dot(site, wind),
        dot(site, vec2(wind.y.negate(), wind.x)),
      )
      const bed = texture(
        u.uWindNoise.value,
        axis.mul(vec2(0.008, 0.018)),
      ).level(0)
      const sheet = texture(maps[1], sheetUV(axis, bed)).level(1).b
      const rise = bedRise(site.sub(truck.xz).length(), cut, bed, sheet)
      m.positionNode = positionGeometry.add(vec3(0, cut.add(rise), 0))
    } else {
      m.opacityNode = mix(1, step(area.z.sub(0.35), bound(p)), area.w)
      m.alphaTest = 0.5
    }
    const side = vec2(wind.y.negate(), wind.x)
    const coord = vec2(dot(p, wind), dot(p, side))
    const coarse = coord.mul(0.089).add(vec2(0.31, 0.63)),
      micro = coord.mul(0.49)
    const bed = texture(
      u.uWindNoise.value,
      coord.mul(vec2(0.008, 0.018)),
    ).toVar()
    const bank = texture(
      u.uWindNoise.value,
      coord.mul(vec2(0.087, 0.047)),
    ).toVar()
    const reliefSample = texture(
      u.uReliefMap.value,
      p.sub(reliefArea.xy).mul(reliefArea.z),
    ).toVar()
    const sorted = sorting(p, truck.xz, reliefSample.ba, bed, bank).toVar()
    const normal = normalWorldGeometry
    const uv = flowUV(coord, bed, bank).toVar()
    const ridges = texture(maps[1])
    const forms = swells(
      coord,
      bed,
      bank,
      uv,
      ridges.sample(uv).rgb,
      ridges.sample(sheetUV(coord, bed)).rgb,
      dot(normal.xz, wind),
      normal.xz.length(),
      sorted.x,
    ).toVar()
    const field = vec4(
      forms.xyz,
      Fn(() => {
        const windMask = smoothstep(0.055, 0.49, coord.y.fwidth())
          .oneMinus()
          .toVar()
        const lift = float(0).toVar()
        If(storm.greaterThan(0.0001), () => {
          lift.assign(mobileLayer(g, coord, clock).mul(storm).mul(windMask))
        })
        return lift
      })(),
    ).toVar()
    const ct = local ? read(p).toVar() : vec4(0.502, 0, 0.502, 0.502)
    // Blend a high-resolution wheel imprint into the persistent ruts. A
    // returning driver sees the earlier bed when the detail window has moved.
    const limits = p.sub(fieldBox.xy).abs()
    const nearCut = max(limits.x, limits.y)
    const near = local
      ? Fn(() => {
          const sample = vec4(0.502, 0, 0.502, 0.502).toVar()
          If(fieldBox.w.greaterThan(0).and(nearCut.lessThan(9.6)), () => {
            sample.assign(
              texture(u.uTreadField.value, p.mul(fieldBox.z)).level(0),
            )
          })
          return sample
        })()
      : vec4(0.502, 0, 0.502, 0.502)
    const strength = local
      ? smoothstep(6.2, 9.6, nearCut)
          .oneMinus()
          .mul(
            smoothstep(
              0.006,
              0.07,
              near.r
                .sub(0.502)
                .abs()
                .add(near.g)
                .add(near.ba.sub(0.502).length()),
            ),
          )
          .mul(fieldBox.w)
      : float(0)
    const packed = mix(ct.g, near.g, strength)
    const depth = mix(ct.r, near.r, strength.mul(0.82))
    const colorTexel = texture(maps[0], coarse).toVar()
    const grainTexel = texture(maps[3], micro).toVar()
    const luminance = vec3(0.29, 0.58, 0.13)
    const scanned = dot(colorTexel.rgb, luminance)
    const grit = maps.combined
      ? grainTexel.b
      : dot(texture(maps[2], micro).rgb, luminance)
    const mask = reliefSample.r.mul(reliefArea.w)
    const canopy = reliefSample.g.mul(0.44).oneMinus()
    const view = positionWorld.sub(cameraPosition).normalize()
    // Beyond the contact patch both mineral samples average to grey.
    // Omit them from the distant terrain shader entirely.
    const aggregate = local
      ? mix(
          vec4(0, 0, 1, 0),
          minerals(
            texture(u.uWindNoise.value, coord.mul(vec2(0.87, 1.095))),
            texture(u.uWindNoise.value, p.mul(3.71)),
            view,
            sun,
            normal,
            packed,
            mask,
          ),
          smoothstep(8, 16, p.sub(truck.xz).length()).oneMinus(),
        ).toVar()
      : vec4(0, 0, 1, 0)
    let base = tint(
      vertexColor().rgb,
      field,
      sun,
      normal,
      scanned,
      grit,
      packed,
      mask,
      sorted,
    )
      .mul(aggregate.z)
      .mul(canopy)
    if (u.uTrail)
      base = base.mul(
        trail(texture(u.uTrail.value, p.div(512).add(0.5)).rg, field, grit),
      )
    const distance = positionWorld.distance(cameraPosition)
    const relief = grainTexel.xy.sub(0.5).mul(0.275)
    const exposure = smoothstep(32, 117, distance)
      .oneMinus()
      .mul(packed.mul(0.8).oneMinus())
    let grad = wind
      .mul(relief.x.sub(field.y))
      .add(side.mul(relief.y.sub(forms.w)))
      .mul(exposure)
      .add(aggregate.xy)
    if (local) {
      const lip = ct.ba
        .mul(255)
        .sub(128)
        .mul(0.5 / 127)
        .mul(smoothstep(0, 2, area.z.sub(bound(p))))
      const detail = near.ba
        .mul(255)
        .sub(128)
        .mul(1 / 127)
      grad = grad.add(mix(lip, detail.mul(0.82), strength))
    }
    const n = normal.add(vec3(grad.x, 0, grad.y)).normalize()
    m.normalNode = cameraViewMatrix.mul(vec4(n, 0)).xyz.normalize()
    const shadeArea = uniform(u.uScatterBounds.value)
    const uvShade = p.sub(shadeArea.xy).mul(shadeArea.z)
    const edge = uvShade.sub(0.5).abs()
    const ink = Fn(() => {
      const pen = vec2(0).toVar()
      const stampEdge = max(edge.x, edge.y)
      If(stampEdge.lessThan(0.495), () => {
        pen.assign(
          texture(u.uScatterShade.value, uvShade)
            .level(0)
            .rg.mul(smoothstep(0.4, 0.495, stampEdge).oneMinus()),
        )
      })
      return pen
    })()
    const sampleAO = ink.x.mul(0.56).oneMinus()
    const penumbra = ink.y.mul(shadeArea.w).mul(0.59).oneMinus()
    const floor = local
      ? smoothstep(0.51, 0.73, depth.oneMinus()).mul(packed)
      : float(0)
    const bedRoughness = maps.combined
      ? colorTexel.a
      : texture(maps[4], coarse).r
    const gritRoughness = maps.combined
      ? grainTexel.a
      : texture(maps[5], micro).r
    m.roughnessNode = bedRoughness
      .mul(0.24)
      .add(gritRoughness.mul(0.23))
      .add(0.54)
      .sub(packed.mul(0.126))

      .clamp(0.5, 1)
    const delta = positionWorld.sub(truck.xyz)
    const lightPlane = vec2(dot(delta, castU.xyz), dot(delta, castV.xyz))
    const range2 = dot(delta, delta)
    // The outer two texels of the 96² silhouette are clear. Skip the
    // lookup outside the light-space square, even at grazing sun. Do not
    // clip a long cast shadow to the much smaller tyre contact radius.
    const carAO = Fn(() => {
      const gain = float(1).toVar()
      const projects = castV.w
        .greaterThan(0)
        .and(max(abs(lightPlane.x), abs(lightPlane.y)).lessThan(0.5))
      If(projects.or(range2.lessThan(16)), () => {
        const bodyMask = float(0).toVar()
        If(projects, () => {
          bodyMask.assign(
            texture(u.uBodyMap.value, lightPlane.add(0.5))
              .level(0)
              .r.mul(castV.w),
          )
        })
        gain.assign(
          sandShade(
            positionWorld,
            truck,
            heading,
            sun,
            bodyMask,
            castU.w,
            mask,
          ),
        )
      })
      return gain
    })()
    const through = Fn(() => {
      const gain = float(1).toVar()
      If(veilScale.greaterThan(0).and(range2.lessThan(529)), () => {
        const cloudUV = lightPlane.mul(veilScale).add(0.5)
        const haze = texture(u.uBodyMap.value, cloudUV).level(0).yzw
        gain.assign(
          extinction(haze, dot(delta, sun), delta.length(), dot(n, sun), mask),
        )
      })
      return gain
    })()
    // Only disturbed cells inside the fine bed can cast. Keep the last
    // tap inside the periodic tile, including its bilinear footprint.
    const lightInCut = local
      ? Fn(() => {
          const gain = float(1).toVar()
          If(
            strength
              .greaterThan(0.001)
              .and(nearCut.lessThan(9.55))
              .and(sun.y.greaterThan(0.008)),
            () => {
              const at = (t) =>
                texture(
                  u.uTreadField.value,
                  p.add(sun.xz.mul(t)).mul(fieldBox.z),
                ).level(0).r
              const lit = shadeCut(
                vec4(near.r, at(0.08), at(0.2), at(0.4)),
                sun,
                normal,
                mask,
              )
              gain.assign(mix(1, lit, strength))
            },
          )
          return gain
        })()
      : float(1)
    const ao = carAO
      .mul(through)
      .mul(lightInCut)
      .mul(
        shoe(
          positionWorld,
          truck,
          uniform(u.uWheelX.value),
          uniform(u.uWheelZ.value),
          uniform(u.uWheelShade.value),
          uniform(u.uWheelAxis.value),
        ),
      )
    const crest = local ? smoothstep(0.503, 0.79, depth) : float(0)
    m.colorNode = base
      .mul(ao)
      .mul(crest.mul(0.235).add(1))
      .mul(sampleAO)
      .mul(penumbra)
      .mul(floor.mul(0.21).oneMinus())
    m.aoNode = mix(1, ao, 0.24).mul(sampleAO).mul(floor.mul(0.21).oneMinus())

    const forward = dot(view, sun).max(0).pow(8)
    const grazing = dot(view, n).abs().oneMinus().max(0).pow(4)
    m.emissiveNode = base
      .mul(ao)
      .mul(grazing)
      .mul(forward)
      .mul(0.045)
      .add(
        vec3(1, 0.79, 0.445)
          .mul(aggregate.w)
          .mul(ao)
          .mul(penumbra)
          .mul(sampleAO),
      )
      .mul(smoothstep(0, 0.1, sun.y))
      .add(
        scatter(
          view,
          n,
          sun,
          mask,
          packed,
          field.x,
          normal,
          reliefSample.g,
          vertexColor().rgb,
        )
          .mul(ao)
          .mul(penumbra)
          .mul(sampleAO),
      )
      .add(
        vec3(0.049, 0.026, 0.011)
          .mul(field.w)
          .mul(packed.oneMinus())
          .mul(ao)
          .mul(smoothstep(-0.15, 0.15, sun.y)),
      )
    if (local) {
      m.emissiveNode = m.emissiveNode.add(
        reflectBrake(
          positionWorld,
          n,
          uniform(u.uBrakeOrigin.value),
          uniform(u.uBrakeSide.value),
          uniform(u.uBrakeBack.value),
        ),
      )
    }
    m.name = local ? 'Tyre contact and blown sand' : 'Dune surface'
    return m
  }
  const old = g.terrain.material,
    main = create(false),
    patch = create(true)
  g.terrain.group.traverse((o) => {
    if (o.material === old) o.material = main
  })
  g.terrain.material = main
  g.terrain.surface.mesh.material = patch
  return () => {
    veilScale.value = u.uVeilScale.value
    clock.value = u.uSandTime.value
    storm.value = u.uStormLift.value
  }
}
