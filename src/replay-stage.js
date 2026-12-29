import { loadedWheel, wheelCamera } from './wheel-camera.js'
import { directClip, framePass, craneProgress } from './replay-director.js'
import { replayCuts } from './replay-cuts.js'
import { Vector3 } from 'three/webgpu'
import { pose, readPose } from './recorder.js'
import { replaySand } from './replay-sand.js'
import { onboard } from './onboard.js'
import { footing } from './footing.js'
const clamp = (x, min, max) => Math.max(min, Math.min(max, x))

export function cameraRig(g, history, current) {
  const aim = new Vector3(),
    front = new Vector3(),
    normal = new Vector3(),
    swing = new Vector3()
  const past = pose(),
    future = pose()
  const POV = Object.create(g)
  POV.vehicle = { telemetry: current.telemetry }
  const ground = (x, z) => footing(g, x, z, normal)
  const drive = onboard(POV, ground)
  let take, tyre
  const wheel = wheelCamera(ground)
  function ready(c) {
    c.updateProjectionMatrix()
    // Lift the subject away from the controls on landscape phones.
    // In a perspective matrix, a negative Y offset projects upwards.
    if (c.aspect > 1.2) {
      c.projectionMatrix.elements[9] = -0.103
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    }
    c.updateMatrixWorld()
  }
  const render = (c, mode) => {
    if (mode === 4 && take === undefined) take = directClip(history, ground)
    const { position: p, time, telemetry: t } = current
    const body = g.settings.vehicle.body
    const bike = body === 'moto',
      small = body === 'buggy'
    const size = bike ? 0.67 : small ? 0.82 : 1
    const portrait = clamp(1.15 - c.aspect, 0, 0.8)
    const narrow = Math.max(1, 0.525 / c.aspect)
    c.up.set(0, 1, 0)
    current.wheelIndex = null
    current.wheelDepth = null
    if (mode === 5) {
      tyre ??= loadedWheel(history)
      wheel(c, current, tyre, bike, g.view?.wheels?.[bike ? 1 : tyre])
      ready(c)
      return
    }
    if (mode === 3) {
      POV.chase = {
        camera: c,
        userYaw: 0,
        reducedMotion: g.chase.reducedMotion,
        compression: 0,
      }
      c.updateProjectionMatrix()
      if (drive(1 / 30, true, 0, true)) return
    }
    history.sample(time - 0.34, past)
    history.sample(time + 0.34, future)
    front.set(0, 0, 1).applyQuaternion(current.rotation)
    const yaw = Math.atan2(front.x, front.z)
    swing.subVectors(future.position, past.position)
    const speed = clamp(t.speedKph / 132, 0, 1)
    const slow = clamp(Math.hypot(swing.x, swing.z) / 4, 0, 1)
    const route = Math.atan2(swing.x, swing.z)
    const slip = Math.atan2(Math.sin(route - yaw), Math.cos(route - yaw))
    const heading = yaw + clamp(slip, -1.05, 1.05) * slow
    const progress = (time - history.from) / Math.max(0.01, history.duration)
    let angle, rise, dist
    const tilt = clamp(
      (future.position.y - past.position.y) /
        Math.max(3, Math.hypot(swing.x, swing.z)),
      -0.56,
      0.56,
    )
    if (mode === 4 && take) {
      if (time >= take.from && time < take.to) {
        framePass(c, take, p, heading, tilt, size, speed, aim)
        ready(c)
        return
      }
      const entry = time < take.from
      const t = entry
        ? craneProgress(time, history.from, take.from)
        : craneProgress(time, take.to, history.to)
      angle = heading - take.side * (entry ? 0.65 - 0.27 * t : 0.38 + 0.35 * t)
      dist =
        (entry ? 11.6 - 2.8 * t : 7.4 + t * 2.2) * size * narrow +
        portrait * 7.9
      rise = size * (entry ? 6.83 - 4.86 * t : 1.06 + t * 1.78) + portrait * 2
      c.fov = (entry ? 48 : 44) + portrait * 15
    } else if (mode === 1) {
      // Running alongside the car. Leave space in front for the direction of travel.
      angle = yaw + 0.74 * (heading - yaw) + 1.25 + progress * 0.83
      rise = 0.54 + 1.14 * (1 - progress)
      dist = (7.32 + portrait * 9.05 + speed) * size * narrow
      c.fov = 41 + portrait * 15
    } else if (mode === 2) {
      angle = heading - 1 - 0.52 * progress
      rise = (12.6 - 3.5 * progress + portrait * 8) * size
      dist = (9.6 + portrait * 6 + speed) * size * narrow
      c.fov = 49 + portrait * 15
    } else {
      angle = yaw + 0.73 * (heading - yaw) - 0.88 + progress * 0.71
      rise = (1.1 + 1.44 * progress) * size
      dist = (7.6 + speed * 1.18 + portrait * 6.35) * size * narrow
      c.fov = 43 + portrait * 13 + speed * 5
    }
    const offset = Math.cos(angle - heading)
    c.position.set(
      p.x - Math.sin(angle) * dist,
      p.y + rise - dist * tilt * offset * 0.83,
      p.z - Math.cos(angle) * dist,
    )
    // Resolve the full line of sight against the same rendered triangles as
    // the wheels. Raising just the eye can leave the car behind a sharp lip.
    for (let i = 1; i <= 8; i++) {
      const t = i / 8
      const x = p.x + (c.position.x - p.x) * t,
        z = p.z + (c.position.z - p.z) * t
      const minimum = ground(x, z) + 0.17 + t * 0.39
      c.position.y = Math.max(c.position.y, p.y + (minimum - p.y) / t)
    }
    const lead =
      (mode === 1 ? 0.73 - 0.39 * portrait : mode === 2 ? 2.08 : 1.03) *
      size *
      (0.38 + 0.62 * speed)
    aim.set(
      p.x + Math.sin(heading) * lead,
      p.y + 0.14 + (mode === 0 ? 0.21 : 0) + tilt * lead,
      p.z + Math.cos(heading) * lead,
    )
    c.lookAt(aim)
    ready(c)
  }
  render.reset = () => {
    take = tyre = undefined
  }
  return render
}

