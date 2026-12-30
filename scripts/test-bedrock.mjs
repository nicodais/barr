import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {
  formation,
  formationIndex,
  mobileGrid,
  groundStone,
  cliffRanges,
} from '../src/geology.js'
import { fieldHash } from '../src/field.js'
import { rockShade, stoneCover } from '../src/rock-shade.js'
import { packSurface } from '../src/landmark-batch.js'

// Exercise the entire seed range, including placements suppressed by POIs.
// A compressed underside is below the sand. Nothing in either draw range
// can protrude beyond the margin checked by inCorridor at placement.
for (const layout of [undefined, mobileGrid]) {
  const shared = formationIndex(undefined, layout)
  const index = cliffRanges(shared, layout).index
  const sectors = layout?.sectors ?? 60,
    bands = layout?.bands ?? 26
  const a = new T.Vector3(),
    b = a.clone(),
    c = a.clone(),
    cross = a.clone()
  const floor = (x, z) =>
    0.27 * x + 0.28 * z + 2 * Math.sin(0.07 * x + 0.18 * z)
  let calls = 0
  const ground = {
    groundAt(x, z) {
      calls++
      return floor(x, z)
    },
  }
  const errors = []
  const tones = [0xd7b295, 0xe6ccb2, 0xd7a387, 0xd1aa94]
  for (const [style, tint] of tones.entries()) {
    for (let i = 0; i < 31; i++) {
      const seed = 122 + i + style * 305
      const radius = 18 + fieldHash(seed, 2) * 27
      const height =
        radius * (0.49 + fieldHash(seed, 15) * (style === 1 ? 1.44 : 0.62))
      const angle = fieldHash(seed, 17, 1205) * Math.PI * 2
      const cos = Math.cos(angle),
        sin = Math.sin(angle)
      const bank = {
        feet: new Float64Array(sectors),
        height: (u, v) =>
          ground.groundAt(u * cos + v * sin, v * cos - u * sin) + 1.3,
      }
      const geo = formation(
        radius,
        height,
        seed,
        fieldHash,
        tint,
        shared,
        false,
        style,
        bank,
        layout,
      )
      const p = geo.attributes.position
      const peak = new T.Mesh(geo)
      peak.rotation.y = angle
      peak.position.y = -1.3
      peak.updateMatrix()
      const rim = groundStone(ground, peak, layout, bank)
      const cols = rim.length / 2
      assert.equal(cols, sectors + 1)
      assert.equal(p.count, (bands + 1) * cols + 1)
      for (let k = 0; k < p.count; k++) {
        a.fromBufferAttribute(p, k)
        assert.ok(Math.hypot(a.x, a.z) < radius * 1.28)
        if (k < cols) assert.ok(a.y < -radius)
        if (k >= cols && k < (bands - 3) * cols)
          assert.ok(a.y > p.getY(k - cols) + height * 0.002)
      }
      for (let k = 0; k < index.count; k += 3) {
        const first = index.getX(k)
        a.fromBufferAttribute(p, first)
        b.fromBufferAttribute(p, index.getX(k + 1)).sub(a)
        c.fromBufferAttribute(p, index.getX(k + 2)).sub(a)
        cross.crossVectors(b, c)
        assert.ok(cross.lengthSq() > 1e-7)
        // The top can dip toward a fault, but must still face skyward.
        if (first >= (bands - 3) * cols) assert.ok(cross.y > 0)
      }
      for (let k = 0; k < p.count - 1; k += cols)
        for (const attr of Object.values(geo.attributes)) {
          a.fromBufferAttribute(attr, k)
          b.fromBufferAttribute(attr, k + cols - 1)
          assert.ok(a.distanceTo(b) < 1e-5)
        }
      for (let col = 0; col < cols - 1; col++) {
        a.fromBufferAttribute(p, col).applyMatrix4(peak.matrix)
        for (let k = col + cols; k < p.count - 1; k += cols) {
          b.fromBufferAttribute(p, k).applyMatrix4(peak.matrix)
          if (b.y < floor(b.x, b.z)) {
            a.copy(b)
            continue
          }
          for (let j = 0; j < 14; j++) {
            c.lerpVectors(a, b, 0.5)
            if (c.y < floor(c.x, c.z)) a.copy(c)
            else b.copy(c)
          }
          errors.push(Math.hypot(rim[2 * col] - c.x, rim[2 * col + 1] - c.z))
          break
        }
      }
      packSurface(geo)
      assert.equal(geo.attributes.color.array.BYTES_PER_ELEMENT, 2)
      peak.material.dispose()
      geo.dispose()
    }
  }
  errors.sort((x, y) => x - y)
  assert.equal(errors.length, sectors * 124)
  const p95 = errors[Math.floor(0.95 * errors.length)]
  assert.ok(p95 < 0.08 && errors.at(-1) < 1)
  assert.ok(calls < errors.length * 3.1)
  console.log(
    'Four regional bedrock profiles ·',
    errors.length,
    'contacts, p95',
    p95.toFixed(3),
    'm',
  )
}
// Far debris gets the same oblique silhouette on the coarse relief map.
// Reversing the sun changes the lit side without tinting the soil channels.
{
  const n = 256,
    step = 4,
    bounds = new T.Vector4(-514, -514, 1 / 1024, 1)
  const pixels = new Uint8Array(4 * n * n)
  const project = rockShade({ groundAt: () => 0 }, pixels, n, step, bounds)
  const shell = new T.BoxGeometry(6, 9, 6)
  const r = {
    shell: shell.attributes.position.array,
    matrix: new T.Matrix4().makeTranslation(80, 4, 0),
    x: 80,
    z: 0,
    floor: 0,
    radius: 4,
    height: 8.5,
  }
  const rim = Float32Array.of(296, 0, 300, 0)
  function sample(direction, eyeX = 0) {
    pixels.fill(0)
    const sun = new T.Vector3(direction, 0.3, 0).normalize()
    stoneCover(
      { chaseRocks: [r], peaks: [{ rim }] },
      pixels,
      n,
      step,
      bounds,
      new T.Vector3(eyeX, 0, 0),
      project,
      sun,
    )
    assert.ok(pixels.every((v, i) => i % 4 === 1 || !v))
    const at = (x) => pixels[(128 * n + 128 + x / step) * 4 + 1]
    assert.ok(at(300) > 0)
    return [at(64), at(96)]
  }
  const east = sample(1),
    west = sample(-1)
  assert.ok(east[0] > 120 && west[1] > 120)
  assert.equal(east[1] + west[0], 0)
  assert.deepEqual(sample(1, 80), [0, 0])
  shell.dispose()
}
