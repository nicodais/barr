# Shamal 0.34 verification

## Scope

I used the production bundle and the standalone HTML with local-only Chromium and SwiftShader. The mobile cases use touch events, mobile viewports, high pixel ratios and orientation changes. Software rendering can confirm submitted work, shader compilation and state transitions. It cannot establish an iPhone or Android GPU frame rate, thermal behaviour or a Safari memory limit.

The scripted runs advance the actual game clock and Rapier simulation. Long runs draw selected frames. The test harness limits the drawing buffer for software rasterization. UI geometry is measured in CSS pixels. The reported fps on a scripted clock is useful only for checking the meter.

## Game modes

| Check | Observed during development |
| --- | --- |
| Tour | Both a conservative and a faster driver completed the 12 stages. The faster run earned 10 golds and two silvers. |
| Derby | Three Sirocco Bowl laps and two Wadi Switchback laps. The driver could continue from the finish line and retry. |
| Gate Sprint | Completed a Liwa race with three medal rivals and checked replay, retry and recovery. Also tested the Arabic time trial at Fossil Rock. |
| Expeditions | Moreeb, Empty Quarter, Festival, Canyon and Storm all reached the finish. Intentional recovery added three seconds. |
| Style Rush | Linked moves, brake-to-bank, last-chance banking, finish, replay and retry. Completed runs in the four open regions. |
| Trail Hunt | Collected six flags in each region after checking the approaches for slopes and obstructions. Checked centre bonuses and recovery. |
| Karak | Drove to an empty glass and to the 60-second limit in Liwa and Wadi. The timed drives covered 818.77 m with 86% left and 494.49 m with 100% left respectively. Captured the generated share payload without publishing it. |

The Series tests cover reading an existing Workshop save, capping malformed values, rank improvements, one-time rewards, livery unlocks and sector comparisons. The browser tests exercised English and Arabic navigation and a simulated standard controller. The six timed event overlays were checked with buttons and joystick at the start and while driving, in 15 sizes from 280 × 370 through 1024 × 768. That gives 360 layout cases. The final runs passed after corrections to the narrow and mid-width overlays. A further 60 free-drive cases checked the compass window, marker limits and tap targets with both touch layouts. Karak uses its own dashboard checks.

## Mobile renderer

* The frame scheduler tests inject 60, 90 and 120 Hz display clocks, slow delivery and recovery. They verify the frame limit, queue bounds and return to a faster cadence. Recovery mode keeps its existing 30 fps ceiling.
* For the chase view tests, the CPU compares the winding of every omitted test face against thousands of eye positions, including around bin boundaries. Shared or double-sided panels, articulated wheels and a shadow pass keep the original faces.
* The sand tests preserve normals, linear grain intensity, roughness channels, triangle winding and shared terrain indices. A moving camera visits 96 poses, including a recentered patch and a 16-to-32-bit index promotion. A second copy of the index data receives only the indicated uploads and must match the working buffer.
* Over 2,600 positions on a winding route, 801 terrain scans were skipped. The retained tiles, detail levels and physical grid boundaries matched a full scan at every skipped position.
* The two-thumb test holds steering, switches from Drive to Slide and back 400 times in five phone layouts and cancels the touches. It also checks a direct handbrake press and verifies that steering centres again.

### Comparing 0.33 and 0.34

I ran the same wagon controls on the Liwa free-drive start in both builds. The WebGL 2 test used a touch viewport of 844 × 390 with the drawing buffer capped at 448 × 207 for both versions. The saved 127-sample trajectories matched exactly at the recorder's precision. Both versions retained 2,195 contact samples at the crest.

| Rendered sample | 0.33 submitted triangles | 0.34 submitted triangles | Reduction |
| --- | ---: | ---: | ---: |
| 44.9 km/h | 338,590 | 303,734 | 10.3% |
| 104.7 km/h | 347,163 | 304,591 | 12.3% |
| 103.7 km/h | 374,870 | 325,420 | 13.2% |

