import { towTiles } from './approach.js'
import { towPanel } from './tow.js'
import { damageIcon } from './damage-icon.js'
import { Wear } from './gameplay/damage.js'
export { Wear }
const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x))

// A hard landing can affect the sills and the nose of the same mesh.
// Classify the rigid coachwork once, before driving. Keep only coordinates
// that can move and share the resulting groups across hits and repairs.
function zone(y, z) {
  return (y > 0.52 ? 1 : y < -0.05 ? 4 : 0) | (z > 1.24 ? 2 : 0)
}
function panels(p) {
  const counts = new Uint32Array(8)
  const a = p.array
  for (let i = 0; i < a.length; i += 3) counts[zone(a[i + 1], a[i + 2])]++
  const groups = []
  for (let mask = 1; mask < counts.length; mask++) {
    const n = counts[mask]
    if (!n) continue
    groups[mask] = {
      mask,
      indices: p.count <= 65536 ? new Uint16Array(n) : new Uint32Array(n),
      x: mask & 1 ? new Float32Array(n) : null,
      y: new Float32Array(n),
      z: mask & 2 ? new Float32Array(n) : null,
      buckle: new Float64Array(n),
    }
  }
  counts.fill(0)
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i],
      y = a[i + 1],
      z = a[i + 2]
    const mask = zone(y, z)
    if (!mask) continue
    const j = counts[mask]++,
      group = groups[mask]
    group.indices[j] = i / 3
    if (group.x) group.x[j] = x
    group.y[j] = y
    if (group.z) group.z[j] = z
    group.buckle[j] =
      0.68 + 0.22 * Math.sin(5 * x + 3 * z) + 0.1 * Math.cos(9 * z)
  }
  return groups.filter(Boolean)
}

export function coachwork(frame) {
  const parts = new Map()
  for (const m of frame.children) {
    if (
      !m.isMesh ||
      m.position.lengthSq() > 0 ||
      Math.abs(m.quaternion.w) < 0.99999
    )
      continue
    const p = m.geometry.attributes.position
    if (!p || p.isInterleavedBufferAttribute || parts.has(p)) continue
    parts.set(p, panels(p))
  }
  let shell = 0,
    motor = 0,
    shocks = 0
  return (wear) => {
    const clear = wear.health === 100
    const roofScale = clear ? 0 : clamp(wear.shell / 60)
    const noseScale = clear ? 0 : clamp(wear.motor / 55)
    const sillScale = clear ? 0 : clamp(wear.shocks / 60)
    const dirty =
      (roofScale !== shell ? 1 : 0) |
      (noseScale !== motor ? 2 : 0) |
      (sillScale !== shocks ? 4 : 0)
    if (!dirty) return
    shell = roofScale
    motor = noseScale
    shocks = sillScale
    for (const [p, groups] of parts) {
      const a = p.array
      let start = a.length,
        end = 0
      for (const { mask, indices, x, y, z, buckle } of groups) {
        if (!(mask & dirty)) continue
        start = Math.min(start, indices[0] * 3)
        end = Math.max(end, (indices[indices.length - 1] + 1) * 3)
        for (let j = 0; j < indices.length; j++) {
          const k = indices[j] * 3
          if (clear) {
            if (x) a[k] = x[j]
            a[k + 1] = y[j]
            if (z) a[k + 2] = z[j]
            continue
          }
          const roof = x ? clamp((y[j] - 0.52) * 1.42) * shell : 0
          const nose = z ? clamp((z[j] - 1.24) * 0.88) * motor : 0
          const sill = mask & 4 ? clamp((-y[j] - 0.05) * 2) * shocks : 0
          const b = buckle[j]
          if (x) a[k] = x[j] * (1 - 0.052 * roof * b)
          a[k + 1] = y[j] + (0.062 * sill - 0.17 * roof + 0.067 * nose) * b
          if (z) a[k + 2] = z[j] - 0.19 * nose * b
        }
      }
      if (!end) continue
      // Several physics ticks can precede one render. Preserve all pending
      // edits even if the vehicle was culled or another part was hit.
      for (const range of p.updateRanges) {
        start = Math.min(start, range.start)
        end = Math.max(end, range.start + range.count)
      }
      p.clearUpdateRanges()
      p.addUpdateRange(start, end - start)
      p.needsUpdate = true
    }
  }
}

