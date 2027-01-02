// The browser resolves storage lazily so restricted/private contexts still
// reach the game and report an unsaved best through the normal error path.
import {
  bestResult as readBest,
  StyleRush as Rush,
  TrailHunt as Hunt,
} from './gameplay/challenges.js'
export {
  bestKey,
  huntLimits,
  rushLimits,
  survey,
  onTrail,
} from './gameplay/challenges.js'

const browser = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
}
export function bestResult(kind, region, storage) {
  return readBest(kind, region, storage ?? browser)
}
export class StyleRush extends Rush {
  constructor(region, storage) {
    super(region, storage ?? browser)
  }
}
export class TrailHunt extends Hunt {
  constructor(region, spots, storage) {
    super(region, spots, storage ?? browser)
  }
}
