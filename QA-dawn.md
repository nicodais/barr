# Shamal mobile sand, launch and recovery checks

Local gameplay commit `62286d9` was compared with a frozen web build of
`40f9ae4` on December 31, 2026. The checks used Playwright on Linux with
mobile touch viewports and software rendering. Runs were serial. They
cannot establish iPhone Safari or Android Chrome frame rates, touch
latency, physical memory use or thermal stability.

## What changed

- The 48 m sand patch now starts on the nearest 2 m landscape sample
  on mobile. Subsequent 8 m moves have a 25 cm dead band. Fossil Rock
  used to rebuild its patch after less than 1 cm of travel.
- Both mobile rendering paths send changed rows of the 193² contact and
  320² tread maps. The rows include the neighbouring normal samples and
  changes accumulated across skipped draws. A reset, new target,
  untracked write or highly fragmented change uses a full transfer.
- The existing opening WebGL draw now prepares hidden spray and track
  buffers with zero indices. The three ballistic input arrays reserve
  6,000 grains on phones or 3,900 on limited devices, down from 9,600.
  Every selectable mobile quality setting still has its original emission
  limit. The desktop ring stays at 9,600.

## Measured transfers

Fossil Rock, Auto, wagon, cold start, 812 × 390 viewport and 448 × 215
drawing buffer. The probe captured the typed arrays passed to WebGL or
WebGPU. It reconstructed both maps and checked every byte against the
live CPU images after each of 18 submitted frames. It included straight
acceleration, changes of direction, a slide and up to 31 intervening
callbacks without a draw. All five captures logged the same trajectory.

| Sample | Previous | Current |
| --- | ---: | ---: |
| Chromium web, geometry and both sand maps, first six frames | 5,413,224 B | 1,536,208 B |
| WebKit, same sample, previous web and current standalone | 5,393,268 B | 1,508,716 B |
| Contact map, 18 frames | 2,681,928 B | 1,278,432 B |
| Tread map, 18 frames | 6,963,200 B | 2,888,960 B |
| Total texture writes for the two maps | 35 | 54 |

The map totals matched on Chromium WebGL, Chromium WebGPU and WebKit
WebGL in the new build. The previous samples used WebGL. The change
saves 57% of the two textures' requested bytes at the cost of more
calls. The six-frame sample includes typed buffer uploads and only the
two sand textures. It excludes the loading pass, where some work now
happens. These figures measure requests to graphics APIs. They do not
measure driver memory or total GPU traffic.

## Cold starts

Three runs per build per engine, 24 driving callbacks each, 288 px
software buffer cap, Auto at Medium. Each cell shows the median of
the three runs. Times measure work inside the game callback including
synchronous rendering. The start wait is measured separately from the
drive button to the start callback.

| Metric | Chromium previous → current | WebKit previous → current |
| --- | ---: | ---: |
| Start wait, ms | 9,691 → 10,333 | 5,463 → 5,169 |
| First callback, ms | 44.3 → 52.7 | 237 → 237 |
| Second callback, ms | 130.6 → 87.4 | 137 → 200 |
| Callbacks over 33⅓ ms | 9 → 3 | 24 → 24 |
| Total callback work, ms | 819 → 638 | 2,480 → 2,499 |

All 42 WebGL programs were ready before driving. Chromium gained time
during the opening drive and spent longer in loading. WebKit still
struggled in software and its second callback was slower. The first
physics step remains expensive. These results do not establish smooth
startup on phones.

## Driving without drawing

Three 900-callback runs per engine and build at a scripted 30 Hz
from a cold start. Medians include every trial, including one previous
WebKit run that took a different path from callback 329.

| Engine | p95, ms | p99, ms | Peak, ms | Over 33⅓ ms | Total, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chromium | 11.3 → 12.3 | 17.7 → 20.9 | 57.4 → 64.9 | 5 → 3 | 4,845 → 4,769 |
| WebKit | 15 → 13 | 23 → 23 | 90 → 73 | 6 → 4 | 6,813 → 5,786 |

