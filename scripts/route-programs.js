// Observe actual program creation without a GPU flush. A linked program
// can still block on first use while Three reads its uniform layout.
;(() => {
  window.watchPrograms = (game, tick) => {
    const r = game.rig.renderer
    const gpu = r.isWebGPURenderer
    const api = gpu ? r.backend : r.getContext()
    const key = gpu ? 'createRenderPipeline' : 'createProgram'
    const create = api[key]
    const direct = r.renderBufferDirect
    const inspect = api.getActiveUniform
    const opening = r.info.programs?.length
    const builds = [],
      lookups = []
    let object, material
    if (!gpu) {
      // WebGL creates programs without an object parameter.
      r.renderBufferDirect = function (...args) {
        material = args[3]
        object = args[4]
        try {
          return direct.apply(this, args)
        } finally {
          object = material = null
        }
      }
      api.getActiveUniform = function (program, index) {
        if (index === 0)
          lookups.push([tick(), object?.name, material?.userData?.fieldSurface])
        return inspect.apply(this, arguments)
      }
    }
    api[key] = function (...args) {
      const obj = gpu ? args[0]?.object : object
      const mat = gpu ? args[0]?.material : material
      builds.push([
        tick(),
        game.curPos.x,
        game.curPos.z,
        obj?.name,
        obj?.parent?.name,
        mat?.type,
        obj?.geometry?.attributes?.position?.count,
        Object.keys(mat?.uniforms || {}).slice(0, 6),
      ])
      return create.apply(this, args)
    }
    return () => {
      api[key] = create
      if (!gpu) {
        api.getActiveUniform = inspect
        r.renderBufferDirect = direct
      }
      return {
        opening,
        parallel: !gpu && r.extensions.has('KHR_parallel_shader_compile'),
        closing: r.info.programs?.length,
        builds,
        lookups,
      }
    }
  }
})()
