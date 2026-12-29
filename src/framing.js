import { Vector3 } from 'three/webgpu'

// Limit the screen space taken by a banked or airborne vehicle. Apply an
// off-axis correction after chase.update has reset the projection. It expires
// on the next camera update and doesn't change the garage or photo lens.
export function mobileFraming(g) {
  if (!matchMedia('(pointer:coarse)').matches) return () => {}
  const vertex = new Vector3()
  let zoom = 1,
    lift = 0
  return (dt) => {
    if (g.choosing || g.photo.active) {
      zoom = 1
      lift = 0
      return
    }
    const camera = g.chase.camera
    const portrait = camera.aspect <= 1.08
    const centered =
      g.settings.joystickPosition === 'middle' &&
      !g.input?.touch.element.classList.contains('split-drive')
    const bike = g.settings.vehicle.body === 'moto'
    const extent = bike ? 1.35 : 2.61
    camera.updateMatrixWorld()
    let top = Infinity,
      bottom = -Infinity,
      side = 0
    for (let i = 0; i < 8; i++) {
      vertex
        .set(
          (i & 1 ? 1 : -1) * (bike ? 0.54 : 1.16),
          i & 2 ? 1.26 : -1.08,
          i & 4 ? extent : -extent,
        )
        .applyQuaternion(g.renderQuat)
        .add(g.renderPos)
        .project(camera)
      const y = (1 - vertex.y) / 2
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      side = Math.max(side, Math.abs(vertex.x))
    }
    const size = Math.min(
      1,
      (portrait ? 0.78 : 0.88) / Math.max(0.1, side),
      0.47 / Math.max(0.1, bottom - top),
    )
    zoom = Math.min(size, zoom + (size - zoom) * (1 - Math.exp(-dt * 3.4)))
    // Middle controls need a clear strip below the truck in both orientations.
    const limit = centered ? (portrait ? 0.72 : 0.64) : portrait ? 0.758 : 0.857
    const offset = Math.max(0, 0.5 + (bottom - 0.5) * zoom - limit)
    const wanted = Math.min(
      0.21,
      offset,
      Math.max(0, 0.5 + (top - 0.5) * zoom - (portrait ? 0.21 : 0.24)),
    )
    lift = Math.max(wanted, lift + (wanted - lift) * (1 - Math.exp(-dt * 6)))
    const p = camera.projectionMatrix
    p.elements[0] *= zoom
    p.elements[5] *= zoom
    p.elements[9] -= 2 * lift
    camera.projectionMatrixInverse.copy(p).invert()
  }
}

export function adaptCompass(g) {
  const compass = g.compass
  // Reserve the discovery counter's own strip. The heading remains
  // centred on the car, even on the narrowest portrait dashboard.
  const track = document.createElement('div')
  track.className = 'compass-window'
  compass.reserve = 38
  track.style.setProperty('--count-space', compass.reserve + 'px')
  compass.tape.before(track)
  track.appendChild(compass.tape)
  new ResizeObserver(([entry]) => {
    compass.width = entry.contentRect.width
  }).observe(compass.element)
}