All six current runs matched the most common baseline for position,
speed, attitude, wheel contact and jump and drift records at the
recorded precision. The cache held one fewer marked sand cell from
callback 496, with a 500-cell difference for one callback at the
24,000-cell eviction threshold. The changed patch boundary also changes
which distant grains qualify for deposits. The 18-frame byte comparison
checks each build against its own live texture data.

At 60 simulated seconds in Chromium, collected JS heap went from
26.50 to 26.52 MiB, backing storage from 42.75 to 42.58 MiB and scene
attributes from 22.39 to 22.23 MiB. Each build ended with 179 materials,
299 scene geometries and 311 event listeners. This measures a bounded
drive, with a growing tyre history and a changing set of streamed tiles.

## Damage and recovery

The first Trail Hunt screenshots showed a stale race clock during
recovery. The model advanced elapsed time, but the display still showed
the previous scored time. Commit `4c40385` now updates the displayed
time including existing precision and reset adjustments. Recovery never
awards a flag or adds a manual reset penalty. In the repeated Arabic
landscape test, 0:01.23 at impact became 0:03.73 halfway through the
tow. The car returned to the flag 560 m away. All nine collision tiles
had height data ready on release. The release callback took 43 ms.

After that fix, `npm run build` followed by `npm test` passed. Both
Chromium web and WebKit with the standalone file passed all five cases
across Karak Rush, Trail Hunt, Free Roam and Dune Bash, including the
Wadi variation. Checks included the first visible countdown before
scene submission, animated camera, pause, repair, cleared damage,
post-tow acceleration and the Dune Bash score layout. The 480 banked
points survived and the 720-point unbanked combo was lost. Karak Rush
dropped the order and kept the score. Held Brake engaged reverse on
Chromium web in English and on WebKit standalone in Arabic.

Continuous Dune Bash checks before the Trail Hunt clock adjustment
used a 220 × 115 software WebGL buffer and forced 100% damage in
motion. Both recovered to full health and drove above 10 km/h. The first
callback showed the countdown with no 3D draw.

| Engine and area | Impact work | Next animation callback | Recovery draws | Release |
| --- | ---: | ---: | ---: | ---: |
| Chromium, Fossil Rock | 2.5 ms | 12.9 ms | 18 | 5.183 s |
| WebKit, Liwa | 8 ms | 215 ms | 29 | 5.083 s |

A separate alternating WebKit test of six tows took 25, 5 and 4 ms on
impact with the timer first, versus 130, 133 and 132 ms when forced to
draw the scene before yielding. No test here measures when pixels
reached a phone display. WebKit's delay remains a risk.

## Scenery

The mobile rock activation test passed 48 checks per stop in Fossil Rock,
Liwa, Badayer, Lahbab and a return to Fossil Rock. In Lahbab the ghaf
and watchtower reduced 96.1 and 102.5 km/h approaches to 4.2 and
3.7 km/h, with 52% and 55% damage. The camel track slowed the car
from 98.6 to 83.9 km/h without damage. These scenery checks used the
performance commit. This final pass retained the previous region assets.

## Final build checks

- In a Badayer Free Roam simulation with changing orientation and 23
  slide inputs, the game reached 180.02 seconds. This test ran without
  drawing. A 196.4 ms callback was the worst spike. From the 60 s sample
  to the last, collected JS heap rose from 26.30 to 26.88 MiB and backing
  storage from 41.33 to 42.10 MiB. Materials stayed at 178. Explicit
  WebGL context loss, restoration and the low-memory restart check passed.
- High-quality mobile WebGPU at Liwa exercised the full 6,000-grain
  ring. During the drift, a diagnostic readback of 1,602 visible grains
  differed from the reference projection by at most 0.063 mm. A separate
  desktop WebGL drive also passed.
- Chromium passed 400 pedal changes in five layouts on each of the
  Liwa Dune Bash and Lahbab Free Roam routes. WebKit passed 25 taps
  and four rotations with a pointer held in Arabic. The Lahbab test
  originally failed its 40 km/h exit check. The previous and current
  games both hit 39.499 km/h after 25 callbacks with full throttle,
  zero steering and zero handbrake. Test commit `530e681` checks
  release and speed gain at the original sample and the 40 km/h
  threshold ten callbacks later for this route. Both reached 41.171 km/h
  and had identical trajectory logs. Liwa keeps the original threshold
  and timing. No game code changed in this test correction.

