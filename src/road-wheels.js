import { BoxGeometry, LatheGeometry, Vector2, Vector3 } from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { chaseFaces } from './chase-faces.js'
import { mobile } from './performance.js'
import { rubberMask } from './rubber-mask.js'
import { forge } from './forge.js'
import { compact } from './compact.js'

// A rolling wheel needs a round silhouette, an open rim and a real contact
// patch even at 40 pixels across. Use the same lathed carcass dimensions
// and rim colour response as the inspection wheel. Keep the shoulders and
// staggered centre blocks high enough to catch low sun through the turn.
function turned(profile, segments = 32) {
  return new LatheGeometry(
    profile.map(([r, x]) => new Vector2(r, x)),
    segments,
  ).rotateZ(Math.PI / 2)
}
function join(pieces) {
  const result = mergeGeometries(pieces)
  for (const piece of pieces) piece.dispose()
  result.computeBoundingSphere()
  return result
}
export function roadWheel(style) {
  const bead = style === 'beadlock',
    split = style !== 'steel'
  const r = bead ? 0.228 : split ? 0.258 : 0.217
  const shoulder = [
    [r - 0.006, -0.133],
    [r + 0.012, -0.149],
    [0.333, -0.17],
    [0.369, -0.16],
    [0.393, -0.145],
    [0.41, -0.1],
  ]
  const rubber = [
    turned([
      ...shoulder,
      [0.414, 0],
      ...shoulder
        .slice()
        .reverse()
        .map(([a, b]) => [a, -b]),
      shoulder[0],
    ]),
  ]
  for (let i = 0; i < 28; i++) {
    const angle = (i * Math.PI) / 14
    for (const side of [-1, 1]) {
      const pad = new BoxGeometry(0.146, 0.023, 0.053)
      pad
        .rotateY(side * (i % 2 ? 0.21 : -0.21))
        .rotateZ(-side * 0.109)
        .translate(side * 0.072, 0.4065, 0)
        .rotateX(angle + side * 0.029)
      rubber.push(pad)
    }
  }
  const tyre = join(rubber),
    rim = forge(style, true)
  rubberMask(tyre)
  return { tyre, rim }
}

export function prepareVehicle(view, settings) {
  // Bake occlusion first, then reuse only exactly coincident vertices with
  // equal normals, UVs and colour. Shared wheel meshes are visited once.
  const seen = new Set()
  view.root.traverse((o) => {
    if (!o.isMesh || seen.has(o.geometry)) return
    seen.add(o.geometry)
    compact(o.geometry, 0, true)
  })
  if (mobile) chaseFaces(view)
  if (view.wheels.length !== 4) return
  const small = roadWheel(
    globalThis.window?.Desert?.rimFor?.(settings.body) ||
      (settings.body === 'buggy' ? 'beadlock' : settings.wheels),
  )
  const pos = new Vector3()
  const axles = view.wheels.map((mount) => {
    const [tyre, rim, ...extras] = mount.userData.spin.children
    rubberMask(tyre.geometry)
    const fittings = extras.concat(
      mount.children.filter((o) => o.name.startsWith('Brake caliper')),
    )
    return {
      tyre,
      rim,
      fullTyre: tyre.geometry,
      fullRim: rim.geometry,
      fittings: fittings.filter((o) => o.visible),
      mount,
      small: false,
    }
  })
  function select(w, reduced) {
    if (w.small === reduced) return
    w.small = reduced
    w.tyre.geometry = reduced ? small.tyre : w.fullTyre
    w.rim.geometry = reduced ? small.rim : w.fullRim
    for (const part of w.fittings) part.visible = !reduced
  }
  view.wheelDetail = (camera, height) => {
    const focal = height * 0.5 * camera.projectionMatrix.elements[5]
    for (const w of axles) {
      pos
        .copy(w.mount.position)
        .applyQuaternion(view.root.quaternion)
        .add(view.root.position)
      const pixels =
        (0.849 * focal) / Math.max(0.01, pos.distanceTo(camera.position))
      select(w, pixels < (w.small ? 76 : 62))
    }
  }
  const dispose = view.dispose.bind(view)
  view.dispose = () => {
    for (const w of axles) select(w, false)
    small.rim.dispose()
    small.tyre.dispose()
    dispose()
  }
}
