import assert from 'node:assert/strict'
import { linkedMode } from '../src/modes.js'
import { activeChallenge } from '../src/karak-challenge.js'
import { sectors } from '../src/splits.js'
import { nextCut } from '../src/circuits.js'
import { restore, stampCount, paintProgress } from '../src/club.js'

for (const key of [
  'tour',
  'derby',
  'daily',
  'expedition',
  'rush',
  'sprint',
  'constructor',
  null,
]) {
  assert.equal(linkedMode(key), null)
}
for (const [key, id] of Object.entries({
  hunt: 'roam',
  roam: 'free',
  bash: 'sport',
  free: 'free',
  sport: 'sport',
  karak: 'karak',
})) {
  assert.equal(linkedMode(key), id)
}
assert.equal(activeChallenge('D261217-122'), null)
assert.equal(activeChallenge('W-820').region, 'wadi')
assert.equal(activeChallenge('K-٧٦٥').region, 'delivery')

// Use a fresh career to avoid altering any saves from the workshop suite.
const previous = globalThis.localStorage
let writes = 0,
  stored
globalThis.localStorage = {
  getItem: () => stored,
  setItem: (name, value) => {
    assert.equal(name, 'shamal.workshop.1')
    writes++
    stored = value
  },
}
const club = await import('../src/club.js?series-test')
try {
  const { stamp, career, disciplines, unlockAt } = club
  assert.equal(stampCount(career), 0)
  assert.equal(unlockAt.length, club.liveries.length)
  assert.equal(
    restore({ vehicles: { wagon: { skin: 3, engine: 1 } } }).vehicles.wagon
      .skin,
    3,
  )
  assert.equal(
    restore({ vehicles: { wagon: { skin: 5 } } }).vehicles.wagon.skin,
    3,
  )
  for (const v of [-1, null, 0, 0.5, 4, 100, NaN])
    assert.equal(stamp('karak', v), null)
  assert.equal(stamp('__proto__', 1), null)
  assert.equal(writes, 0)
  assert.deepEqual(disciplines, ['karak', 'roam', 'free', 'sport'])
  assert.equal(club.medalTotal, 12)
  for (const id of ['tour', 'sprint', 'derby', 'expedition', 'bash', 'daily'])
    assert.equal(stamp(id, 3), null)
  const previousCareer = restore({
    stamps: {
      tour: 3,
      derby: 3,
      sprint: 3,
      expedition: 3,
      bash: 3,
      roam: 3,
      karak: 3,
    },
    vehicles: { wagon: { skin: 7 } },
    cash: 1205,
  })
  const migrated = restore(JSON.parse(JSON.stringify(previousCareer)))
  assert.equal(stampCount(migrated), 6)
  assert.equal(migrated.stamps.bash, 3)
  assert.equal(migrated.stamps.sport, 0)
  assert.equal(migrated.vehicles.wagon.skin, 7)
  assert.equal(migrated.cash, 1205)
  assert.equal(paintProgress(migrated), 12)
  const bronze = stamp('karak', 1)
  assert.equal(bronze.credits, 55)
  assert.equal(bronze.xp, 35)
  assert.equal(writes, 1)
  const gold = stamp('karak', 3)
  assert.equal(gold.skin, 4)
  assert.equal(gold.credits, 220)
  assert.equal(gold.xp, 70)
  for (let i = 0; i <= 3; i++) assert.equal(stamp('karak', i), null)
  assert.equal(writes, 2)
  const skins = [gold.skin]
  for (const mode of disciplines.slice(1)) {
    const next = stamp(mode, 3)
    if (next.skin > 0) skins.push(next.skin)
    assert.equal(stamp(mode, 3), null)
  }
  assert.deepEqual(skins, [4, 5, 6, 7])
  assert.equal(stampCount(career), 12)
  assert.equal(stampCount(restore(JSON.parse(stored))), 12)
  assert.equal(career.xp, 35 * 12)
  assert.equal(career.cash, 450 + 4 * 275)
  assert.equal(writes, 5)
  globalThis.localStorage.setItem = () => {
    throw Error('denied')
  }
  const guest = await import('../src/club.js?series-guest')
  assert.equal(guest.stamp('roam', 3)?.saved, undefined)
  stored = undefined
  const blocked = await import('../src/club.js?series-no-storage')
  assert.equal(blocked.stamp('roam', 3).saved, false)
  assert.equal(blocked.stamp('roam', 3), null)
  for (const [id, steps] of [
    ['free', [1, 3, 6]],
    ['sport', [1, 2, 4]],
  ]) {
    assert.equal(blocked.openDriveMedal(id, 0), null)
    for (const [i, n] of steps.entries()) {
      assert.equal(blocked.openDriveMedal(id, n).rank, i + 1)
      assert.equal(blocked.openDriveMedal(id, n), null)
    }
  }
} finally {
  if (previous === undefined) delete globalThis.localStorage
  else globalThis.localStorage = previous
}
assert.deepEqual(sectors([10, 17, 24], [7, 15, 24]), [
  { time: 10, delta: 3 },
  { time: 7, delta: -1 },
  { time: 7, delta: -2 },
])
for (const previous of [[], null, [5], [7, 3], [NaN, 6]])
  assert.equal(sectors([4, 6], previous)[0].delta, null)
assert.deepEqual(
  [0, 1, 2].map((i) => Math.round(nextCut(i, 100))),
  [142, 115, 100],
)
console.log(
  'Desert Series medal awards, save migration and sector comparisons passed',
)
