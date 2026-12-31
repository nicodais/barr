// The main terrain material outlives individual chunks. Three r180 keeps a
// material disposal listener per WebGPU render object, even if its geometry
// is retired first. Keep a stable mesh, attributes and index per slot.
const pools = new WeakMap()
function pool(terrain, res) {
  let bins = pools.get(terrain)
  if (!bins) {
    bins = new Map()
    pools.set(terrain, bins)
  }
  if (!bins.has(res)) bins.set(res, [])
  return bins.get(res)
}
export function park(terrain, mesh) {
  terrain.group.remove(mesh)
  pool(terrain, mesh.geometry.userData.resolution).push(mesh)
}
export function tile(terrain, chunk, res, edges, build, Mesh) {
  const old = pool(terrain, res).pop()
  const geo = build(chunk.cx, chunk.cz, res, edges, old?.geometry, chunk)
  // Geometry buffers are recycled. Give each rebuild its own revision so
  // the ground cover can follow a new LOD or newly stitched edge.
  terrain.revision = (terrain.revision || 0) + 1
  chunk.coreRevision = chunk.revision = terrain.revision
  if (old) {
    old.material = terrain.material
    return old
  }
  geo.userData.resolution = res
  return new Mesh(geo, terrain.material)
}

// Each axis of a quarter-metre sample has five low bits within an 8 m
// block. Keep only those bits in the inner Map. This avoids storing a
// boxed world address per sample, even on the positive side of the map.
// Decode the high coordinate by division so it can cross 32-bit bounds.
const block = (key) =>
  (Math.floor(key / (32 * 65536)) - 1024) * 65536 + ((key >>> 5) & 2047) - 1024
const localMask = 0x001f001f
const address = (cell) => (cell.i + 32768) * 65536 + cell.j + 32768
const empty = new Uint32Array(new Uint8Array([128, 0, 128, 128]).buffer)[0]
class Bin extends Map {
  get(key) {
    return super.get(key & localMask)
  }
  set(key, cell) {
    return super.set(key & localMask, cell)
  }
  delete(key) {
    return super.delete(key & localMask)
  }
}

