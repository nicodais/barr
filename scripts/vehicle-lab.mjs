// Reuse the shipped controller, WASM, step rate, axles and tuning. Replacing
// only the ground with a level pad isolates the effect of each sand property.
// No browser, render loop, world assets, or alternative driving model here.
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
const source = readFileSync('base/game.js', 'utf8')
const boundary = source.indexOf(
  'ce();var ok=document.getElementById("viewport")',
)
const start = 'Dr=class{body;collider;autoRecover='
const end = 'get position(){return this.body.translation()}'
function range(code) {
  const a = code.indexOf(start),
    b = code.indexOf(end, a)
  assert.ok(a > 0 && b > a && b - a < 16000, 'Vehicle adapter changed')
  return code.slice(a, b)
}
export async function lab(original = false) {
  assert.ok(boundary > 0)
  let body = source.slice(0, boundary)
  if (!original) {
    const controller = range(readFileSync('dist/game.js', 'utf8'))
    body = body.replace(range(body), () => controller)
  }
  const window = { soft: 0.65 }
  body +=
    'vD();od();XB();qo();GQ=()=>window.soft;F0=()=>0;KA=()=>0;pQ=()=>0;window.run={Dr,kC,ed,wS,SS,dS,Ed}})();'
  runInNewContext(body, {
    console,
    performance,
    WebAssembly,
    atob,
    btoa,
    TextDecoder,
    TextEncoder,
    Uint8Array,
    Uint32Array,
    Float32Array,
    Float64Array,
    DataView,
    ArrayBuffer,
    Int8Array,
    Uint16Array,
    Int32Array,
    Int16Array,
    URL,
    Response,
    Uint8ClampedArray,
    fetch,
    Request,
    window,
  })
  const { kC, Dr, ed, wS, SS, dS, Ed } = window.run
  await kC.init()
  return function make({
    type = 'wagon',
    soft = 0.65,
    pressure = 0.5,
    sport = true,
    circuit = false,
    attach,
    assist = true,
  } = {}) {
    window.soft = soft
    const world = new kC.World({ x: 0, y: -12, z: 0 })
    const floor = world.createCollider(
      kC.ColliderDesc.cuboid(1000, 0.1, 1000).setTranslation(0, -0.1, 0),
    )
    const car = new Dr(kC, world, { x: 0, z: 0, y: 1.28, yaw: 0 })
    const t = car.tuning
    Object.assign(t, dS[type])
    if (sport) ed(t)
    if (circuit) Ed(t)
    Object.assign(t, wS(t, pressure))
    car.tyreSoftnessScale = SS(pressure)
    car.duneBash = sport
    car.steeringAssist = assist
    car.applyTuning()
    const bed = { marks: new Map(), time: 0 }
    if (attach) attach(car, bed, { type, pressure })
    const step = (throttle = 0, steer = 0, handbrake = 0, brake = 0) => {
      const ctrl = { throttle, steer, handbrake, brake }
      car.update(ctrl, 1 / 60)
      if (bed.advance) bed.advance(1 / 60, ctrl)
      else bed.time += 1 / 60
      world.step()
      return car.telemetry
    }
    const advance = (n, ...axes) => {
      for (let i = 0; i < n; i++) step(...axes)
      return car.telemetry
    }
    function destroy() {
      world.free()
    }
    return { car, world, floor, bed, step, advance, destroy, sim: kC }
  }
}
