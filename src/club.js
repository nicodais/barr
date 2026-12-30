import { modeIds } from './modes.js'

// Local careers are deliberately separate from the legacy garage and medals.
// All existing vehicles remain loaners. Only the workshop requires ownership.
export const machines = {
  wagon: 'Safari Wagon',
  pickup: 'Full-Size Pickup',
  buggy: 'Dune Buggy',
  moto: 'Desert Bike',
}
export const ownership = { wagon: 0, pickup: 600, buggy: 440, moto: 330 }
export const liveries = [
  ['Ember', '#ed451b', '#ffae40'],
  ['Gulf', '#107579', '#78eedb'],
  ['Pearl', '#d3deed', '#fbba55'],
  ['Night', '#633bb9', '#fb6494'],
  ['Falcon', '#182c50', '#f3bb51'],
  ['Mirage', '#0a485b', '#80fbc6'],
  ['Solar', '#bb1136', '#ffdf90'],
  ['Crown', '#e0a23c', '#191831'],
]
export const weekAt = (now = Date.now()) =>
  Math.floor((now + 3 * 86400000 + 4 * 3600000) / 604800000)
const key = 'shamal.workshop.1'
const bounded = (v, max = 1e9) =>
  Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0
export const disciplines = modeIds
export const medalTotal = disciplines.length * 3
export const unlockAt = [0, 0, 0, 0, 3, 6, 9, 12]
const retired = ['tour', 'derby', 'sprint', 'expedition', 'bash']
// Prior records remain in the save. They protect earned paints without
// counting a Style Rush medal as a Dune Bash goal or filling the new board.
export function paintProgress(p = career) {
  const prior = [...retired, 'roam', 'karak'].reduce(
    (n, id) => n + (p.stamps[id] || 0),
    0,
  )
  const previousTier = [3, 10, 18, 21].filter((n) => prior >= n).length
  return Math.max(stampCount(p), unlockAt[3 + previousTier])
}
export function openDriveMedal(id, count) {
  if (!Number.isInteger(count) || count < 1) return null
  if (id === 'free') return stamp(id, count >= 6 ? 3 : count >= 3 ? 2 : 1)
  if (id === 'sport') return stamp(id, count >= 4 ? 3 : count >= 2 ? 2 : 1)
  return null
}
export const stampCount = (p = career) =>
  disciplines.reduce((n, id) => n + (p.stamps[id] || 0), 0)
const empty = () => ({ cash: 450, xp: 0, vehicles: {}, times: {}, stamps: {} })
export function restore(data) {
  const p = empty()
  if (!data || typeof data !== 'object') return p
  p.xp = bounded(data.xp)
  p.cash = bounded(data.cash)
  for (const id of [...disciplines, ...retired])
    p.stamps[id] = bounded(data.stamps?.[id], 3)
  const paint = paintProgress(p)
  const lastSkin = unlockAt.filter((value) => paint >= value).length - 1
  for (const k of Object.keys(machines)) {
    const car = data.vehicles?.[k]
    if (!car) continue
    p.vehicles[k] = {
      owned: k === 'wagon' || !!car.owned,
      engine: bounded(car.engine, 2),
      dampers: bounded(car.dampers, 2),
      tyres: bounded(car.tyres, 2),
      skin: bounded(car.skin, lastSkin),
      plate: /^[0-9]{1,5}$/.test(car.plate) ? String(car.plate) : '',
    }
  }
  for (const [id, r] of Object.entries(data.times || {})) {
    if (
      !/^(moreeb|quarter|festival|storm|canyon)(-pro)?(-[0-9]{1,6})?$/.test(
        id,
      ) ||
      !Array.isArray(r)
    )
      continue
    p.times[id] = r
      .filter(
        (s) =>
          Number.isFinite(s?.time) &&
          s.time > 0 &&
          s.time < 6000 &&
          Object.hasOwn(machines, s.body),
      )
      .slice(0, 5)
      .map((s) => ({
        time: s.time,
        body: s.body,
        medal: bounded(s.medal, 3),
        ...(Array.isArray(s.splits) &&
        s.splits.length <= 40 &&
        s.splits.at(-1) === s.time &&
        s.splits.every((v, i, a) => Number.isFinite(v) && v > (a[i - 1] || 0))
          ? { splits: s.splits }
          : {}),
      }))
  }
  return p
}
let stored
try {
  stored = JSON.parse(localStorage.getItem(key))
} catch {}
// The lightweight menu and the lazily loaded game share one live profile,
// even if the browser doesn't allow persistent storage.
export const career = globalThis.ShamalStart?.career ?? restore(stored)
export const level = () => 1 + Math.floor(Math.sqrt(career.xp / 160))
export function garage(id) {
  if (!Object.hasOwn(machines, id)) id = 'wagon'
  return (career.vehicles[id] ??= {
    owned: id === 'wagon',
    engine: 0,
    dampers: 0,
    tyres: 0,
    skin: 0,
    plate: '',
  })
}
export function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(career))
    return true
  } catch {
    return false
  }
}
export const price = (id, k) =>
  k === 'owned' ? ownership[id] : garage(id)[k] === 0 ? 160 : 350
