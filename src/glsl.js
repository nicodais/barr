// These pure expressions run on both APIs. Keep their
// data types explicit at the language boundary and fail on unsupported syntax.
export function glsl(source, vectors, pairs = [], quads = []) {
  const type = (s) => (s === 'f32' ? 'float' : s.replace(/f$/, ''))
  return source
    .replace(
      /fn (\w+)\(([^)]+)\)\s*->\s*(\w+)/,
      (_, name, args, ret) =>
        type(ret) +
        ' ' +
        name +
        '(' +
        args
          .split(',')
          .map((arg) => {
            const [n, t] = arg.split(':')
            return type(t) + ' ' + n
          })
          .join(',') +
        ')',
    )
    .replace(/vec([234])f/g, 'vec$1')
    .replace(
      /(?:let|var) (\w+)=/g,
      (_, k) =>
        (quads.includes(k)
          ? 'vec4'
          : vectors.includes(k)
            ? 'vec3'
            : pairs.includes(k)
              ? 'vec2'
              : 'float') +
        ' ' +
        k +
        '=',
    )
}
