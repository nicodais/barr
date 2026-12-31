import { Group, Vector3, Quaternion } from 'three/webgpu'
import { kit } from './parts.js'
import { footing } from './footing.js'
import { award, passport, challenges, treasures, mastery } from './passport.js'

// One static batch. Cut-down field truck with a sun-bleached cab,
// exposed bed rails, open windows, rusted grille and sunken road wheels.
function relic() {
  const root = new Group(),
    k = kit()
  const metal = 0x623720,
    paint = 0xa46b3d,
    cream = 0xc2a67a,
    tyre = 0x302522
  const box = (color, x, y, z, w, h, l, r = 0) =>
    k.box('black', color, [x, y, z], [w, h, l], r)
  const bar = (a, b, color = metal, r = 0.028) =>
    k.tube('black', color, a, b, r, r, 7)
  box(metal, 0, 0.25, 0, 1.48, 0.49, 4.26, 0.05)
  box(paint, 0, 0.62, 0.86, 1.79, 0.51, 2.49, 0.064)
  box(cream, 0, 0.91, 1.47, 1.7, 0.102, 1.14, 0.04)
  box(cream, 0, 1.61, 0.14, 1.73, 0.105, 1.55, 0.044)
  box(tyre, 0, 0.92, 0.43, 1.55, 0.12, 0.21)
  box(paint, 0, 0.57, -2.11, 1.75, 0.55, 0.11)
  box(metal, 0, 0.21, 2.17, 1.95, 0.16, 0.18, 0.03)
  box(tyre, 0, 0.64, 2.115, 1, 0.39, 0.052)
  for (let i = 0; i < 8; i++)
    box(metal, (i - 3.5) * 0.123, 0.64, 2.15, 0.047, 0.36, 0.045)
  for (const side of [-1, 1]) {
    const x = side * 0.82
    box(paint, x, 0.6, -1.27, 0.135, 0.58, 1.72)
    box(cream, x, 0.91, -1.25, 0.14, 0.056, 1.76)
    bar([x, 0.75, -0.37], [x, 1.59, -0.49], cream, 0.065)
    bar([x, 0.88, 0.95], [x, 1.61, 0.78], cream, 0.049)
    bar([x, 0.9, -1.98], [x, 1.22, -0.54])
    box(tyre, side * 0.49, 1.02, -0.13, 0.49, 0.37, 0.2, 0.055)
    box(metal, x * 1.11, 0.745, -0.12, 0.04, 0.05, 0.22)
    box(side === 1 ? cream : tyre, x * 0.81, 0.66, 2.12, 0.27, 0.24, 0.08, 0.03)
    box(0x8c3519, x, 0.65, -2.18, 0.14, 0.22, 0.03)
    for (const z of [-1.4, 1.39]) {
      const y = side < 0 ? 0.19 : 0.23
      k.ring('black', tyre, [x, y, z], 0.332, 0.113, [0, Math.PI / 2, 0], 16)
      bar([x, y, z], [x * 1.12, y, z], metal, 0.238)
      bar([x * 1.12, y, z], [x * 1.16, y, z], paint, 0.109)
      box(paint, x, 0.705, z, 0.29, 0.078, 1.03, 0.035)
    }
  }
  k.finish(root, 'Lost survey truck')
  return root
}
const locations = {
  liwa: [-178, 242],
  lahbab: [298, 149],
  badayer: [-212, -178],
  fossilrock: [-198, 114],
}
export function journey(g, tr) {
  let complete = false,
    vehicle,
    region,
    truck,
    hull,
    nearby,
    heading,
    prompt = '',
    last = '',
    timer = 0,
    scan = 0
  let flying = 0,
    slide = 0,
    pace = 0,
    ground = 0,
    landed = 0,
    wasAir = false,
    arc = 0,
    elapsed = 0
  const text = document.createElement('div')
  text.className = 'field-note'
  text.role = 'status'
  text.hidden = true
  document.getElementById('ui').append(text)
  const normal = new Vector3(),
    axis = new Vector3(0, 1, 0),
    point = new Vector3()
  const free = () => !g.settings.duneBash && !g.lap && !g.karak && !g.challenge
  const say = (line, duration = 2.4) => {
    prompt = line
    timer = duration
  }
  function win(id, k) {
    if (!award(id, k)) return
    if (id === vehicle) complete = mastery(id) === 3
    const masteryJob = challenges.find((a) => a[0] === k)
    const title = masteryJob
      ? tr('Mastery ', 'الإتقان ') + mastery(id) + '/3'
      : tr(...treasures.find((a) => a[0] === k).slice(1))
    say('✓ ' + title + ' · +50 XP')
  }
  function place() {
    if (hull) {
      if (hull.isValid()) g.world.removeCollider(hull, false)
      hull = null
    }
    if (truck) truck.visible = false
    if (!free() || !locations[region]) return
    if (!truck) {
      truck = g.relic = relic()
      g.rig.scene.add(truck)
    }
    const [a, b] = locations[region]
    const height = footing(g, a, b, normal, true)
    truck.position.set(a, height - 0.08, b)
    truck.quaternion
      .setFromUnitVectors(axis, normal)
      .multiply(new Quaternion().setFromAxisAngle(axis, 0.71))
    truck.visible = true
    const sim = g.scenerySim
    point.set(0, 0.51, 0).applyQuaternion(truck.quaternion).add(truck.position)
    hull = g.world.createCollider(
      sim.ColliderDesc.cuboid(0.89, 0.76, 2.11)
        .setTranslation(point.x, point.y, point.z)
        .setRotation(truck.quaternion)
        .setFriction(0.6),
    )
  }
  // Make the discovery mesh and collider before the opening render.
  region = g.settings.region
  heading = free()
  if (heading) place()
  // Award the stamp on capture.
  const capture = g.photo.capture?.bind(g.photo)
  if (capture)
    g.photo.capture = async (...args) => {
      const camera = g.chase.camera
      let framed = false
      if (free() && g.photo.active) {
        camera.updateMatrixWorld()
        for (const poi of g.regionPois()) {
          point.set(poi.x, g.groundAt(poi.x, poi.z) + 2, poi.z)
          if (point.distanceToSquared(camera.position) > 125 ** 2) continue
          point.project(camera)
          if (
            Math.abs(point.x) < 0.74 &&
            Math.abs(point.y) < 0.78 &&
            Math.abs(point.z) < 1
          ) {
            framed = true
            break
          }
        }
      }
      const image = await capture(...args)
      if (framed && image) win(region, 'camera')
      return image
    }
  return (dt) => {
    if (
      g.paused ||
      g.photo.active ||
      g.choosing ||
      g.highlights?.active ||
      g.extreme.destroyed ||
      !g.finish.element.hidden
    ) {
      text.hidden = true
      return
    }
    const body = g.settings.vehicle.body
    if (region !== g.settings.region || heading !== free()) {
      region = g.settings.region
      heading = free()
      place()
      nearby = null
      scan = 0
      arc = 0
    }
    if (body !== vehicle) {
      vehicle = body
      complete = mastery(body) === 3
      flying = slide = pace = ground = landed = 0
      wasAir = false
    }
    if (dt <= 0) return
    elapsed += dt
    const t = g.vehicle.telemetry,
      p = g.curPos
    const safe = !t.airborne && t.wheelsOnGround >= 2 && !t.rolledOver
    const carving = safe && t.forwardSpeed > 9 && Math.abs(t.slipAngle) > 0.24
    if (!complete) {
      pace = safe && t.speedKph >= 95 ? pace + dt : 0
      slide = carving ? slide + dt : 0
      if (t.airborne) {
        flying += Math.max(0, t.forwardSpeed) * dt
        ground = 0
      } else if (wasAir) {
        landed = flying
        flying = 0
      }
      wasAir = t.airborne
      if (
        !safe ||
        g.wear.cool ||
        Math.abs(t.rollAngle) > 0.46 ||
        t.forwardSpeed < 5
      )
        landed = 0
      else ground += dt
      if (pace >= 3) win(body, 'pace')
      if (slide >= 1.5) win(body, 'slide')
      if (landed >= 12 && ground > 0.32) win(body, 'air')
    }
    if (free()) {
      scan -= dt
      if (scan <= 0) {
        scan = 0.25
        const near = g
          .regionPois()
          .find((o) => (p.x - o.x) ** 2 + (p.z - o.z) ** 2 < 70 ** 2)
        if (near && nearby !== near && !passport.won[region + 'arc'])
          say(tr('Local dare · Drift 15 m', 'تحدٍ محلي · انزلق ١٥ م'), 3)
        else if (near && nearby !== near && !passport.won[region + 'camera'])
          say(
            tr('Photo hunt · Frame this landmark', 'تحدي الصور · صوّر المعلم'),
            3,
          )
        nearby = near
        if (truck?.visible && !passport.won[region + 'relic']) {
          const distance = truck.position.distanceTo(p)
          if (distance < 16) win(region, 'relic')
          else if (distance < 94 && elapsed >= 4 && !timer && !nearby) {
            say(tr('Lost truck · Check the map', 'مركبة مفقودة · انظر للخريطة'))
            elapsed = -8
          }
        }
      }
      arc = carving && nearby ? arc + t.speed * dt : 0
      if (arc > 15) win(region, 'arc')
    }
    if (timer > 0) timer = Math.max(0, timer - dt)
    const hide =
      timer <= 0 ||
      g.wear.notice > 0 ||
      g.skillLine?.points > 0 ||
      g.karak?.run.left <= 10
    if (text.hidden !== hide) text.hidden = hide
    if (prompt !== last) text.textContent = last = prompt
  }
}