// Only visual transforms are borrowed. Physics, current ghost data, inputs,
// records, timers and live particle pools do not advance while watching.
export function replayStage(g, history, frame) {
  const cam = g.chase.camera.clone()
  const saved = pose()
  const cuts = replayCuts(g)
  const sand = replaySand(g, history)
  const compose = cameraRig(g, history, frame)
  const u = g.terrain.sand
  const origin = u.uTruck.value.clone(),
    heading = u.uHeading.value.clone()
  let liveCamera, patch, oldOnboard
  const shown = new Map(),
    positions = new Map()
  const dx = new Vector3(),
    eye = new Vector3(),
    forward = new Vector3()
  const apply = (p) => {
    g.renderPos.copy(p.position)
    g.renderQuat.copy(p.rotation)
    g.view.root.position.copy(p.position)
    g.view.root.quaternion.copy(p.rotation)
    if (g.sandFilm)
      for (let i = 0; i < 4; i++)
        g.sandFilm.setComponent(i, p.wheels[i].residue || 0)
    g.view.update(p.wheels, p.telemetry.speed)
    g.view.root.children[0].rotation.z = p.lean
    g.view.root.updateMatrixWorld(true)
  }
  function start() {
    compose.reset()
    readPose(g, saved)
    const s = g.rig
    for (const o of [s.sun, s.sun.target, s.ridges.mesh, s.sky.mesh])
      positions.set(o, o.position.clone())
    oldOnboard = g.onboard
    liveCamera = g.chase.camera
    g.chase.camera = cam
    patch = u.uPatchArea.value.w
    cuts?.start(history.frame(0).bedTime)
    if (!cuts?.active) u.uPatchArea.value.w = 0
    origin.copy(u.uTruck.value)
    heading.copy(u.uHeading.value)
    for (const o of [
      g.sprint?.rival?.node,
      g.race?.mesh,
      g.challenge?.markers,
      cuts?.active ? null : g.terrain.surface.mesh,
      g.tracks.mesh,
      g.contactShadow.mesh,
      g.sandSpray.mesh,
      g.rig.scene.getObjectByName?.('Skipping sand'),
      g.rig.scene.getObjectByName?.('Wind and tyre transport'),
      g.grains.mesh,
      g.dust.points,
      g.avalanche.points,
    ]) {
      if (o) {
        shown.set(o, o.visible)
        o.visible = false
      }
    }
    sand.build(g.settings.vehicle.body === 'moto')
  }
  function draw(time, mode) {
    history.sample(time, frame)
    apply(frame)
    const s = g.rig,
      p = frame.position
    const box = s.renderer.domElement
    cam.aspect = box.width / Math.max(1, box.height)
    g.onboard = mode === 3
    compose(cam, mode)
    forward.set(0, 0, 1).applyQuaternion(frame.rotation)
    u.uTruck.value.set(p.x, p.y, p.z, origin.w)
    u.uHeading.value.set(forward.x, forward.z).normalize()
    dx.subVectors(p, saved.position)
    eye.subVectors(cam.position, liveCamera.position)
    s.sun.position.copy(positions.get(s.sun)).add(dx)
    s.sun.target.position.copy(positions.get(s.sun.target)).add(dx)
    s.sun.target.updateMatrixWorld()
    for (const o of [s.ridges.mesh, s.sky.mesh])
      o.position.copy(positions.get(o)).add(eye)
    const sea = s.scene.getObjectByName('Erg')
    if (sea)
      sea.position.set(
        cam.position.x * 0.93,
        cam.position.y * 0.53,
        cam.position.z * 0.93,
      )
    if (frame.sprint?.found != null)
      g.challenge?.showFlags(frame.sprint.found, frame.bedTime)
    if (frame.sprint) g.sprint?.pack?.draw(frame.sprint.time, frame.position)
    else g.sprint?.pack?.hide()
    cuts?.draw(frame)
    sand.render(
      time,
      cam,
      g.settings.vehicle.body === 'moto',
      cuts?.active ? g.terrain.sand.uTreadBox.value : null,
    )
    window.Desert.field(g)
    window.Desert.draw(g)
  }
  function restore() {
    if (!liveCamera) return
    g.chase.camera = liveCamera
    g.onboard = oldOnboard
    cuts?.close()
    u.uPatchArea.value.w = patch
    u.uTruck.value.copy(origin)
    u.uHeading.value.copy(heading)
    for (const [o, v] of shown) o.visible = v
    shown.clear()
    for (const [o, p] of positions) o.position.copy(p)
    positions.clear()
    const sea = g.rig.scene.getObjectByName('Erg')
    if (sea)
      sea.position.set(
        liveCamera.position.x * 0.93,
        liveCamera.position.y * 0.53,
        liveCamera.position.z * 0.93,
      )
    g.rig.sun.target.updateMatrixWorld()
    sand.hide()
    // A normal close preserves the live off-axis/onboard lens exactly.
    if (Math.abs(liveCamera.aspect - cam.aspect) > 0.025) {
      liveCamera.aspect = cam.aspect
      liveCamera.updateProjectionMatrix()
    }
    liveCamera = null
    apply(saved)
    g.challenge?.showFlags()
    g.sprint?.pack?.draw()
    window.Desert.field(g)
    window.Desert.draw(g)
  }
  return { start, draw, restore }
}
