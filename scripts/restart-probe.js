// Test instrumentation for rally-study.py. Avoid retaining a removed button,
// callback or WebGL buffer solely because a restart was observed.
;(() => {
  const targets = new WeakMap()
  const ids = new WeakMap()
  let id = 0
  const events =
    /^(pointer|touch|mouse|key|gamepad|resize|orientation|blur|visibilitychange)/
  for (const method of ['addEventListener', 'removeEventListener']) {
    const original = EventTarget.prototype[method]
    EventTarget.prototype[method] = function (type, fn, options) {
      const result = original.apply(this, arguments)
      if (events.test(type) && fn && !options?.once && !options?.signal) {
        let keys = targets.get(this)
        if (!keys) targets.set(this, (keys = new Set()))
        if (!ids.has(fn)) ids.set(fn, ++id)
        const capture = options === true || !!options?.capture
        const key = type + '/' + capture + '/' + ids.get(fn)
        if (method === 'addEventListener') keys.add(key)
        else keys.delete(key)
      }
      return result
    }
  }
  const counts = {}
  const gl = WebGL2RenderingContext.prototype
  for (const kind of ['Buffer', 'VertexArray', 'Program', 'Texture']) {
    const seen = new WeakSet()
    counts[kind] = 0
    for (const prefix of ['create', 'delete']) {
      const method = prefix + kind
      const original = gl[method]
      gl[method] = function (...args) {
        const value = original.apply(this, args)
        if (prefix === 'create') {
          if (value) {
            seen.add(value)
            counts[kind]++
          }
        } else if (seen.delete(args[0])) counts[kind]--
        return value
      }
    }
  }
  window.restartCounts = () => {
    const listeners = {}
    const nodes = document.querySelectorAll('*')
    for (const node of [window, document, ...nodes]) {
      for (const key of targets.get(node) || []) {
        const type = key.split('/')[0]
        listeners[type] = (listeners[type] || 0) + 1
      }
    }
    return { listeners, nodes: nodes.length, gl: { ...counts } }
  }
})()
