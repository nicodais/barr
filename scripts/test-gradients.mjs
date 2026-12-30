import { contactTexel } from '../src/stream.js'
import assert from 'node:assert/strict'

// Exercise the complete range of signed byte differences in both axes.
// A freshly allocated neighbour can still be zero before its first upload.
{
  const pixels = new Uint8Array(5 * 5 * 4)
  for (let h = 1; h <= 255; h++)
    for (let other = 0; other <= 255; other++) {
      pixels[12 * 4] = 0
      pixels[10 * 4] = pixels[14 * 4] = pixels[2 * 4] = pixels[22 * 4] = other
      contactTexel(pixels, 5, 12, ((h - 128) * 0.12) / 127, 1)
      const left = 128 + Math.round((other - h) * 0.48)
      const right = 128 + Math.round((h - other) * 0.48)
      assert.equal(pixels[11 * 4 + 2], left)
      assert.equal(pixels[13 * 4 + 2], right)
      assert.equal(pixels[7 * 4 + 3], left)
      assert.equal(pixels[17 * 4 + 3], right)
    }
}
for (const n of [7, 193]) {
  const pixels = new Uint8Array(n * n * 4)
  for (let j = 0; j < n * n; j++) pixels.set([128, 0, 128, 128], j * 4)
  let seed = 18
  const val = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const read = (x, z) =>
    x < 0 || z < 0 || x >= n || z >= n ? 128 : pixels[(x + z * n) * 4]
  const compare = () => {
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const k = (z * n + x) * 4
        assert.equal(
          pixels[k + 2],
          128 + Math.round((read(x - 1, z) - read(x + 1, z)) * 0.48),
        )
        assert.equal(
          pixels[k + 3],
          128 + Math.round((read(x, z - 1) - read(x, z + 1)) * 0.48),
        )
      }
  }
  for (let i = 0; i < n * n * 3; i++) {
    const j = Math.floor(val() * n * n)
    const h = val() * 0.24 - 0.12,
      p = val()
    contactTexel(pixels, n, j, h, p)
    assert.equal(pixels[j * 4 + 1], Math.round(p * 255))
    assert.ok(Math.abs(((pixels[j * 4] - 128) * 0.12) / 127 - h) < 0.00048)
    if (i % (n * n) === 0) compare()
  }
  compare()
  for (let k = 0; k < n * n; k++) contactTexel(pixels, n, k, 0, 0)
  compare()
}
console.log(
  'Contact gradients · 111,894 height changes, arbitrary revisits, borders and erasure',
)
