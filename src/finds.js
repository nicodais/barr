// A find can be approached from any direction. Bake it once, separately from
// distant scene batches, so frustum culling still works on these small props.
import * as T from 'three/webgpu'
import { compact } from './compact.js'
import { packSurface } from './landmark-batch.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { kit } from './parts.js'
const half = Math.PI / 2
const sides = [-1, 1]
const bone = 0xd1b694
const patina = 0x753621
const enamel = 0x98aaa2
const cream = 0xd4c2a4
const parts = {
  tyre(k) {
    k.ring('black', 0x2f2927, [0, 0.18, 0], 0.42, 0.155, [half, 0, 0], 42)
    k.ring('black', 0x433931, [0, 0.33, 0], 0.42, 0.008, [half, 0, 0], 42)
    k.tube('alloy', 0x695447, [0, 0.02, 0], [0, 0.24, 0], 0.31, 0.31, 32)
    k.ring('alloy', 0xaa8c69, [0, 0.256, 0], 0.293, 0.022, [half, 0, 0])
    k.tube('alloy', 0x95715a, [0, 0.23, 0], [0, 0.296, 0], 0.193, 0.138, 20)
    for (let i = 0; i < 36; i++) {
      const a = (Math.PI * i) / 18,
        x = Math.sin(a),
        z = Math.cos(a)
      for (const s of sides)
        k.box(
          'black',
          0x352d26,
          [x * 0.557, 0.18 + s * 0.053, z * 0.557],
          [0.072, 0.094, 0.056],
          0,
          [0, a, s * 0.25],
        )
      if (i % 6 === 0) {
        k.tube(
          'black',
          0x1b1816,
          [x * 0.22, 0.238, z * 0.22],
          [x * 0.22, 0.244, z * 0.22],
          0.044,
        )
        k.tube(
          'alloy',
          patina,
          [x * 0.088, 0.29, z * 0.088],
          [x * 0.088, 0.31, z * 0.088],
          0.018,
          0.018,
          6,
        )
      }
    }
  },
  cairn(k) {
    let h = -0.065
    for (let i = 0; i < 6; i++) {
      const r = 0.437 - 0.053 * i,
        stone = new T.IcosahedronGeometry(1, 2),
        p = stone.attributes.position
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j),
          y = p.getY(j),
          z = p.getZ(j)
        const d =
          1 + 0.1 * Math.sin(4 * x + 7 * z + i) + 0.034 * Math.sin((z - y) * 13)
        p.setXYZ(j, x * d * r, Math.tanh(y * 1.9) * r * 0.45, z * d * r * 0.84)
      }
      stone.computeVertexNormals()
      h += r * 0.414
      k.add(
        'cloth',
        [0x8b6345, 0xb18160, 0x866045][i % 3],
        stone,
        [Math.sin(i * 1.7) * 0.043, h, 0],
        [0, i * 1.8, 0.06],
      )
      h += r * 0.414
    }
  },
  fridge(k) {
    k.box('black', enamel, [0, 0.212, 0], [0.68, 0.55, 1.55], 0.04)
    for (const [z, d] of [
      [-0.534, 0.45],
      [0.234, 1.054],
    ]) {
      k.box('black', 0x483b31, [0, 0.49, z], [0.637, 0.035, d], 0.015)
      k.box('paint', cream, [0, 0.535, z], [0.663, 0.076, d - 0.008], 0.025)
      k.path(
        'alloy',
        0x98816b,
        [
          [-0.235, 0.558, z - 0.139],
          [-0.235, 0.606, z - 0.107],
          [-0.235, 0.606, z + 0.107],
          [-0.235, 0.558, z + 0.139],
        ],
        0.015,
      )
    }
    k.box('alloy', patina, [0.191, 0.575, -0.62], [0.143, 0.009, 0.041], 0.004)
    k.box('black', 0x312521, [0, 0.203, 0.776], [0.559, 0.291, 0.018], 0.008)
    for (let i = 0; i < 10; i++)
      k.box(
        'black',
        0x84654b,
        [0, 0.08 + i * 0.027, 0.791],
        [0.53, 0.009, 0.02],
      )
    for (const x of sides)
      k.box('black', patina, [x * 0.341, 0.086, 0.712], [0.004, 0.226, 0.038])
  },
  skull(k) {
    k.loft(
      'cloth',
      bone,
      [
        [0, 0.16, -0.28, 0.082, 0.083],
        [0, 0.203, -0.2, 0.18, 0.149],
        [0, 0.205, -0.073, 0.211, 0.164],
        [0, 0.173, 0.047, 0.161, 0.127],
        [0, 0.105, 0.336, 0.075, 0.081],
        [0, 0.07, 0.49, 0.064, 0.057],
        [0, 0.059, 0.554, 0.076, 0.029],
      ],
      'z',
      20,
      0.91,
    )
    for (const s of sides) {
      k.ellipsoid(
        'cloth',
        0x453326,
        [s * 0.18, 0.234, -0.014],
        [0.045, 0.074, 0.069],
        0.13,
      )
      k.ring('cloth', bone, [s * 0.198, 0.237, -0.018], 0.069, 0.014, [
        0,
        half,
        0,
      ])
      k.path(
        'cloth',
        bone,
        [
          [s * 0.11, 0.15, -0.165],
          [s * 0.197, 0.101, 0.014],
          [s * 0.09, 0.085, 0.256],
          [s * 0.054, 0.022, 0.473],
        ],
        0.025,
      )
      k.ellipsoid(
        'cloth',
        0x664832,
        [s * 0.042, 0.111, 0.458],
        [0.021, 0.026, 0.066],
        0.18,
      )
    }
    // Vertebrae and ribs of a camel weathering in the sand.
    for (let i = 0; i < 6; i++) {
      const x = -0.52 - i * 0.232,
        r = 0.39 - i * 0.031
      k.tube(
        'cloth',
        0xba9978,
        [x - 0.126, 0.034, 0.071],
        [x + 0.119, 0.034, 0.071],
        0.059,
        0.038,
      )
      k.path(
        'cloth',
        bone,
        [
          [x, 0.035, 0.071],
          [x, 0.77 * r, 0.009],
          [x + 0.013, r, -0.211],
          [x + 0.106, 0.69 * r, -0.47],
          [x + 0.152, -0.026, -0.602],
        ],
        0.025,
      )
    }
  },
  sandal(k) {
    for (const [y, c] of [
      [0.017, 0x352921],
      [0.036, 0x9a542e],
    ]) {
      k.box('black', c, [0, y, 0], [0.129, 0.023, 0.302], 0.01)
    }
    for (let i = 0; i < 12; i++)
      k.box(
        'black',
        0xb97743,
        [0, 0.05, -0.136 + i * 0.024],
        [0.111, 0.003, 0.003],
      )
    for (let i = 0; i < 3; i++)
      k.path(
        'black',
        i === 1 ? 0xc5985d : 0x4b291f,
        [
          [-0.062, 0.033, 0.043 + i * 0.021],
          [-0.044, 0.093, 0.033 + i * 0.021],
          [0, 0.108, 0.033 + i * 0.021],
          [0.044, 0.093, 0.033 + i * 0.021],
          [0.062, 0.033, 0.043 + i * 0.021],
        ],
        0.012,
      )
  },
  drum(k) {
    k.tube(
      'black',
      0x8a4227,
      [-0.44, 0.215, 0],
      [0.44, 0.215, 0],
      0.291,
      0.291,
      32,
    )
    for (const s of sides) {
      for (const d of [0.21, 0.432])
        k.ring(
          'alloy',
          0x6c4733,
          [d * s, 0.215, 0],
          0.291,
          0.015,
          [0, half, 0],
          32,
        )
      k.tube(
        'black',
        0xae774e,
        [s * 0.105, 0.215, 0],
        [s * 0.14, 0.215, 0],
        0.292,
        0.292,
        32,
      )
      k.ring('black', patina, [s * 0.441, 0.215, 0], 0.26, 0.008, [0, half, 0])
      k.tube(
        'alloy',
        0x443328,
        [s * 0.435, 0.371, 0.085],
        [s * 0.46, 0.371, 0.085],
        0.041,
        0.041,
        8,
      )
    }
    k.box('black', 0x6c4733, [0, 0.507, 0], [0.86, 0.007, 0.01])
  },
  chair(k) {
    k.box('black', cream, [0, 0.395, 0], [0.49, 0.054, 0.426], 0.024)
    for (const s of sides) {
      k.path(
        'black',
        cream,
        [
          [s * 0.232, 0.387, 0.159],
          [s * 0.232, 0.603, 0.156],
          [s * 0.232, 0.61, -0.196],
        ],
        0.022,
      )
      for (const a of sides)
        k.tube(
          'black',
          cream,
          [s * 0.248, -0.037, a * 0.233],
          [s * 0.212, 0.407, a * 0.169],
          0.021,
          0.033,
          8,
        )
      k.box(
        'black',
        cream,
        [s * 0.219, 0.606, -0.226],
        [0.053, 0.526, 0.05],
        0.015,
        [-0.145, 0, 0],
      )
    }
    for (let i = -3; i <= 3; i++)
      k.box(
        'black',
        cream,
        [i * 0.054, 0.608, -0.221],
        [0.036, 0.431, 0.026],
        0.009,
        [-0.145, 0, 0],
      )
    k.box(
      'black',
      cream,
      [0, 0.82, -0.251],
      [0.48, 0.092, 0.052],
      0.018,
      [-0.145, 0, 0],
    )
  },
}
export function discoveries(items, ground) {
  const root = new T.Group()
  const cache = new Map()
  for (const { kind, x, z, rot } of items) {
    let original = cache.get(kind)
    if (!original) {
      original = new T.Group()
      const k = kit()
      parts[kind](k)
      const detail = k.finish(original, kind)
      for (const m of detail) {
        m.geometry.deleteAttribute('uv')
        compact(m.geometry, 0, true)
      }
      const proxy = mergeGeometries(detail.map((m) => m.geometry))
      compact(proxy, 0.066)
      // Pack after the merge, keeping close and distant colour layouts
      // consistent with the untextured landmark material.
      for (const m of detail) packSurface(m.geometry)
      packSurface(proxy)
      proxy.computeBoundingSphere()
      const far = new T.Mesh(
        proxy,
        new T.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.79,
          side: T.DoubleSide,
        }),
      )
      far.name = 'Distant ' + kind
      far.receiveShadow = true
      far.visible = false
      original.add(far)
      cache.set(kind, original)
    }
    const obj = original.clone()
    obj.name = kind
    obj.position.set(x, ground(x, z), z)
    const gradient = (dx, dz) =>
      (ground(x + dx, z + dz) - ground(x - dx, z - dz)) * 0.5
    obj.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      new T.Vector3(-gradient(1, 0), 1, -gradient(0, 1)).normalize(),
    )
    obj.rotateY(rot)
    const proxy = obj.children.at(-1)
    const sphere = new T.Sphere()
    for (const m of obj.children) sphere.union(m.geometry.boundingSphere)
    obj.updateMatrix()
    obj.userData.findBounds = sphere.applyMatrix4(obj.matrix)
    obj.chooseDetail = (eye, focal = 460) => {
      const d2 = eye.distanceToSquared(obj.position)
      const threshold = proxy.visible ? 22 : 18
      const size = focal * sphere.radius * 2
      const distant = d2 > 24 ** 2 && size * size < d2 * threshold ** 2
      if (distant === proxy.visible) return
      for (const m of obj.children) m.visible = m === proxy ? distant : !distant
    }
    root.add(obj)
  }
  return root
}