export function buy(id, k) {
  if (
    !Object.hasOwn(machines, id) ||
    !['owned', 'engine', 'dampers', 'tyres'].includes(k)
  )
    return false
  const car = garage(id),
    cost = price(id, k)
  if (k === 'owned' ? car.owned : !car.owned || car[k] >= 2) return false
  if (career.cash < cost) return false
  career.cash -= cost
  if (k === 'owned') car.owned = true
  else car[k]++
  persist()
  return true
}
export function reward(xp, cash = xp) {
  career.xp += Math.round(xp)
  career.cash += Math.round(cash)
  return persist()
}
// Career awards are high-water marks. A retry, a replay or a refreshed
// result never awards the same rank twice. The credits and new ranks are
// written in one storage operation to keep them together after a reload.
export function stamp(id, rank) {
  if (
    !disciplines.includes(id) ||
    !Number.isInteger(rank) ||
    rank < 1 ||
    rank > 3
  )
    return null
  const before = paintProgress(),
    old = career.stamps[id] || 0
  if (rank <= old) return null
  career.stamps[id] = rank
  const earned = rank - old
  const credits = [0, 55, 145, 275][rank] - [0, 55, 145, 275][old]
  const xp = earned * 35
  const saved = reward(xp, credits),
    count = stampCount(),
    paint = paintProgress()
  return {
    id,
    rank,
    earned,
    count,
    xp,
    credits,
    saved,
    skin: unlockAt.findIndex((n) => before < n && n <= paint),
  }
}
export function record(run, body) {
  const course = run.course,
    key = course.key || course.id
  const list = (career.times[key] ??= [])
  const best = list[0]?.time ?? Infinity
  const first = best === Infinity
  list.push({
    time: run.result,
    body: Object.hasOwn(machines, body) ? body : 'wagon',
    medal: run.medal,
    splits: run.splits?.slice(0, 40),
  })
  list.sort((a, b) => a.time - b.time)
  list.length = Math.min(list.length, 5)
  const credits = (first ? 110 : 0) + run.medal * 50 + (course.weekly ? 70 : 0)
  const xp = 55 + run.medal * 25 + (first ? 60 : 0)
  const saved = reward(xp, credits)
  return { best: best > run.result, credits, xp, saved }
}
// Runs start from base parameters even after a pressure change, so applying
// an upgrade twice cannot accumulate its multiplier. Timed standard events
// always use stock handling to preserve the meaning of existing medal times.
export function tune(g) {
  const car = g.vehicle,
    t = car.tuning
  const event = window.Desert.expedition
  const stock = !!(
    g.karak ||
    window.Desert.challenge ||
    window.Desert.karakMode ||
    g.lap ||
    (g.sprint?.active ?? window.Desert.sprint) ||
    event?.weekly
  )
  car.sandMode = !stock || !!event
  const kit = garage(g.settings.vehicle.body),
    use = kit.owned && !stock
  const boost = (car.boostLevel = use ? kit.engine : 0)
  const damper = use ? kit.dampers : 0
  const tyre = (car.treadLevel = use ? kit.tyres : 0)
  t.engineForce *= 1 + 0.0675 * boost
  t.topSpeed *= 1 + 0.026 * boost
  t.suspensionCompression *= 1 + 0.085 * damper
  t.suspensionRelaxation *= 1 + 0.067 * damper
  t.suspensionTravel += 0.025 * damper
  t.maxSuspensionForce *= 1 + 0.06 * damper
  t.sandGrip *= 1 + 0.056 * tyre
  t.sandSideGrip *= 1 + 0.046 * tyre
  t.sinkDrag *= 1 - 0.058 * tyre
  // Trail Hunt uses the long-travel free drive setup. Lower gearing helps
  // restart on a dune face at stock tyre pressures, without raising top speed.
  if (window.Desert.challenge === 'roam') {
    t.engineForce *= t.mass < 1000 ? 1.24 : 1.65
    t.climbBleed *= 0.48
    t.slopeGripLoss *= 0.64
    t.sandGrip *= 1.14
    t.sinkDrag *= 0.84
  }
  if (event?.id === 'moreeb') {
    t.engineForce *= 1.21
    t.climbBleed *= 0.63
    t.slopeGripLoss *= 0.63
  }
}
export function earnDistance(g) {
  let rolling = 0,
    skill = 0
  return (dt) => {
    if (
      g.expedition?.run.done ||
      g.karak?.duel?.turn === 2 ||
      g.paused ||
      g.choosing ||
      g.photo.active ||
      g.highlights?.active ||
      g.extreme.destroyed
    )
      return
    const t = g.vehicle.telemetry
    if (t.wheelsOnGround < 1 || t.forwardSpeed < 2) return
    const distance = Math.min(70, t.forwardSpeed) * Math.min(0.2, dt)
    rolling += distance
    if (Math.abs(t.slipAngle) > 0.16) skill += distance
    if (rolling >= 250) {
      rolling -= 250
      reward(
        12 + Math.min(12, Math.floor(skill / 6)),
        18 + Math.min(20, Math.floor(skill / 5)),
      )
      skill = 0
    }
  }
}
