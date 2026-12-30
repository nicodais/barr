import { seatStone } from './scenery-contacts.js'
import { Vector3 } from 'three/webgpu'

// Match the diagonal and linear interpolation of the nearby collision mesh.
// Query the analytic dune only while its tile is still in the streaming queue.
// Sampling the original curve at x,z can leave small pebbles above a crest.
export function footing(g, x, z, normal, driving = false) {
  const cx = Math.floor(x / 128),
    cz = Math.floor(z / 128)
  const chunk = g.terrain.chunks.get(cx + ',' + cz)
  const grid = chunk?.mesh?.geometry
  // A large fixed obstacle must stay on its final heightfield even if
  // the scenery is created before the high-detail mesh arrives.
  const res = driving ? 0 : grid?.userData.resolution
  // Traffic also runs on the 16 m outer ring. Its triangles can sit
  // several metres above or below the smooth procedural dune.
  if (!res && !normal && !driving) {
    const outer = g.terrain.distant?.height?.(cx, cz, x, z)
    return outer ?? g.groundAt(x, z)
  }
  const step = res ? 128 / res : 2
  const u = (x - cx * 128) / step,
    v = (z - cz * 128) / step
  const i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j
  let lo, corner, hi
  if (driving && chunk?.heights) {
    const k = i * 65 + j
    lo = chunk.heights[k]
    corner = chunk.heights[k + (a > b ? 65 : 1)]
    hi = chunk.heights[k + 66]
  } else if (res) {
    const p = grid.attributes.position.array,
      s = (res + 1) * 3,
      k = i * s + j * 3 + 1
    lo = p[k]
    corner = p[k + (a > b ? s : 3)]
    hi = p[k + s + 3]
  } else {
    const X = cx * 128 + i * step,
      Z = cz * 128 + j * step
    lo = g.groundAt(X, Z)
    corner = a > b ? g.groundAt(X + step, Z) : g.groundAt(X, Z + step)
    hi = g.groundAt(X + step, Z + step)
  }
  const dx = a > b ? corner - lo : hi - corner
  const dz = a > b ? hi - corner : corner - lo
  normal?.set(-dx, step, -dz).normalize()
  return lo + a * dx + b * dz
}

const normal = new Vector3(),
  up = new Vector3(0, 1, 0)

// A tea stall includes its mat, crate and banner. The waiting customers
// are offset from their destination, so protect the rail, not the centre
// of the whole landmark. Leave the surrounding desert undisturbed.
export function servicePads(sites = []) {
  const pads = []
  for (const site of sites) {
    if (site.id === 'teastand') {
      pads.push({ x: site.x, z: site.z, r: 2.65 })
    } else if (site.service) {
      const rail = site.service.contacts[0]
      pads.push({
        x: site.x + rail.x,
        z: site.z + rail.z,
        r: Math.hypot(rail.hx, rail.hz),
      })
    }
  }
  return pads
}

// The two scatter streams have different cell sizes but feed the same
// tyre queries. Leave space for the edge of the rock or shrub as well.
export function onServicePad(pads, x, z, scale) {
  for (let j = 0; j < pads.length; j++) {
    const pad = pads[j]
    if ((x - pad.x) ** 2 + (z - pad.z) ** 2 < (pad.r + scale * 0.58) ** 2)
      return true
  }
  return false
}

// Reserve the footprint before generating poses, shadows or contacts.
// Check each streamed cell only once, including already loaded cells.
function clearPads(chunk, pads) {
  let count = 0
  for (let i = 0; i < chunk.length; i++) {
    const p = chunk[i]
    if (!onServicePad(pads, p.x, p.z, p.scale)) chunk[count++] = p
  }
  chunk.length = count
  chunk.cleared = true
}

// An edge repair only changes the outermost triangle strip. The
// coarsest repairable tile is 16 x 16, with 8 m between samples.
export function interior(x, z) {
  return (
    Math.abs(x - 128 * Math.floor(x / 128) - 64) < 56 &&
    Math.abs(z - 128 * Math.floor(z / 128) - 64) < 56
  )
}
export function groundRevision(chunk, inside) {
  return (inside ? chunk?.coreRevision : null) ?? chunk?.revision ?? 0
}

