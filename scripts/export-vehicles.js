// Used by the offline garage export harness, never loaded by the game.
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
function bakePaint(mesh) {
  const material = mesh.material
  const artwork = material.shamalFilm.image
  const canvas = document.createElement('canvas')
  canvas.width = artwork.width
  canvas.height = artwork.height
  const context = canvas.getContext('2d')
  const paint = '#' + material.color.getHexString()
  context.fillStyle = paint
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(artwork, 0, 0)
  context.fillStyle = paint
  context.fillRect(0, 0, canvas.width, 194)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const g = mesh.geometry.index
    ? mesh.geometry.toNonIndexed()
    : mesh.geometry.clone()
  const { normal: n, position: p } = g.attributes
  const uv = new T.BufferAttribute(new Float32Array(p.count * 2), 2)
  for (let j = 0; j < p.count; j += 3) {
    const x = (p.getX(j) + p.getX(j + 1) + p.getX(j + 2)) / 3
    const side =
      Math.abs(x) > 0.78 &&
      Math.abs(n.getX(j) + n.getX(j + 1) + n.getX(j + 2)) > 2.19
    for (let i = j; i < j + 3; i++)
      uv.setXY(
        i,
        side ? 0.5 - (Math.sign(x) * p.getZ(i)) / 5.2 : 0.5,
        side ? Math.min(0.95, 0.547 + p.getY(i) / 1.024) : 0.94,
      )
  }
  g.setAttribute('uv', uv)
  mesh.geometry = g
  mesh.material = new T.MeshPhysicalMaterial({
    map,
    vertexColors: !!g.attributes.color,
    roughness: 0.27,
    clearcoat: 0.84,
    clearcoatRoughness: 0.155,
    metalness: 0.23,
  })
  mesh.material.name = 'Baked rally livery'
}
window.exportShamal = async function (body) {
  const config = { body, paint: 'bone', wheels: 'beadlock' }
  const view = window.Desert.customise(
    window.workshop.ro(config, true, 0),
    config,
  )
  const names = [
    'Safari Wagon',
    'Full-Size Pickup',
    'Desert Bike',
    'Dune Buggy',
  ]
  const root = view.root
  root.name = names[['wagon', 'pickup', 'moto', 'buggy'].indexOf(body)]
  root.children[0].name = 'Chassis'
  root.children[0].children[0].name = 'Body'
  let k = 0
  for (let [j, w] of view.wheels.entries()) {
    w.name = 'Wheel ' + (1 + j)
    w.userData.spin.name = 'Wheel ' + (1 + j) + ' spin'
  }
  root.traverse((o) => {
    o.userData = {}
    if (!o.isMesh) return
    if (o.material.shamalFilm) bakePaint(o)
    if (!o.name) o.name = 'Assembly ' + ++k
    if (!o.material.name) o.material.name = o.name
  })
  root.position.y = view.rideHeight
  root.updateMatrixWorld(true)
  const data = await new GLTFExporter().parseAsync(root, {
    binary: true,
    trs: true,
    onlyVisible: true,
    maxTextureSize: 4096,
  })
  let s = ''
  const bytes = new Uint8Array(data)
  for (let i = 0; i < bytes.length; i += 32768)
    s += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(s)
}