// A cell lives in exactly one block. Keep age order on the cells instead
// of duplicating every key in a second Map and moving the key every time
// the other axle deepens the same rut.
export class Tracks {
  bins = new Map()
  free = []
  size = 0
  cacheId = NaN
  cached = null
  first = null
  last = null
  take() {
    while (this.free.length) {
      const cell = this.free.pop()
      if (!cell.present && cell.motion === -1) return cell
    }
    return {
      depth: 0,
      packed: 0,
      dx: 0,
      dz: 0,
      time: 0,
      present: false,
      i: 0,
      j: 0,
      motion: -1,
      older: null,
      newer: null,
    }
  }
  // A swept tyre usually accesses the same block for dozens of cells.
  lookup(id) {
    if (this.cacheId !== id) {
      this.cacheId = id
      this.cached = this.bins.get(id)
    }
    return this.cached
  }
  get(key) {
    return this.lookup(block(key))?.get(key)
  }
  has(key) {
    return this.get(key) !== undefined
  }
  clear() {
    // A pending texel can still refer to a retired cell. Break both
    // links so one pending update cannot keep the whole run alive.
    for (let c = this.first; c; ) {
      const next = c.newer
      c.present = false
      c.older = c.newer = null
      c = next
    }
    this.first = this.last = null
    this.bins.clear()
    this.cached = null
    this.cacheId = NaN
    this.size = 0
  }
  unlink(c) {
    if (c.older) c.older.newer = c.newer
    else this.first = c.newer
    if (c.newer) c.newer.older = c.older
    else this.last = c.older
  }
  set(key, cell) {
    const id = block(key)
    let bin = this.lookup(id)
    const old = bin?.get(key)
    if (old === cell) {
      if (this.last === cell) return this
      this.unlink(cell)
    } else {
      if (!bin) {
        bin = new Bin()
        this.bins.set(id, bin)
        this.cached = bin
      }
      if (old) {
        this.unlink(old)
        old.older = old.newer = null
        old.present = false
      } else this.size++
      cell.present = true
      cell.i = Math.floor(key / 65536) - 32768
      cell.j = (key & 65535) - 32768
      bin.set(key, cell)
    }
    cell.older = this.last
    cell.newer = null
    if (this.last) this.last.newer = cell
    else this.first = cell
    this.last = cell
    // Retire just the oldest cell per insertion. Sweeping a full batch
    // during a single tyre stamp caused periodic work spikes at capacity.
    if (this.size > 24000) this.remove(this.first)
    return this
  }
  remove(cell) {
    const key = address(cell)
    const id = block(key)
    const bin = this.bins.get(id)
    bin.delete(key)
    if (!bin.size) {
      this.bins.delete(id)
      if (this.cacheId === id) this.cached = null
    }
    this.unlink(cell)
    cell.older = cell.newer = null
    cell.present = false
    this.size--
    // A still-settling mark remains owned by its transport event.
    if (this.free.length < 640 && cell.motion === -1) this.free.push(cell)
  }
  delete(key) {
    const cell = this.get(key)
    if (!cell) return false
    this.remove(cell)
    return true
  }
  *values() {
    for (let c = this.first; c; ) {
      const next = c.newer
      yield c
      c = next
    }
  }
  *keys() {
    for (const c of this.values()) yield address(c)
  }
  *[Symbol.iterator]() {
    for (const c of this.values()) yield [address(c), c]
  }
}
// A turn through soft sand touches the same texel several times on a
// single tick. Keep one slot per changed address and the last cell written.
// A partial upload can then use the cell directly, without recreating a
// Set or looking up the world key for each settling grain.
export class DirtyTexels {
  constructor(n) {
    const Index = n * n < 65535 ? Uint16Array : Uint32Array
    this.address = new Index(n * n)
    this.slot = new Index(n * n)
    this.cells = []
    this.size = 0
    this.n = n
  }
  add(i, cell) {
    let k = this.slot[i]
    if (!k) {
      this.address[this.size] = i
      this.slot[i] = k = ++this.size
    }
    this.cells[k - 1] = cell
    return this
  }
  has(i) {
    return !!this.slot[i]
  }
  clear() {
    for (let j = 0; j < this.size; j++) {
      this.slot[this.address[j]] = 0
      this.cells[j] = null
    }
    this.size = 0
  }
  flush(bed) {
    const n = this.n
    const rows = bed.texture?.sandRows?.dirty
    const x0 = Math.round(bed.cx * 4) - (n - 1) * 0.5
    const z0 = Math.round(bed.cz * 4) - (n - 1) * 0.5
    for (let j = 0; j < this.size; j++) {
      const dest = this.address[j]
      if (rows) rows[Math.floor(dest / n)] = 1
      const cell = this.cells[j]
      if (
        cell?.present &&
        Math.abs(cell.i - x0 - (n - 1) * 0.5) < n * 0.5 &&
        (cell.j - z0) * n + cell.i - x0 === dest
      )
        bed.writePixel(dest, cell)
      else {
        const x = x0 + (dest % n),
          z = z0 + Math.floor(dest / n)
        bed.writePixel(dest, bed.marks.get((x + 32768) * 65536 + z + 32768))
      }
    }
  }
  *[Symbol.iterator]() {
    for (let j = 0; j < this.size; j++) yield this.address[j]
  }
}
export function localTracks(bed) {
  const marks = (bed.marks = new Tracks())
  const pixels = new Uint32Array(
    bed.pixels.buffer,
    bed.pixels.byteOffset,
    bed.pixels.byteLength / 4,
  )
  const n = bed.uniforms.uContactSize.value
  bed.changed = new DirtyTexels(n)
  bed.upload = () => {
    pixels.fill(empty)
    const x0 = Math.round(bed.cx * 4) - (n - 1) / 2,
      z0 = Math.round(bed.cz * 4) - (n - 1) / 2
    bed.stats.cells = bed.stats.rutDepth = bed.stats.raisedEdge = 0
    while (marks.first && bed.time - marks.first.time > 240)
      marks.remove(marks.first)
    for (let x = Math.floor(x0 / 32); x <= Math.floor((x0 + n - 1) / 32); x++) {
      for (
        let z = Math.floor(z0 / 32);
        z <= Math.floor((z0 + n - 1) / 32);
        z++
      ) {
        const bin = marks.bins.get(x * 65536 + z)
        if (!bin) continue
        for (const c of bin.values()) {
          const i = c.i - x0,
            j = c.j - z0
          if (i < 0 || j < 0 || i >= n || j >= n || bed.time - c.time >= 240)
            continue
          bed.writePixel(j * n + i, c)
          bed.stats.cells++
        }
      }
    }
    bed.texture.needsUpdate = true
  }
}

// Encode the *gradient* in the last two channels of the contact map.
// Each height write changes only the two adjacent X and two adjacent Z
// derivatives. This replaces four texture reads per fragment. The fine
// wheel layer has its own separately encoded gradients. Zero is byte 128.
// Both inputs are bytes. Precompute all 511 signed differences so a
// settling cell needs no further floating-point rounding per neighbour.
const gradient = Uint8Array.from(
  { length: 511 },
  (_, i) => 128 + Math.round((i - 255) * 0.48),
)
export function contactTexel(data, n, index, depth, pressure) {
  const k = index * 4,
    h = Math.min(255, Math.max(1, 128 + Math.round(depth * (127 / 0.12))))
  data[k + 1] = Math.round(255 * pressure)
  if (data[k] === h) return
  data[k] = h
  const x = index % n,
    stride = n * 4
  // Gradient is -(h1-h0)/.5, stored as .5/127 per byte.
  if (x > 0) data[k - 2] = gradient[255 + (x > 1 ? data[k - 8] : 128) - h]
  if (x + 1 < n)
    data[k + 6] = gradient[255 + h - (x + 2 < n ? data[k + 8] : 128)]
  if (k >= stride)
    data[k - stride + 3] =
      gradient[255 + (k >= 2 * stride ? data[k - 2 * stride] : 128) - h]
  if (k + stride < data.length)
    data[k + stride + 3] =
      gradient[
        255 + h - (k + 2 * stride < data.length ? data[k + 2 * stride] : 128)
      ]
}
