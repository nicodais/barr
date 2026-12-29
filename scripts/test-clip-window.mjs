import assert from 'node:assert/strict'
import { clipWindow } from '../src/clip-window.js'
let samples = 0
for (const duration of [0.66, 1.45, 2, 4, 5.2, 7.96, 8]) {
  for (const from of [0, 183.271, 746.563]) {
    const history = { from, to: from + duration }
    for (const pace of [1, 0.5, 0.25])
      for (let n = 0; n <= 100; n++) {
        const time = from + n * 0.01 * duration
        const cut = clipWindow(history, time, pace)
        assert(cut.from >= from && cut.to <= history.to)
        assert(time >= cut.from - 1e-9 && time <= cut.to + 1e-9)
        assert(
          Math.abs((cut.to - cut.from) / pace - Math.min(8, duration / pace)) <
            1e-9,
        )
        if (time >= from + 4 * pace && time <= history.to - 4 * pace)
          assert(Math.abs((cut.to + cut.from) / 2 - time) < 1e-9)
        samples++
      }
  }
}
console.log('Clip window · slow playback and endpoint selections', samples)