## Continuous Free Roam on the final build

The Fossil Rock runs used alternating slide input, a 240 px buffer cap
and software WebGL. The table shows wall time after warmup, moving
time on the game clock, cumulative draws and the largest callback
observed in the snapshots. The two clocks diverge when a software
renderer misses refreshes. The texture figures estimate explicit
allocations at the API. Driver caches and tab overhead are unmeasured.

| Browser | Wall seconds | Moving seconds | Draws | Slowest callback | Peak textures | Peak scene attributes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| WebKit | 121.6 | 55.33 | 669 | 271 ms | 13.17 MiB | 22.47 MiB |
| Chromium | 108.6 | 31.25 | 375 | 201.4 ms | 19.32 MiB | 22.44 MiB |

Both sessions completed without a tab reload, crash or manual reset.
During the Chromium test, collected JS heap rose from 21.39 to 26.67
MiB as the tyre cache grew from 614 to 17,096 cells. DOM nodes held at
1,361 and event listeners at 311. Long frames remain. These bounded
runs cannot rule out a crash in a longer session.

## Reproduction

Use an installed Playwright WebKit and set `CHROME` to a Chromium
executable. Choose a unique output directory for each browser and
revision. For a web comparison add `--root` with a frozen copy of
the earlier build. Add `--webkit` for WebKit. For the map probe,
add `--offline` for the standalone edition or `--phone-profile --gpu`
to select WebGPU on Chromium.

```bash
npm run build
npm test
python3 scripts/launch-study.py --race sport --buffer 288 --frames 24 --materials --output out/check-launch
python3 scripts/rally-study.py --mobile --cold --mode 1 --region fossilrock --quality auto \
  --lite --size 812x390 --script scripts/sand-rows-study.js --shots study --output out/check-maps
python3 scripts/rally-study.py --mobile --cold --mode 1 --region fossilrock --quality auto \
  --script scripts/contact-study.js --shots study --output out/check-drive
python3 scripts/start-drive.py --tow
python3 scripts/start-drive.py --tow --webkit --offline
python3 scripts/rally-study.py --mobile --mode 3 --side --region fossilrock --webkit --arabic \
  --size 780x360 --lite --script scripts/tow-return-study.js --shots hit,mid,return \
  --render-on hit,mid,return --hud --output out/check-flag
python3 scripts/endurance.py --mode 1 --region fossilrock --quality auto --continuous --tow \
  --buffer 220 --play-seconds 10 --seconds 420 --retained --output out/check-repair
python3 scripts/endurance.py --mode 3 --region badayer --quality auto --drifts --rotate 30 \
  --heap-series --retained --seconds 180 --loss --output out/check-memory
python3 scripts/endurance.py --mode 3 --region fossilrock --continuous --drifts --tap-reset \
  --buffer 240 --seconds 120 --quality auto --textures --retained --webkit --output out/check-live-wk
python3 scripts/endurance.py --mode 3 --region fossilrock --continuous --drifts --tap-reset \
  --buffer 240 --seconds 100 --quality auto --textures --retained --output out/check-live-cr
python3 scripts/rally-study.py --mobile --mode 3 --region lahbab --quality auto \
  --touchcycles --lite --offline --output out/check-thumbs
```

## Offline package

Release 0.36 remains local. The 22,776,846-byte ZIP passed CRC checks.
Its sole file `Shamal-Dune-Bash.html` matched the 35,857,795-byte
standalone game used in the WebKit tests, the direct HTML download
and the generated manifest. The previous offline copy remained intact.

- ZIP SHA-256 `56fcd7c0fda7b72e0c60e668a0e89a164ac027b13fbe476636fa9832c2a0ac57`
- HTML SHA-256 `1c545684f8bf00e0071cf370950683b934442ae603c78b2eeff622584bada36d`
