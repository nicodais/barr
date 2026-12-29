// Three r180's fromMaterial copies all enumerable properties, including
// the source EventDispatcher listener table (when artwork owns a texture).
// A dispose callback on that shared table would recursively call itself.
// Keep the source owner and the GPU material's lifetime distinct.
export function nodeCopy(library, source) {
  if (source.isNodeMaterial) return null
  const result = library.fromMaterial(source)
  if (!result || result === source) return null
  if (result._listeners && result._listeners === source._listeners)
    delete result._listeners
  const release = () => {
    source.removeEventListener('dispose', release)
    result.dispose()
  }
  source.addEventListener('dispose', release)
  return result
}