These are submitted triangle counts, including variable wildlife. In all three views the wagon fell from 112,994 to 81,818 triangles. The landmark geometry arrays in this region fell from 51.15 to 40.42 MiB. These figures cover specific allocations and draw work. They do not measure total tab memory or imply an equal change in frame rate.

I also captured the same frame with and without panel culling at five camera positions on each of the wagon, pickup, buggy and bike. The decoded WebGL 2 JPEGs matched pixel for pixel across these 20 pairs. The side, front and closest rear viewpoints submitted the complete bodywork.

### Sustained driving and packaging

* Both backends also completed continuous browser-clock tests through a rotation. After warm-up the harness scheduled eight ten-second observation intervals. WebGL 2 reached 127 submitted frames and WebGPU reached 88, with a 310-pixel long edge on a CPU renderer. These runs check continued callbacks, resize and submission. They are far slower than real GPU rendering, and simulation time advances less during slow frames.
* The 170-second mobile Style Rush run finished twice, retried, changed orientation four times and drew seven sampled frames. Unique scene geometry buffers stayed within 60.53–60.97 MiB. The retained JavaScript heap was 29.25 MiB at 60 seconds and 29.16 MiB at the end. The graphics API texture estimate peaked at 47.27 MiB. The checks included a 384-pixel long-edge limit on the software GPU.
* The Gate Sprint endurance test ran 660 simulated seconds with sound and medal rivals. It completed 13 races, passed 138 gates, saw no stalled races or recoveries and exercised three rival audio channels. The run included 573 seconds on the course, 12 rendered samples and four rotations. Scene attribute buffers measured 62.71–63.64 MiB. Estimated texture allocation reached 49.52 MiB and stayed there from the two-minute sample through the end. The largest recorded retained heap was 30.86 MiB and the final sample was 29.20 MiB.
* The earlier desktop WebGPU run covered 150 seconds, sampled eight frames, then tested the explicit low-memory restart. A separate low-memory run respected the recovery limits with a saved Ultra preference.
* The offline run checked pause, resume, braking, a finish, replay, card export and retry. The Windows build cross-compiled on Linux. I checked ZIP integrity and compared the embedded game to the standalone HTML byte for byte. I could not execute the Windows app here.

## Repeating the checks

Use the prerequisites in README.md, Python Playwright and Chromium. Set `CHROME` to the Chromium executable if needed.

```sh
npm run build
npm test
python3 scripts/guide.py --zip
python3 scripts/series-menu.py
python3 scripts/rally-study.py --mobile --mode 1 --side --layouts --output out/layout-rush
python3 scripts/rally-study.py --mobile --mode 1 --touchcycles --quality auto --size 824x391 --dpr 2.5 --output out/thumbs
python3 scripts/rally-study.py --mobile --mode 1 --lite --size 844x390 --script scripts/mobile-draw.js --shots start,dune,slide,end --render-on start,dune,slide --output out/mobile-draw
python3 scripts/rally-study.py --mobile --mode 1 --quality auto --lite --size 844x390 --script scripts/panel-study.js --shots wagon,pickup,buggy,moto --output out/panels
python3 scripts/karak.py --long --wadi
python3 scripts/endurance.py --rush --quality auto --region liwa --drifts --render --retained --textures --seconds 170 --interval 30 --buffer 384 --rotate 40
python3 scripts/endurance.py --race --quality auto --region liwa --render --retained --textures --sound --seconds 660 --interval 60 --buffer 384 --rotate 150 --output out/race
```

Add `--gpu` for WebGPU in the drive studies. Each row in the draw study reports the preceding rendered pose. With `--continuous` the endurance harness uses the browser animation clock. The interactive `?perf=1` option shows the last 12 seconds of actual driving intervals under Quality. Pause, replay, hidden time and photo mode are excluded.
