// Pack only completed gate sequences. Inputs are the JSON files from
// rally-study.py --sprint --script scripts/race-line.js.
import { readFileSync, writeFileSync } from 'node:fs'
import { routes } from '../src/sprint.js'
import assert from 'node:assert/strict'
const check = process.argv[2] === '--check'
const raw = process.argv
  .slice(check ? 3 : 2)
  .map((name) => JSON.parse(readFileSync(name)))
const signed = (n, a, b) => {
  const v = Math.round(n)
  assert.ok(v >= a && v <= b, 'sample out of range ' + v)
  return v
}
for (const region of new Set(raw.map((q) => q.region))) {
  const crew = raw
    .filter((q) => q.region === region)
    .sort((a, b) => a.level - b.level)
  assert.deepEqual(
    crew.map((a) => a.body),
    ['pickup', 'wagon', 'buggy'],
  )
  const route = routes[region]
  const pieces = [Buffer.from('RUN2')]
  for (const run of crew) {
    const { splits, time, frames } = run
    assert.equal(splits.length, route.gates.length)
    assert.ok(Math.abs(time - splits.at(-1)) < 0.00001)
    const clock = route.medals[run.level]
    assert.ok(time / clock > 0.65 && time / clock < 1.35)
    const bytes = Buffer.alloc(22 + frames.length * 26)
    let pos = 0
    const word = (n) => {
      bytes.writeInt16LE(signed(n, -32768, 32767), pos)
      pos += 2
    }
    const byte = (n) => (bytes[pos++] = signed(n, 0, 255))
    word(frames.length)
    for (const t of splits) word(t * 60)
    let prev = null,
      travel = 0
    for (const frame of frames) {
      const [
        t,
        x,
        y,
        z,
        qx,
        qy,
        qz,
        qw,
        kph,
        slip,
        steer,
        fl,
        fr,
        rl,
        rr,
        mask,
        brake,
      ] = frame
      if (prev) {
        const dt = t - prev[0],
          d = Math.hypot(x - prev[1], y - prev[2], z - prev[3])
        assert.ok(dt > 0 && dt < 0.088 && d < 5, 'recovery or gap')
        travel += d
      }
      word(t * 60)
      for (const a of [x, y, z]) word(a * 48)
      for (const a of [qx, qy, qz, qw]) word(a * 32767)
      bytes.writeUInt16LE(signed(travel * 32, 0, 65535), pos)
      pos += 2
      byte(127 + Math.max(-127, Math.min(127, steer * 180)))
      for (const h of [fl, fr, rl, rr]) byte((h + 1) * 240)
      byte(mask + (Math.round(brake * 15) << 4))
      byte(Math.min(kph * 1.2, 255))
      byte(127 + Math.max(-127, Math.min(127, slip * 100)))
      prev = frame
    }
    assert.equal(bytes.length, pos)
    pieces.push(bytes)
    console.log(run.key, time.toFixed(2), '->', clock, Math.round(travel) + 'm')
  }
  const file = 'assets/field/race-' + region + '.mesh'
  const data = Buffer.concat(pieces)
  if (check) assert.ok(readFileSync(file).equals(data), region + ' has changed')
  else writeFileSync(file, data)
}
