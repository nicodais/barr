import { eventContacts } from './scenery-contacts.js'
import * as T from 'three/webgpu'
import { floorOf, clamp } from './expedition-art-mesh.js'
import { sandstonePass } from './expedition-art-canyon.js'
import { dustFront } from './expedition-art-storm.js'
import { paddocks } from './expedition-art-camps.js'

// One lifetime per event, not per restart. A late vehicle or dust texture
// must not attach itself to another desert after the player has left.
export function expeditionArt(g, course, mobile) {
  const root = new T.Group()
  root.name = 'Expedition · ' + course.id
  const assets = new Set(),
    sections = [],
    jobs = [],
    motion = [],
    peaks = []
  let live = true,
    registered = null,
    previous = 0
  const site = {
    g,
    course,
    mobile,
    root,
    motion,
    peaks,
    floor: floorOf(g),
    contacts: eventContacts(g),
    own(item) {
      assets.add(item)
      return item
    },
    load(job, complete, late) {
      jobs.push(
        job
          .then((resource) => {
            if (live) complete(resource)
            else late?.(resource)
          })
          .catch((error) => {
            // The course is playable with just the built-in meshes.
            if (live) console.warn('Expedition detail unavailable', error)
          }),
      )
    },
    add(object, center, range) {
      if (!object) return
      root.add(object)
      object.visible = Math.abs(previous - center) < range
      sections.push({ object, center, range })
    },
  }
  if (course.id === 'canyon') sandstonePass(site)
  else if (course.id === 'storm') dustFront(site)
  else paddocks(site)
  site.floor.clear()
  g.rig.scene.add(root)
  function update(dt, elapsed, progress, wall) {
    if (!live) return
    previous = Number.isFinite(progress) ? progress : 0
    for (const { object, range, center } of sections) {
      object.visible = Math.abs(previous - center) < range
    }
    const night = clamp(g.timeOfDay?.state?.night || 0)
    const time = Number.isFinite(elapsed) ? elapsed : 0
    for (const animate of motion) animate(time, previous, wall, night, dt)
    if (
      peaks.length &&
      g.terrain &&
      (!registered || registered !== g.terrain.peaks)
    ) {
      // The landscape may rebuild after the event view mounts. Changing
      // the array identity tells the skyline cache to recast its shadows.
      const other = (g.terrain.peaks || []).filter((p) => !peaks.includes(p))
      registered = g.terrain.peaks = other.concat(peaks)
    }
  }
  function dispose() {
    if (!live) return
    live = false
    site.contacts?.dispose()
    if (peaks.length && g.terrain?.peaks?.some((p) => peaks.includes(p))) {
      g.terrain.peaks = g.terrain.peaks.filter((p) => !peaks.includes(p))
    }
    root.removeFromParent()
    root.traverse((o) => {
      if (o.geometry) assets.add(o.geometry)
      if (o.isInstancedMesh) assets.add(o)
    })
    for (const item of assets) item.dispose()
    root.clear()
    assets.clear()
    motion.length = 0
    sections.length = 0
    peaks.length = 0
    registered = null
  }
  update(0, 0, 0, -120)
  return {
    root,
    ready: Promise.all(jobs).then(site.floor.clear),
    update,
    dispose,
  }
}