export function vehicleWear(g, tr) {
  const wear = new Wear()
  let view,
    sculpt,
    last = 100,
    region = g.settings.region,
    oldController
  const car = g.vehicle
  const { element, meter, value, respawn } = g.damageHud
  const label = element.firstElementChild
  meter.remove()
  const icon = damageIcon(element, tr)
  const warning = tr('Tow at 100%', 'سحب عند ١٠٠٪')
  label.className = 'tow-warning'
  label.textContent = warning
  const tow = towPanel(respawn, tr)
  const e = g.extreme
  const text = {
    shocks: tr('Suspension', 'التعليق'),
    shell: tr('Body', 'الهيكل'),
    motor: tr('Engine', 'المحرّك'),
  }
  const reset = () => {
    wear.repair()
    wear.reseat()
  }
  const restart = g.restartRun.bind(g)
  g.restartRun = (...args) => {
    // Guard before Karak replaces its run and draws a new dispatch.
    if (e.destroyed) return
    if (!g.choosing && !g.photo.active) reset()
    return restart(...args)
  }
  const recover = car.onRecover
  car.onRecover = (...args) => {
    wear.reseat()
    recover(...args)
  }
  function apply() {
    if (
      view !== g.view ||
      oldController !== car.controller ||
      last !== wear.health
    ) {
      if (view !== g.view) {
        view = g.view
        sculpt =
          g.settings.vehicle.body === 'moto'
            ? null
            : coachwork(view.root.children[0].children[0])
      }
      if (last !== 100 || wear.health !== 100) {
        sculpt?.(wear)
        const damping = wear.damping
        for (let i = 0; i < car.wheels.length; i++) {
          car.controller.setWheelSuspensionCompression(
            i,
            car.tuning.suspensionCompression * damping,
          )
          car.controller.setWheelSuspensionRelaxation(
            i,
            car.tuning.suspensionRelaxation * damping,
          )
        }
      }
      last = wear.health
      oldController = car.controller
      car.driveHealth = wear.power
    }
  }
  wear.title = () => text[wear.part]
  // The native wreck state already locks controls and
  // shifts its deadline on pause. Share it with standard driving so a
  // tow cannot step a second physics clock or spend the shift twice.
  wear.restored = () => {
    g.terrain.towTiles = null
    tow.clear()
    wear.clearTow()
    car.reverseRamp = car.stoppedTimer = car.lastVerticalSpeed = 0
    reset()
    apply()
  }
  wear.cancelTow = () => {
    if (!e.destroyed) return
    // A timed event can finish before the truck gets there. Release the
    // wreck lock before showing results, without awarding another leg.
    e.clear(performance.now())
    car.setWrecked(false)
    g.view.root.visible = true
    g.audio.setWrecked(false)
    wear.restored()
  }
  wear.update = (dt, now) => {
    if (g.choosing || g.photo.active || e.destroyed) return
    if (region !== g.settings.region || g.extreme.enabled) {
      if (region !== g.settings.region || wear.health < 100) reset()
      region = g.settings.region
      apply()
      return
    }
    if (g.karak && g.karak.run.status !== 'running') return
    wear.step(dt, car.body.linvel(), g.curQuat, car.telemetry, car.wheels)
    if (wear.health === 0) {
      e.health = 0
      e.respawnAt = wear.beginTow(now)
      if (window.Desert.mobile && g.challenge)
        g.terrain.towTiles = towTiles(g.terrain, g.challenge.run.restartPoint())
      g.karak?.tow?.()
      g.stats.reset()
      car.setWrecked(true)
      g.audio.setWrecked(true)
      for (const contact of g.visualContacts) contact.contact = false
      wear.meter(now)
      return
    }
    g.karak?.step?.(dt, wear)
    apply()
  }
  let shown = -1
  wear.meter = (now) => {
    const damage = 100 - Math.ceil(e.enabled ? e.health : wear.health)
    const show = !g.karak && !g.choosing && !g.photo.active
    if (element.hidden === show) element.hidden = !show
    if (damage !== shown) {
      shown = damage
      icon(damage)
      label.hidden = damage < 75 || damage === 100
      value.textContent = damage + '%'
      element.classList.toggle('damage-critical', damage >= 75)
    }
    if (e.destroyed) {
      tow.update(wear.sampleTow(now, e.respawnAt), g)
    }
  }
  // Build the selected body while the launch screen is still up.
  apply()
  return wear
}
