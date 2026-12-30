import * as T from 'three/webgpu'
import {
  cameraViewMatrix,
  materialColor,
  mix,
  normalWorldGeometry,
  positionWorld,
  texture,
  uniform,
  vec3,
  vec4,
  dot,
} from 'three/tsl'

// Linear albedo compensation for the source scans. Dark shale and pale
// boulders keep their mineral flecks without a large change at LOD boundaries.
const gain = {
  shale: [0.61, 0.6, 0.57],
  scree: [0.61, 0.6, 0.57],
  grass: [1, 1, 1],
  seed: [1, 1, 1],
  brush: [0.9, 0.92, 0.96],
  thorn: [1.33, 1.31, 1.23],
  wall: [2.98, 3.17, 3.46],
}
export function fieldMaterial(g, mat, id) {
  mat.color.setRGB(...gain[id])
  mat.userData.fieldSurface = id
  // The six scatter finishes differ in uniforms and textures. Three
  // already keys the map, side and alpha-test variants. Only the cliff
  // replaces the texture and normal sampling code.
  const key = id === 'wall' ? 'shamal-field-12-wall' : 'shamal-field-12-scatter'
  mat.customProgramCacheKey = () => key
  mat.onBeforeCompile = (shader) => {
    const u = g.terrain.sand
    Object.assign(shader.uniforms, {
      uReliefArea: u.uReliefArea,
      uReliefMap: u.uReliefMap,
    })
    shader.vertexShader =
      'varying vec3 vFieldWorld,vFieldN;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
      #include <worldpos_vertex>
      vec4 sitePos=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        sitePos=instanceMatrix*sitePos;
      #endif
      vFieldWorld=(modelMatrix*sitePos).xyz;
      vFieldN=inverseTransformDirection(transformedNormal,viewMatrix);
    `,
      )
    shader.fragmentShader =
      'varying vec3 vFieldWorld,vFieldN; uniform sampler2D uReliefMap; uniform vec4 uReliefArea;\n' +
      shader.fragmentShader
    if (id === 'wall') {
      // Use real world scale on the sides and cap of every rock formation.
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec3 wp=vFieldWorld*vec3(.164,.16,.164);
        wp.y+=dot(vFieldWorld.xz,vec2(.006,.008))+.045*sin(dot(vFieldWorld.xz,vec2(.163,.211)));
        vec3 weights=pow(abs(normalize(vFieldN)),vec3(5.));
        weights/=max(.0001,dot(weights,vec3(1.)));
        vec3 strata=texture2D(map,wp.zy).rgb*weights.x+texture2D(map,wp.xz).rgb*weights.y+texture2D(map,wp.xy).rgb*weights.z;
        diffuseColor.rgb*=strata*.94+.003;
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec2 rx=(texture2D(normalMap,wp.zy).rg-.5)*weights.x;
        vec2 ry=(texture2D(normalMap,wp.xz).rg-.5)*weights.y;
        vec2 rz=(texture2D(normalMap,wp.xy).rg-.5)*weights.z;
        vec3 bumpVector=vec3(ry.x+rz.x,rx.y+rz.y,rx.x+ry.y);
        normal=normalize(normal+mat3(viewMatrix)*bumpVector*1.57);
      `,
        )
    }
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float lee=texture2D(uReliefMap,(vFieldWorld.xz-uReliefArea.xy)*uReliefArea.z).r*uReliefArea.w;
      diffuseColor.rgb*=mix(vec3(1.),vec3(.49,.60,.78),lee);
    `,
    )
  }
  return mat
}

export function outcrop(m, old, u) {
  const area = uniform(u.uReliefArea.value)
  const shade = texture(
    u.uReliefMap.value,
    positionWorld.xz.sub(area.xy).mul(area.z),
  ).r.mul(area.w)
  const cool = mix(vec3(1), vec3(0.49, 0.6, 0.78), shade)
  if (old.userData.fieldSurface !== 'wall') {
    m.colorNode = materialColor.mul(vec4(cool, 1))
    return m
  }
  const p = vec3(
    positionWorld.x.mul(0.164),
    positionWorld.y
      .mul(0.16)
      .add(positionWorld.x.mul(0.006))
      .add(positionWorld.z.mul(0.008))
      .add(
        positionWorld.x
          .mul(0.163)
          .add(positionWorld.z.mul(0.211))
          .sin()
          .mul(0.045),
      ),
    positionWorld.z.mul(0.164),
  )
  const n = normalWorldGeometry
  const w = n.abs().pow(5)
  const weight = w.div(dot(w, vec3(1)).max(0.0001))
  const read = (map) =>
    texture(map, p.zy)
      .rgb.mul(weight.x)
      .add(texture(map, p.xz).rgb.mul(weight.y))
      .add(texture(map, p.xy).rgb.mul(weight.z))
  m.colorNode = uniform(old.color)
    .mul(read(old.map).mul(0.94).add(0.003))
    .mul(cool)
  // Resolve each texture's tangent axes in world space before mixing.
  // Otherwise a slope from one plane also perturbs its neighbour.
  const slope = (uv, w) => texture(old.normalMap, uv).rg.sub(0.5).mul(w)
  const rx = slope(p.zy, weight.x),
    ry = slope(p.xz, weight.y),
    rz = slope(p.xy, weight.z)
  const bump = vec3(ry.x.add(rz.x), rx.y.add(rz.y), rx.x.add(ry.y)).mul(1.57)
  m.normalNode = cameraViewMatrix
    .mul(vec4(n.add(bump).normalize(), 0))
    .xyz.normalize()
  return m
}

// A light sand deposit on the lower surfaces, with contact darkening in
// the last few centimetres. Reuse the same vertex colours on streamed meshes.
export function weatherBase(geo, plant) {
  const { position, normal } = geo.attributes
  const col = new Float32Array(position.count * 3)
  geo.computeBoundingBox()
  const h = geo.boundingBox.max.y - geo.boundingBox.min.y
  for (let i = 0; i < position.count; i++) {
    const t = (position.getY(i) - geo.boundingBox.min.y) / h
    const fade = Math.max(0, 1 - t * 2.5)
    const dust = fade * (0.55 + 0.45 * Math.max(0, normal.getY(i)))
    const occlusion =
      1 -
      0.45 * fade ** 2 -
      (plant ? 0.04 : 0.12) * Math.max(0, -normal.getY(i))
    col.set(
      [
        occlusion * (1 + 0.18 * dust),
        occlusion * (1 + 0.12 * dust),
        occlusion * (1 + 0.04 * dust),
      ],
      i * 3,
    )
  }
  geo.setAttribute('color', new T.BufferAttribute(col, 3))
}
