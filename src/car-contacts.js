import { Vector3, Quaternion } from 'three/webgpu'
import { carSample } from './medal-lines.js'

// Half dimensions including tyres, without the mirrors or flags. The origin
// in the recordings is the sprung body, a little forward of the rear bumper.
const sizes = [
  [1.01, 0.79, 2.54, -0.07],
  [1.02, 0.84, 2.55, -0.13],
  [0.94, 0.67, 1.68, 0],
]
const tickRate = 60
const history = 60 * 24
function slot(i) {
  return {
    i,
    body: null,
    collider: null,
    now: carSample(),
    next: carSample(),
    offset: new Vector3(),
    kick: new Vector3(),
    record: new Float32Array(history * 3),
    keys: new Int32Array(history).fill(-1),
  }
}

// Regular traffic is drawn once per frame. Move through its previous and
// next poses over the actual number of physics ticks in this frame. Applying
// a whole 30 Hz frame on one 60 Hz tick would double the impact speed.
export function trafficStep(proxies, remaining) {
  const fraction = 1 / Math.max(1, remaining)
  for (const t of proxies.values()) {
    const a = t.actor
    if (a.kind !== 'vehicle') continue
    const dst = (t.position ??= new Vector3())
    const facing = (t.facing ??= new Quaternion())
    const p = t.body.translation()
    dst.copy(p).lerp(a, fraction)
    const q = a.rotation
    if (q) {
      facing.copy(t.body.rotation()).slerp(q, fraction)
      t.body.setNextKinematicRotation(facing)
    }
    t.body.setNextKinematicTranslation(dst)
  }
}

