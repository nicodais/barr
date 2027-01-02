// Public simulation API. Hosts supply fixed ticks, plain telemetry, input,
// terrain probes, monotonic tow time and optional record storage. No scene,
// browser globals, renderer, physics world creation or scheduling here.
export * from './world.js'
export * from './heightfield.js'
export * from './input.js'
export * from './damage.js'
export * from './scoring.js'
export {
  TrailHunt,
  survey,
  huntLimits,
  bestKey,
  bestResult,
} from './challenges.js'
export {
  DeliveryRun,
  Dispatch,
  deliveryDistrict,
  shiftBoard,
  routeRandom,
  ticket,
} from '../delivery.js'
export { KarakRun } from '../karak-run.js'
export { enableSoil } from '../soil.js'
export { sculptedHills } from '../sculpted-hills.js'
export { duneRidge } from '../dune-ridges.js'
