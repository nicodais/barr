import { stainGL } from './weathering.js'
import { Vector4 } from 'three/webgpu'
// Four independent deposits, front to rear and left to right. The tyre
// streams share a contact solution with the soil. Deposit follows sand
// throughput, so idling or free-spinning in the air leaves the paint alone.
export function sandFilm(g) {
  const film = (g.sandFilm = new Vector4(0, 0, 0, 0))
  const wear = (g.sandWear = { value: 0.08 })
  const damage = (g.paintDamage = { value: 0 })
  let view
  const coat = (material) => {
    const key = material.customProgramCacheKey()
    if (!key.startsWith('shamal-') || key.endsWith('-silt')) return
    const original = material.onBeforeCompile
    material.onBeforeCompile = (shader, ...args) => {
      original.call(material, shader, ...args)
      shader.uniforms.uFilm = { value: film }
      shader.uniforms.uWear = wear
      shader.uniforms.uDamage = damage
      shader.uniforms.uSiltMap = {
        value: window.Desert.map('dense_sand', 'color'),
      }
      shader.uniforms.uMottle = {
        value: window.Desert.map('aerial_beach_01', 'color'),
      }
      shader.fragmentShader =
        `uniform vec4 uFilm;
        uniform float uWear;
        uniform float uDamage;
        uniform sampler2D uSiltMap;
        uniform sampler2D uMottle;
        ${stainGL}
        ` +
        shader.fragmentShader
          .replace(
            /vec2 dirtCell =[\s\S]*?vec3\(\.32, \.163, \.064\), dust\);/,
            `float grit=texture2D(uSiltMap,panel*1.2).${window.Desert.sandChannels ? 'b' : 'r'};
           float pattern=texture2D(uMottle,panel*vec2(.38,.62)).r;
           vec4 stain=looseSandOnPaint(vBodyPosition,normalize(vBodyNormal),diffuseColor.rgb,pattern,grit,uWear,uFilm,uDamage);
           diffuseColor.rgb=stain.rgb;
           float dust=stain.a;`,
          )
          .replace(
            'inkRally.rgb,inkRally.a*panels',
            'inkRally.rgb*(1.-dust*.46),inkRally.a*panels',
          )
    }
    material.customProgramCacheKey = () => key + '-silt'
  }
  return (dt) => {
    if (g.view !== view) {
      view = g.view
      wear.value = 0.08
      film.set(0, 0, 0, 0)
      view.root.traverse((o) => {
        if (o.isMesh && o.material?.isMeshStandardMaterial) coat(o.material)
      })
    }
    if (g.choosing || g.highlights?.active || g.photo.active || g.paused) return
    damage.value =
      1 -
      (g.extreme?.enabled ? g.extreme.health : (g.wear?.health ?? 100)) / 100
    const tele = g.vehicle.telemetry
    if (tele?.wheelsOnGround > 0) {
      const travel =
        dt * Math.abs(tele.speed) * (1 + 3 * Math.abs(tele.slipAngle))
      wear.value = Math.min(0.66, wear.value + (travel * 0.58) / 3100)
    }
    const wheels = g.vehicle.soil.wheels
    for (let i = 0; i < 4; i++) {
      const w = wheels[i],
        ray = g.vehicle.wheels[i]
      if (!ray.contact || w.press < 0.03) continue
      const soft = ray.surfaceSoftness ?? ray.softness ?? 0
      const carving = Math.max(0, (i % 2 ? 1 : -1) * w.shear) * w.bank
      const throughput = Math.max(0, w.flow - 0.141)
      const load = Math.min(w.press, 1.48)
      const rate =
        load *
        throughput *
        (0.12 + 0.88 * soft) *
        (0.029 + 0.103 * w.bank + 0.19 * carving)
      const k = film.getComponent(i)
      film.setComponent(i, 1 - (1 - k) * Math.exp(-rate * dt))
    }
  }
}