// Run the timed cars at the same fixed rate as the player. Let Rapier resolve
// the bumper or side contact, then damp a short deflection back to the racing
// line. Keep the racing clock independent of how often the player makes contact.
export function carContacts(g) {
  const sim = g.scenerySim,
    world = g.world
  const slots = sizes.map((_, i) => slot(i))
  const stats = { hits: 0, peak: 0, kind: '', active: 0 }
  const up = new Vector3(),
    normal = new Vector3()
  let previous = -1,
    run = null,
    subject,
    impulse = 0,
    strongest = 0,
    cooldown = 0
  function remove(s) {
    if (s.body) world.removeRigidBody(s.body)
    s.body = s.collider = null
    s.offset.set(0, 0, 0)
    s.kick.set(0, 0, 0)
  }
  function reset() {
    previous = -1
    stats.active = 0
    for (const s of slots) remove(s)
  }
  function clear() {
    reset()
    for (const s of slots) s.keys.fill(-1)
    run = null
  }
  function create(s) {
    const [w, h, l, z] = sizes[s.i],
      r = 0.14
    const p = s.now.position
    const hull = (s.hull ??= sim.ColliderDesc.roundCuboid(
      w - r,
      h - r,
      l - r,
      r,
    )
      .setTranslation(0, 0.045, z)
      .setFriction(0.22)
      .setRestitution(0.045))
    // A restart or switching rivals on can put two bodies in the same
    // space. Only on initial placement, wait for the bumpers to separate
    // instead of ejecting the player with a penetration correction.
    if (p.distanceToSquared(g.curPos) < 36) {
      const centre = up.set(0, 0.045, z).applyQuaternion(s.now.rotation).add(p)
      if (
        g.vehicle.collider.shape.intersectsShape(
          g.curPos,
          g.vehicle.body.rotation(),
          hull.shape,
          centre,
          s.now.rotation,
        )
      )
        return
    }
    const desc = sim.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(p.x, p.y, p.z)
      .setRotation(s.now.rotation)
    s.body = world.createRigidBody(desc)
    s.collider = world.createCollider(hull, s.body)
  }
  function place(s, line, clock, next, dt) {
    if (clock >= line.duration) {
      if (s.body) remove(s)
      return
    }
    line.sample(clock, s.now)
    const gap = s.now.position.distanceToSquared(g.curPos)
    if (gap > (s.body ? 48 * 48 : 36 * 36)) {
      if (s.body) remove(s)
      return
    }
    if (!s.body) create(s)
    if (!s.body) return
    stats.active++
    line.sample(next, s.next)
    // Only take the impact in the plane of the road, also on banked dunes.
    up.set(0, 1, 0).applyQuaternion(s.next.rotation)
    s.kick
      .addScaledVector(s.offset, -42 * dt)
      .multiplyScalar(Math.exp(-10 * dt))
    s.offset.addScaledVector(s.kick, dt).projectOnPlane(up).clampLength(0, 0.88)
    s.next.position.add(s.offset)
    s.body.setNextKinematicTranslation(s.next.position)
    s.body.setNextKinematicRotation(s.next.rotation)
    const key = Math.round(next * tickRate),
      idx = key % history
    s.keys[idx] = key
    s.offset.toArray(s.record, idx * 3)
  }
  function before(dt) {
    cooldown = Math.max(0, cooldown - dt)
    const pairs = g.extremeCollisions?.proxies
    if (pairs?.size) trafficStep(pairs, Math.floor((g.accumulator + 1e-7) / dt))
    const sprint = g.sprint,
      active = sprint?.run,
      lines = sprint?.pack?.lines
    if (!lines || !active || active.done || g.extreme.destroyed || g.choosing) {
      if (previous >= 0) reset()
      return
    }
    if (active !== run) {
      clear()
      run = active
    }
    const clock = active.clock
    // A two-second recovery penalty is a cut, not two seconds of travel
    // to be replayed in one step. Never sweep the pack through the grid.
    if (previous >= 0 && Math.abs(clock - previous) > dt * 1.5) reset()
    const input = g.input.vehicle
    const moving =
      active.started || Math.max(input.throttle, input.brake) >= 0.03
    previous = clock + (moving ? dt : 0)
    stats.active = 0
    for (const s of slots) place(s, lines[s.i], clock, previous, dt)
  }
  function manifold(m, flipped) {
    let strength = 0
    for (let j = 0; j < m.numContacts(); j++) strength += m.contactImpulse(j)
    if (strength > impulse) {
      impulse = strength
      normal.copy(m.normal()).multiplyScalar(flipped ? -1 : 1)
    }
  }
  function impact(other, kind, s) {
    impulse = 0
    world.contactPair(g.vehicle.collider, other, manifold)
    const force = impulse / Math.max(1, g.vehicle.tuning.mass)
    if (force < 0.24) return
    if (s) {
      // Keep the initial shove bounded even on a head-on collision.
      s.kick
        .addScaledVector(normal, Math.min(7.5, force * 0.62))
        .clampLength(0, 8)
    }
    if (force > strongest) {
      strongest = force
      subject = kind
    }
  }
  function after() {
    const pairs = g.extremeCollisions?.proxies
    if (!stats.active && !pairs?.size) return
    strongest = 0
    for (const s of slots) if (s.collider) impact(s.collider, 'medal', s)
    if (pairs?.size)
      for (const t of pairs.values())
        if (t.actor.kind === 'vehicle') impact(t.collider, t.source, null)
    if (strongest > 0.24) {
      stats.peak = Math.max(stats.peak, strongest)
      stats.kind = subject
      if (cooldown <= 0) {
        stats.hits++
        cooldown = 0.19
        const sound = g.sceneryResponse?.stats
        if (sound)
          sound.knock = Math.max(
            sound.knock,
            Math.min(1, 0.31 + strongest * 0.095),
          )
      }
    }
  }
  function render(i, time, p) {
    const key = Math.round(time * tickRate),
      idx = key % history,
      s = slots[i]
    if (s.keys[idx] !== key) return
    p.position.x += s.record[3 * idx]
    p.position.y += s.record[3 * idx + 1]
    p.position.z += s.record[3 * idx + 2]
  }
  return { before, after, clear, reset, render, stats }
}
