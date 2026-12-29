import assert from 'node:assert/strict'
import { frameHistory } from '../src/frame-history.js'
const history = frameHistory()
const g = { tier: 'low' }
assert.equal(history.read(), null)
for (let i = 0; i < 2210; i++) history.push(g, 1000 / 30)
const stable = history.read()
assert.ok(Math.abs(stable.span - 12000) < 34)
assert.ok(Math.abs(stable.fps - 30) < 0.0001 && stable.p95 < 34)
for (let i = 0; i < 33; i++) history.push(g, 50)
assert.equal(history.read().p95, 50)
history.push(g, 950)
const hit = history.read()
assert.ok(hit.fps < 28 && hit.max === 950)
history.push(g, 5300, true)
history.push(g, 5300)
g.paused = true
history.push(g, 4321)
g.paused = false
history.push(g, 550)
assert.deepEqual(hit, history.read())
g.tier = 'medium'
history.push(g, 120)
assert.equal(history.read(), null)
for (let i = 0; i < 12000; i++) history.push(g, 3)
assert.equal(history.read().count, 2048)
console.log(
  'Opt-in driving frame report excludes pauses and tracks missed deadlines and true long frames.',
)
