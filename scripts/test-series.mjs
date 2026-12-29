import assert from 'node:assert/strict'
import { sectors } from '../src/splits.js'
import { nextCut } from '../src/circuits.js'
import { restore, stampCount } from '../src/club.js'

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
    assert.equal(stamp('tour', v), null)
  assert.equal(stamp('__proto__', 1), null)
  assert.equal(writes, 0)
  const bronze = stamp('tour', 1)
  assert.equal(bronze.credits, 55)
  assert.equal(bronze.xp, 35)
  assert.equal(writes, 1)
  const gold = stamp('tour', 3)
  assert.equal(gold.skin, 4)
  assert.equal(gold.credits, 220)
  assert.equal(gold.xp, 70)
  for (let i = 0; i <= 3; i++) assert.equal(stamp('tour', i), null)
  assert.equal(writes, 2)
  const skins = [gold.skin]
  for (const mode of disciplines.slice(1)) {
    const next = stamp(mode, 3)
    if (next.skin > 0) skins.push(next.skin)
    assert.equal(stamp(mode, 3), null)
  }
  assert.deepEqual(skins, [4, 5, 6, 7])
  assert.equal(stampCount(career), 21)
  assert.equal(stampCount(restore(JSON.parse(stored))), 21)
  assert.equal(career.xp, 35 * 21)
  assert.equal(career.cash, 450 + 7 * 275)
  assert.equal(writes, 8)
  globalThis.localStorage.setItem = () => {
    throw Error('denied')
  }
  const guest = await import('../src/club.js?series-guest')
  assert.equal(guest.stamp('sprint', 3)?.saved, undefined)
  stored = undefined
  const blocked = await import('../src/club.js?series-no-storage')
  assert.equal(blocked.stamp('sprint', 3).saved, false)
  assert.equal(blocked.stamp('sprint', 3), null)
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
