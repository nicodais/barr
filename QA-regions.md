# Regional terrain and the opening drive

The comparison build is `a712dba` (Wadi Sabr gates). The four additional
regions use different bedding angles, weathering and summit profiles. The
phone mesh keeps all five exposed beds and all contact and crown rings.
Both near and far draw ranges use the same points around the foot.
Player collisions still use the high-detail local heightfield.

## Reproducing the checks

Run `npm run build` before `npm test`. Use Playwright with Chromium and
WebKit installed. Point `CHROME` to a local Chromium if needed. To compare
with a previous build, pass its frozen web directory to `--root`.

```bash
python3 scripts/rally-study.py --mobile --cold --mode 1 --region liwa \
  --script scripts/opening-study.js --shots opening --output out/regions/afterChrome
python3 scripts/rally-study.py --mobile --cold --mode 1 --region liwa --webkit \
  --script scripts/opening-study.js --shots opening --output out/regions/finalWK
python3 scripts/rally-study.py --mobile --mode 3 --region fossilrock --size 824x401 \
  --quality low --capture --textures --webkit --script scripts/rim-study.js \
  --shots fossilrock,liwa,badayer,lahbab --output out/regions/rimC
```

## Fixed-input comparisons

Each cold run drove the wagon in Liwa at 30 simulation steps per second for
900 frames. The timer covers the gameplay update and skips presentation.
The first three seconds cover 90 frames. The tests used the low mobile
profile with no change to the drawing resolution, sand grid or view distance.
The shared host adds considerable timing noise. Count columns describe the
work performed, regardless of elapsed time.

| Browser and build | Full terrain builds | Edge repairs | Full scatter rebuilds | Light map uploads | CPU p95 first 3 s | CPU p95 full 30 s | Updates above 33.3 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Chromium reference | 413 | 0 | 349 | 109 | 93.1 ms | 38.7 ms | 59 |
| Chromium candidate | 187 | 228 | 91 | 86 | 63.5 ms | 37.6 ms | 58 |
| WebKit reference A | 413 | 0 | 349 | 109 | 75 ms | 26 ms | 24 |
| WebKit candidate A | 187 | 228 | 91 | 86 | 33 ms | 26 ms | 23 |
| WebKit reference B | 413 | 0 | 349 | 109 | 50 ms | 36 ms | 52 |
| WebKit candidate B | 187 | 228 | 91 | 86 | 40 ms | 31 ms | 35 |

These pairs started with zero inner tiles pending and ran consecutively,
one browser at a time. Earlier WebKit runs with unfinished streaming varied
more. The reference began with 29 tiles pending, made 442 full builds and
logged a 99 ms CPU p95. The final build began with three tiles pending,
made 190 full builds and logged 42 ms. An intermediate build run alongside
the test suite reached 131 ms. Scheduling, especially near launch, varied
too much to attribute those differences solely to the changes.

All final runs avoided resampling the interiors of 228 tiles, representing
378,660 grid vertices. The live geometry check matched all 12 full reference
builds, including normals, skirts and colours. Another 30 cases in the unit
suite compare against the pinned terrain builder with different cache
resolutions. The car finished about 2.7 m from the reference endpoint,
at 99.4 vs 98.8 km/h. The first logged position difference was 1 mm on
frame 690. The largest coarse cache in these paired runs was 278,046 bytes
on the reference and 258,444 bytes on the candidate.

The full-run p95 changed less than the initial p95. Some stalls remain.
For example, Chromium's first 90 updates had a p99 of 254.7 ms on the
candidate and 177 ms on the reference. With only 90 samples this is the
single worst update. Physical Safari and Chrome frame pacing, memory and
thermal performance require real devices.

## Additional browser checks

```bash
python3 scripts/rally-study.py --mode 3 --side --region badayer --mobile --gpu \
  --phone-profile --size 824x401 --lite --script scripts/flag-study.js \
  --shots 0,1,2,3,4,5 --render-on 0,4 --output out/regions/flags
python3 scripts/rally-study.py --mode 4 --region delivery --mobile --arabic \
  --taps --offline --webkit --output out/regions/tap
python3 scripts/endurance.py --webkit --mode 1 --region liwa --continuous --drifts \
  --buffer 240 --play-seconds 31 --seconds 1200 --quality auto --retained \
  --output out/regions/live
```

## Contact and geometry

WebKit Free Roam drove and repositioned the chase camera in one session,
changing areas through the game. The nearest formations were viewed from
the same bearings with the same daytime light. The study checked each
wall against the terrain independently of the contact-shadow solver.

| Area | Walls | Wall triangles submitted before / after | Rock-to-sand crossings | Shadow contact error p95 |
| --- | ---: | ---: | ---: | ---: |
| Fossil Rock | 21 | 7,680 / 5,088 | 1,008 | 8 mm |
| Liwa | 22 | 10,680 / 7,104 | 1,056 | 9 mm |
| Al Badayer | 24 | 10,680 / 7,104 | 1,152 | 9 mm |
| Lahbab | 21 | 7,680 / 5,088 | 1,008 | 9 mm |

Wall attributes totalled 4,060,672 bytes before and 2,658,656 bytes after,
excluding shared indices and textures. The four views submitted 36,720 and
24,384 wall triangles respectively. Across the new 4,224 sampled columns
there were no folded face rows, missing crossings or exposed bottom rings.
The largest shadow contact error was 0.169 m. In each build all 61 loose
rock submissions checked had at least one vertex within 1 cm of or below
the rendered sand. This sample cannot establish contact at every camera
position. The seeded steep-slope tests separately exercised 7,440 desktop
and 5,952 mobile contacts.

The launch screen works through pending terrain during asynchronous asset
and GPU waits. The simulated clock remains stopped. Once driving, a changed
neighbour can update a tile's edges in place, and interior ground cover
keeps its existing transforms. New scatter cells append in stable order
until eviction or reset. The scatter test cross-checked full matrix buffers
over 285 frames, including capacity limits, density changes and teleports.

## Rendered checks

- Chromium WebGPU on a touch viewport reached all six Al Badayer Trail Hunt
  flags. The study inspected 30 post bases after moving the player and
  reloading terrain. All met the 2 mm placement tolerance, accounting for
  90 cm of buried mast or 43 cm of buried stake. Flags 0 and 4 were rendered.
- The automatic quality launch trace in Chromium WebGL had 42 programs by
  the start and acquired zero additional programs in 18 driving frames.
  The first drive frame still showed 20 queued terrain jobs, falling to
  11 by frame 18. Asynchronous prefill depends on the work available and
  how soon the browser returns control. Run this check with
  `python3 scripts/launch-study.py --race sport --frames 18 --materials --buffer 264 --output out/regions/launch`.
- Arabic Karak Rush in the standalone WebKit game passed 25 pedal and
  steering taps plus four rotations with an input held.
- The separate continuous WebKit drive in Liwa completed 31.42 game
  seconds with 31.00 seconds in motion, 376 drawn frames, four slide
  inputs and zero resets. Scene attribute buffers ranged from 21.91 to
  22.54 MiB and ended at 22.13 MiB. That measure excludes other browser
  and GPU storage. The renderer reported 36–37 textures and 102–199
  uploaded geometries as new terrain appeared. This was a stability test
  with a 240 by 125 software framebuffer. It took 301.25 seconds of wall
  time after warmup, including competing QA jobs.
- The full build and automated suite passed. The ZIP passed CRC verification
  and its standalone game matched the generated HTML byte for byte.
  SHA-256 of the game is
  `d844cbd232b244e068c3d10c29304447c2a548c174b405c2d9fbce3846a1823a`.
