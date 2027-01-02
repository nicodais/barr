# Shamal gameplay and terrain

## Run a simulation without a scene

Use [src/gameplay/index.js](../src/gameplay/index.js) from a JavaScript host. Each drive owns its control, wear, score and event state. The host supplies input, terrain queries, elapsed time and wheel telemetry. The entry point can be bundled for a neutral platform without a DOM or a Three.js dependency.

This example takes an existing stream of physics samples and records a Dune Bash line. Each sample contains telemetry, position in metres, the physics time step in seconds and the actual controls applied for that step.

```js
import { DriveScore, scoreBook } from './src/gameplay/index.js'

function replay(samples) {
  const banks = []
  const scoring = new DriveScore((event) => {
    if (event.type === 'bank') banks.push(event.points)
  })
  scoring.select('lahbab', scoreBook())
  for (const { telemetry, x, z, dt, input } of samples)
    scoring.step(telemetry, x, z, dt, input)
  return { banks, record: scoring.book }
}
```

[The headless regression](../scripts/test-gameplay.mjs) generates a jump and a safe landing, then banks the points by coming to a stop. Resetting the drive drops the active combo and keeps the bank. The browser adapter persists improved records using the existing per-region keys.

| Game logic | Host responsibilities |
| --- | --- |
| `DigitalDrive`, `pedalGear`, slide and guidance functions | Read buttons, keys and controller axes. Pass a fresh control sample for each update. |
| `Wear`, power, damping and tow progress | Supply velocities, orientation and wheel contacts. Pass a monotonic time in milliseconds and shift the recovery deadline on pause. Apply the outputs to the controller, audio, panels and HUD. |
| `DriveScore`, `TrailHunt`, `KarakRun`, `DeliveryRun` | Supply the selected event, controls and elapsed time. Use a seeded `Dispatch(routeRandom(seed))` for reproducible orders. Supply an optional `getItem` and `setItem` record store to Trail Hunt. |
| `enableSoil`, `heights`, `desertField`, bounds and return positions | Supply the vehicle controller, bed queries and tile records. Use the same elevations for the render mesh and Rapier. |

The pinned runtime still owns the live Rapier world, vehicle integration and scheduling. The browser adapters in `src/driving.js`, `src/vehicle-wear.js`, `src/lines.js` and `src/challenges.js` connect those samples to the reusable rules. A future host must implement these platform hooks. Keep one physics clock, including during resets and recovery.

## Terrain contract

Each standard desert spans −1,800 to +1,800 metres on each horizontal axis. The original centre stays in the same coordinate frame for saved discoveries, old routes, flags and recorded drives. The authored outer ridges have a primary crest and a lower offset crest. Each region indexes those shapes by intersected tile. The field stores parameters and marker positions. It never builds a terrain grid for the whole map.

The height sampler takes the existing regional floor as its third argument. At and inside ±900 m it returns that input unchanged. Near the transition, a smooth elevation cap limits the approach slope. The shared grid has 65 × 65 elevations at two-metre spacing per 128 m tile. Adjacent tiles share edge coordinates even in negative quadrants. The streaming policy, quality profiles, local shadow and relief atlases, and tyre record limits are unchanged.

The boundary starts fading 140 m from the edge. Crossing resets the player facing inward, at least 220 m inside both axes. This avoids a long warp from corners. The delivery district and Wadi event use their existing smaller play areas. New peaks are navigational features, separate from the discovery totals and Series medals.

## Verification

Run `npm run build` followed by `npm test`. Then use Playwright with the project's local browser setup. The following examples use Chromium.

```sh
export CHROME=/usr/bin/chromium
python3 scripts/rally-study.py --mobile --quality auto --mode 3 --region liwa \
  --script scripts/world-study.js --shots liwa,badayer,lahbab,fossilrock,return \
  --render-on liwa,badayer,lahbab,fossilrock,return --hud --output out/outer
python3 scripts/rally-study.py --mobile --quality auto --mode 1 --region liwa \
  --script scripts/world-study.js --shots scan-liwa,scan-badayer,scan-lahbab,scan-fossilrock \
  --output out/summits
python3 scripts/start-drive.py --embedded --tow
```

To measure the cost of the new shapes, insert `sampling` after a scan in the comma-separated list of shots. That stage runs the same tile queries with the ridge function disabled and enabled, alternating the order across three pairs. The sampling probe restores the field before advancing the clock.

The first drive crosses the former limit in each region and verifies a corner return. The summit sweep visits all 32 primary crests, evicts distant tiles and checks the rebuilt ground with Rapier rays. Height tests distinguish solid scenery above the surface from the sand itself. Use `--webkit --offline` with the start script for an additional check of the single-file build.
