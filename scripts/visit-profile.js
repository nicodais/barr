// Optional instrumentation for launch-study.py. Group actual WebGL draws
// by object without synchronizing with the GPU. Keep both visits separate.
;(() => {
  const key = 'shamal.qa.previousPage'
  window.previousPage = sessionStorage.getItem(key)
  addEventListener('pagehide', (event) => {
    sessionStorage.setItem(key, event.persisted ? 'cached' : 'unloaded')
  })
  const setup = window.launchProfile
  window.launchProfile = (g, d) => {
    const profile = setup(g, d)
    const r = g.rig.renderer
    const draws = new Map()
    const names = new Map()
    for (const [key, obj] of Object.entries(g)) {
      if (obj?.root) names.set(obj.root, key)
      if (obj?.group) names.set(obj.group, key)
    }
    const gl = r.getContext()
    let active
    const original = r.renderBufferDirect
    r.renderBufferDirect = function (camera, scene, geo, mat, obj) {
      const previous = active
      active = draws.get(obj)
      if (!active) {
        const path = []
        for (let o = obj; o && o !== g.rig.scene; o = o.parent)
          path.unshift(names.get(o) || o.name || o.type)
        active = {
          path: path.join('/'),
          material: mat.name || mat.type,
          vertices: geo.attributes.position?.count,
          calls: 0,
          elements: 0,
          time: 0,
          peak: 0,
        }
        draws.set(obj, active)
      }
      try {
        return original.apply(this, arguments)
      } finally {
        active = previous
      }
    }
    for (const method of [
      'drawElements',
      'drawElementsInstanced',
      'drawArrays',
      'drawArraysInstanced',
    ]) {
      const draw = gl[method]
      gl[method] = function (...args) {
        const start = performance.now()
        const result = draw.apply(this, args)
        if (active) {
          const elapsed = performance.now() - start
          const n = args[method.startsWith('drawElements') ? 1 : 2]
          const copies = method.endsWith('Instanced') ? args.at(-1) : 1
          active.calls++
          active.elements += n * copies
          active.time += elapsed
          active.peak = Math.max(active.peak, elapsed)
        }
        return result
      }
    }
    const memory = () => ({
      ...r.info.memory,
      programs: r.info.programs.length,
      width: r.domElement.width,
      height: r.domElement.height,
    })
    let opening
    window.visitDetails = () => ({
      previousPage: window.previousPage,
      opening,
      end: memory(),
      draws: [...draws.values()].sort((a, b) => b.time - a.time),
      rows: window.rows,
    })
    const end = profile.end
    profile.end = () => {
      if (!opening) {
        opening = memory()
        draws.clear()
      }
      return end()
    }
    return profile
  }
})()
