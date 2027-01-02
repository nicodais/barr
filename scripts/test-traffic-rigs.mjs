import assert from 'node:assert/strict'
import { BoxGeometry, MeshBasicMaterial, Matrix4, Mesh } from 'three/webgpu'
import { dayRig, traffic } from '../src/compact.js'

// The two fleets own distinct finishes and geometry. Only the four
// wheel meshes in a single rig share their local buffers.
function paints() {
  return {
    body: new MeshBasicMaterial(),
    rubber: new MeshBasicMaterial(),
    rim: new MeshBasicMaterial(),
  }
}
function make(view, phone) {
  const batches = []
  const add = (geo, mat, wheel, base) =>
    batches.push({ mesh: new Mesh(geo, mat), wheel, base })
  if (view.copyParts) view.copyParts(add)
  else {
    for (let w = 0; w < 4; w++)
      for (const slot of ['rubber', 'rim'])
        add(
          new BoxGeometry(),
          view.palette[slot],
          w,
          new Matrix4().makeTranslation(w, 2, 1),
        )
    add(new BoxGeometry(), view.palette.body, -1, new Matrix4())
  }
  return { view: traffic(view, batches, phone), batches }
}
for (const phone of [false, true])
  for (const wagon of [false, true]) {
    const night = make({ palette: paints(), rideHeight: 1.07 }, phone)
    const alloy = wagon
      ? { tyre: new BoxGeometry(2), rim: new BoxGeometry(3) }
      : null
    const day = make(dayRig(night, paints(), alloy), phone)
    assert.equal(day.view.rideHeight, night.view.rideHeight)
    const disposed = new Set()
    for (const fleet of [night, day]) {
      const resources = new Set()
      for (const part of fleet.batches) {
        const { mesh, wheel, slot } = part
        if (wheel >= 0)
          assert.equal(
            mesh.geometry,
            fleet.batches[slot === 'rim' ? 1 : 0].mesh.geometry,
          )
        resources.add(mesh.geometry)
        resources.add(mesh.material)
      }
      assert.equal(resources.size, 6)
      for (const resource of resources)
        resource.addEventListener('dispose', () => {
          assert(!disposed.has(resource), 'duplicate release')
          disposed.add(resource)
        })
    }
    day.batches.forEach(({ mesh, wheel, base, slot }, i) => {
      const src = night.batches[i]
      assert.equal(slot, src.slot)
      assert.notEqual(mesh.material, src.mesh.material)
      assert.notEqual(mesh.geometry, src.mesh.geometry)
      assert.notEqual(base, src.base)
      assert(base.equals(src.base))
      if (wagon && wheel >= 0) {
        assert.equal(mesh.geometry, slot === 'rim' ? alloy.rim : alloy.tyre)
        assert.equal(mesh.geometry.attributes.uv, undefined)
      } else
        assert.deepEqual(
          mesh.geometry.attributes.position.array,
          src.mesh.geometry.attributes.position.array,
        )
    })
    day.view.dispose()
    assert.equal(disposed.size, 6)
    night.view.dispose()
    assert.equal(disposed.size, 12)
  }
console.log(
  'Verified fleet paints, wheel buffers, transforms and independent disposal.',
)
