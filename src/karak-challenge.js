// Portable even when the game runs offline or on the owner's private site.
// A challenge is a terrain and a target, never a verified leaderboard entry.
import { dailyRoute } from './karak-calendar.js'
const terrains = {
  K: 'delivery',
  W: 'wadi',
  L: 'liwa',
  F: 'fossilrock',
  B: 'badayer',
  H: 'lahbab',
}
// One base-24 digit per café/customer pair. Pasted links only carry
// bounded site indices, a layout seed and a target score.
export function challengeCode(region, score, route) {
  if (region === 'delivery' && route?.seed && route.path)
    return (
      'K-' +
      score +
      '-' +
      route.seed.toString(36).toUpperCase() +
      '-' +
      route.path
    )
  const prefix = Object.keys(terrains).find((k) => terrains[k] === region)
  return prefix && Number.isSafeInteger(score) && score >= 0
    ? prefix + '-' + score
    : ''
}
export function parseChallenge(raw) {
  const s = String(raw)
    .trim()
    .toUpperCase()
    .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 1632)
  const tour = /^K-(\d{1,8})-([0-9A-Z]{1,7})-([0-9A-N]{1,96})$/.exec(s)
  if (tour) {
    const seed = parseInt(tour[2], 36)
    if (seed < 1 || seed > 4294967295) return null
    return { region: 'delivery', score: Number(tour[1]), seed, path: tour[3] }
  }
  const daily = /^D(\d{6})\s*[-–]\s*(\d{1,5})$/.exec(s)
  if (daily) {
    const route = dailyRoute('20' + daily[1])
    return route
      ? { day: route.day, region: route.region, score: Number(daily[2]) }
      : null
  }
  const m = /^([WLFBHK])\s*[-–]?\s*(\d{1,5})$/.exec(s)
  return m ? { region: terrains[m[1]], score: Number(m[2]) } : null
}
// Dated cards used a fixed vehicle and starting point. Don't silently
// convert one into a different competition with the same score.
export function activeChallenge(raw) {
  const target = parseChallenge(raw)
  return target?.day ? null : target
}
export const scoreKey = (region) => 'shamal.karak.rush.v1.' + region
// One reusable daily slot keeps a long-running installation bounded.
const dailyKey = scoreKey('daily.delivery')
export function highScore(region, board) {
  try {
    if (board?.daily) {
      const data = JSON.parse(localStorage.getItem(dailyKey))
      return data?.day === board.seed &&
        Number.isSafeInteger(data.best) &&
        data.best > 0
        ? data.best
        : 0
    }
    const v = Number(localStorage.getItem(scoreKey(region)))
    if (Number.isSafeInteger(v) && v > 0) return v
  } catch {}
  return 0
}

export function saveShift(board, score) {
  if (!Number.isSafeInteger(score) || score < 0) return
  try {
    const best = Math.max(score, highScore('delivery', board))
    if (board.daily)
      localStorage.setItem(dailyKey, JSON.stringify({ day: board.seed, best }))
    else localStorage.setItem(scoreKey('delivery'), String(best))
  } catch {}
}

// A just-finished solo attempt is already a valid first leg. No accounts,
// waiting screen or duplicated world. A rematch starts with a fresh P1 run.
export class KarakDuel {
  turn = 0
  first = null
  constructor(target = null) {
    this.original = target
  }
  get target() {
    return this.turn === 2 ? this.first : this.turn === 1 ? null : this.original
  }
  handOver(score) {
    if (this.turn === 2) {
      this.turn = 1
      this.first = null
    } else {
      this.first = score
      this.turn = 2
    }
  }
  solo() {
    this.turn = 0
    this.first = null
  }
  outcome(score) {
    return this.turn !== 2
      ? null
      : score === this.first
        ? 0
        : score > this.first
          ? 2
          : 1
  }
}
