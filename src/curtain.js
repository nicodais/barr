import { positionView, dFdx, dFdy, cross, dot, smoothstep } from 'three/tsl'

// The mesh stands in for a volume of grains, with independent flecks in
// front. Suppress only that mesh when viewed edge-on or from inside it.
// Use the current view, including alternate replay and photo cameras.
export function softenSheet(mat, gpu, airborne = false) {
  const start = airborne ? 2.43 : 1.36
  const end = airborne ? 5.02 : 4.63
  const minimum = airborne ? 0.108 : 0.049
  const broad = airborne ? 0.56 : 0.49
  const ambient = airborne ? 0.162 : 0.07
  if (gpu) {
    const surface = cross(dFdx(positionView), dFdy(positionView))
    const area = dot(surface, surface)
      .mul(dot(positionView, positionView))
      .max(1e-26)
    const cosine = dot(surface, positionView).abs().div(area.sqrt())
    const grazing = smoothstep(minimum, broad, cosine)
      .mul(1 - ambient)
      .add(ambient)
    mat.opacityNode = grazing.mul(
      smoothstep(start, end, positionView.z.negate()),
    )
    return
  }
  mat.customProgramCacheKey = () =>
    airborne ? 'airborne-grazing-1' : 'grain-grazing-2'
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vFanView;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvFanView=mvPosition.xyz;',
      )
    shader.fragmentShader =
      'varying vec3 vFanView;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec3 fnorm=cross(dFdx(vFanView),dFdy(vFanView));
      float area=max(dot(fnorm,fnorm)*dot(vFanView,vFanView),1e-26);
      float incidence=abs(dot(fnorm,vFanView))*inversesqrt(area);
      float grazing=mix(${ambient},1.,smoothstep(${minimum},${broad},incidence));
      diffuseColor.a*=grazing*smoothstep(${start},${end},-vFanView.z);`,
      )
  }
}