// Place all streamed instances at the mesh, including the originals whose
// procedural geometry used to have its pivot above ground. The new scans
// have a base pivot. Rock burial scales with size, not a fixed world offset.
export function seatScatter(g) {
  const s = g.scatter
  const meshes = Object.values(s.meshes)
  const occupied = new Map()
  let revision = -1,
    sites,
    pads = []
  function place(rock, m, version) {
    if (!rock.pose || rock.version !== version) {
      rock.version = version
      const { x, z, rotation, species } = rock
      const cut =
        species === 'rock' ? 0.12 : species === 'gravel' ? 0.045 : 0.049
      const stretch =
        species === 'rock' ? 0.86 + 0.16 * Math.sin(rotation * 8) : 1
      if (species === 'rock' && !rock.pose)
        seatStone(g, rock, m.geometry, stretch, cut)
      const scale = rock.scale
      const y = footing(g, x, z, normal) - scale * cut
      const o = s.dummy
      o.position.set(x, y, z)
      if (species === 'grass' || species === 'bush')
        normal.lerp(up, 0.75).normalize()
      o.quaternion.setFromUnitVectors(up, normal)
      o.rotateY(rotation)
      // Irregular flattish stones blend into the apron; avoid identical
      // round silhouettes repeating across an entire hillside.
      o.scale.set(scale, scale * stretch, scale)
      o.updateMatrix()
      if (rock.pose) rock.pose.copy(o.matrix)
      else rock.pose = o.matrix.clone()
    }
    m.setMatrixAt(rock.slot, rock.pose)
  }
  function append(chunk) {
    if (pads.length && chunk.length && !chunk.cleared) clearPads(chunk, pads)
    for (const rock of chunk) {
      const m = s.meshes[rock.species]
      rock.seated = m.count < m.instanceMatrix.count
      if (!rock.seated) continue
      rock.slot = m.count++
      rock.tile ??= Math.floor(rock.x / 128) + ',' + Math.floor(rock.z / 128)
      rock.inside ??= interior(rock.x, rock.z)
      let row = occupied.get(rock.tile)
      if (!row) {
        const tile = g.terrain.chunks.get(rock.tile)
        row = {
          revision: groundRevision(tile, false),
          core: groundRevision(tile, true),
          rocks: [],
        }
        occupied.set(rock.tile, row)
      }
      row.rocks.push(rock)
      place(rock, m, rock.inside ? row.core : row.revision)
    }
  }
  function publish() {
    for (const m of meshes) m.instanceMatrix.needsUpdate = true
  }
  let added = false
  s.appendCell = (chunk) => {
    append(chunk)
    added = true
  }
  const rebuild = () => {
    revision = g.terrain.revision
    const next = g.regionPois?.()
    if (sites !== next) {
      sites = next
      pads = servicePads(next || [])
    }
    occupied.clear()
    for (const m of meshes) m.count = 0
    for (const chunk of s.cells.values()) append(chunk)
    publish()
    added = false
  }
  const update = s.update.bind(s)
  s.update = (x, z) => {
    update(x, z)
    // A single changed tile need not resubmit a whole disc of scenery.
    if (revision !== g.terrain.revision) {
      revision = g.terrain.revision
      for (const [key, row] of occupied) {
        const tile = g.terrain.chunks.get(key)
        const next = groundRevision(tile, false)
        if (next === row.revision) continue
        row.revision = next
        row.core = groundRevision(tile, true)
        for (const rock of row.rocks) {
          const version = rock.inside ? row.core : next
          if (rock.version === version) continue
          place(rock, s.meshes[rock.species], version)
          added = true
        }
      }
    }
    if (added) {
      publish()
      added = false
    }
  }
  s.rebuildInstances = rebuild
  rebuild()
}
