import { seatStone } from './scenery-contacts.js'
import { Vector3 } from 'three/webgpu'

// Match the diagonal and linear interpolation of the nearby collision mesh.
// Query the analytic dune only while its tile is still in the streaming queue.
// Sampling the original curve at x,z can leave small pebbles above a crest.
export function footing(g, x, z, normal) {
  const cx = Math.floor(x / 128),
    cz = Math.floor(z / 128)
  const chunk = g.terrain.chunks.get(cx + ',' + cz)
  const grid = chunk?.mesh?.geometry
  const res = grid?.userData.resolution
  // Traffic also runs on the 16 m outer ring. Its triangles can sit
  // several metres above or below the smooth procedural dune.
  if (!res && !normal) {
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
  if (res) {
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
  const rebuild = () => {
    revision = g.terrain.revision
    const next = g.regionPois?.()
    if (sites !== next) {
      sites = next
      pads = servicePads(next || [])
    }
    occupied.clear()
    for (const mesh of meshes) mesh.count = 0
    for (const chunk of s.cells.values()) {
      if (pads.length && chunk.length && !chunk.cleared) clearPads(chunk, pads)
      for (const rock of chunk) {
        const m = s.meshes[rock.species]
        rock.seated = m.count < m.instanceMatrix.count
        if (!rock.seated) continue
        rock.tile ??= Math.floor(rock.x / 128) + ',' + Math.floor(rock.z / 128)
        let version = occupied.get(rock.tile)
        if (version === undefined) {
          version = g.terrain.chunks.get(rock.tile)?.revision || 0
          occupied.set(rock.tile, version)
        }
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
        m.setMatrixAt(m.count++, rock.pose)
      }
    }
    for (const m of meshes) m.instanceMatrix.needsUpdate = true
  }
  const update = s.update.bind(s)
  s.update = (x, z) => {
    if (revision !== g.terrain.revision) {
      revision = g.terrain.revision
      for (const [tile, v] of occupied)
        if (v !== (g.terrain.chunks.get(tile)?.revision || 0)) {
          s.dirty = true
          break
        }
    }
    update(x, z)
  }
  s.rebuildInstances = rebuild
  rebuild()
}
