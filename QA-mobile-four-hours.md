# Shamal mobile driving · 2 January 2027

[Four-hour backlog](docs/backlog-mobile-four-hours.md) · Local builds only. The comparison is against production `4f0a1a2`. The 120 files and SHA-256 values are in `out/mobile-four-hours/baseline.json`, with the web copy under `out/mobile-four-hours/release`. Its game hash starts with `d88a1628041e`. No site changes.

Linux Playwright uses software graphics, intercepted local requests and a touch viewport. These timings include host scheduling. They cannot establish phone frame rates, thermal stability or memory pressure. Physical Safari and Chrome checks remain open. All output paths below are relative to `out/mobile-four-hours/`.

## 02 · Where the start time went

Three fresh Chromium launches used Dune Bash at Fossil Rock, wagon, Auto medium, 800 × 392, DPR 1.5 and a 288 px test buffer cap. The normal race and vehicle menu stayed in the path. With `--startup` the probe records nested setup work, WebGL submission and blocking calls without forcing a GPU flush. Results in `launch/stages{a,b,c}` are diagnostic only.

| Stage | Median ms |
| --- | ---: |
| Start tap to attachment | 2,437 |
| Scene attachment | 427 |
| Preparation to first draw | 385 |
| Opening draw | 2,841 |
| End of draw to control | 2,426 |
| Total tap to control | 8,493 |

Each row is an independent median. The longest repeatable stage was the draw. Program log queries accounted for 2,277–2,764 ms inside the draw path, including driver waits on earlier work. The subsequent wait includes a GPU fence. These are software-driver measurements.

The physics core was ready within 2 ms of its request after Start. Building four traffic rigs before map setup accounted for much of the initial wait. Map setup began a median 1,288 ms after the tap. The player vehicle took another 137 ms to build and 547 ms to customise. These costs offered a way to remove CPU work without changing the scene or the time at which the driving clock starts.

## 03 · Start to control

The day and night convoys reuse the same body shapes. Each rig shares tyre and rim geometry across four wheels with independent transforms. The player shading pass writes directly to its final colour buffer. Ground cover reuses one dune sample per candidate and skips slope tests for rejected gravel. Asset requests, graphics settings, simulation and control timing stay unchanged.

- Vehicle changes alone (`launch/crew*`) cut the median from 6.921 to 6.455 s but raised p95 from 41.5 to 51.6 ms. Callback six hit 55–85 ms. In `launch/gc*` the spike moved and collections varied. Allocation sampling (`alloc*`) showed repeated dune queries. The new scatter code matched 13,122 fixture cells while reducing dune queries from 95,542 to 40,486.
- A separate probe compiling all visible materials up front (`driverTry*`) raised the program count from 43 to 53. Neither it nor the uniform lookup experiment shipped in this build.

### Retained build

**Keep `de1f280`.** In six alternating Chromium pairs at Fossil Rock the median to control fell 15.1% from 7.839 to 6.656 s, faster in every pair (`cover*`, `verify*`). Pre-attachment fell from 2.175 to 1.697 s. Medians for first and second callbacks went from 37.3 to 29.1 and 51.3 to 43.8 ms. P95 went from 46.4 to 44.7 ms, with no callbacks over 100 ms, new programs or missing collision rows. A 1.382 s browser gap remained. With an immediate Start at Liwa, p95 rose from 30.5 to 37.7 ms (`quick*`). A distant object blocked on a linked WebGL program. Warming only the plain material removed that query but p95 remained higher (`liwa*`, `plain*`).

The retained game hash starts with `2e9df40b27d9`. The standalone HTML starts with `9127af81539b` (`launch/cover.build`, `launch/kept.build`). Rebuilt and reran the tests successfully after removing the experiment (`launch/kept.tests`). Offline WebKit then passed Dune Bash in the pickup at Liwa, including the five-second recovery with simulated time (`launch/kept-tow.log`). Repeat the fast Liwa tap in 06–07.

### Rejected warm-up experiment

A separate experiment (`launch/experimental-pad.patch`, excluded from the retained build) prepares both untextured and cloth structures in the existing WebGL opening draw. Hidden sites use a zero-length range which is restored on success or error. The disposable 8 m Rapier pad now sweeps two tyre samples while the GPU is busy. Its temporary 400 KiB tread texture stays on the CPU. Tests check actual stamps, disposal after failures and 90 unchanged vehicle steps.

Use `CHROME=/usr/bin/chromium python3 scripts/launch-study.py --race sport --region fossilrock --buffer 288 --frames 24 --materials --profile --max-new 0 --output <path>`. Add `--root out/mobile-four-hours/release` for the release. Pair order is AB, BA, AB and then reversed in the confirmations. Under `launch/`, suffix 0 refers to the release and 1 to the candidate. Each entry compares run medians. P95 is the second slowest of 24 callbacks per run.

| Cold launch · pairs | Control, s | First, ms | Second, ms | p95, ms | Over 100 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chromium Fossil Rock · 9 · `pad*` | 8.346 → 7.276 | 40.8 → 32.3 | 52.2 → 49.8 | 41.8 → 42.6 | 0 → 0 |
| Chromium Liwa · 6 · `oasis*` | 7.101 → 6.821 | 47.1 → 41.5 | 25.6 → 28.5 | 36.2 → 30.9 | 0 → 0 |
| WebKit Fossil Rock · 6 · `coldkit*` | 5.690 → 4.944 | 214.5 → 222 | 126.5 → 165 | 169 → 202.5 | 5.5 → 5.5 |

Chromium Fossil Rock p95 fell from 48.1 to 37.1 ms in the initial three pairs, then rose in both repeat groups (41.6 → 49.8 and 44 → 62.3 ms). Three individual callbacks exceeded 100 ms against zero in production. One took 119.8 ms at the first crossing, including 76.2 ms in ruts. Three repeats at the same position took 24.6, 17.3 and 21.3 ms. The other two stalls were draws in `pad1g`. Keep these traces for 06–07. Liwa used `--dwell 0 --fixed-hz 30`. All 12 Liwa position traces matched. The first distant object caused a >3 ms program log query on all six reference runs and none on the candidate. No late programs or missing collision rows occurred in the 42 runs.

WebKit (`--webkit`) reached control sooner on all six pairs. Callback timings varied with host load. P95 improved in four individual pairs and in each three-pair block (247 → 211 and 160 → 153 ms), but the pooled median rose. Counts above 100 ms worsened in the first block (18 → 23) and held at 5 in the second. **WebKit smoothness remains open.** On callback two the median draw went from 98.5 to 122 ms, work outside draw from 33.5 to 33 ms and the preceding browser gap from 155 to 182 ms. Inspect the repeat visit in 04. Real-time step counts varied in WebKit. One reference ended 27 cm farther along. The falcon, gazelle and distant Al Madam also had occasional first-use waits on Chromium despite precompilation.

### Regression checks

On the retained build, all 105 positions in a slide matched across the WebKit release and the offline WebKit and Chromium runs (`grip*`). Traffic contact, delayed CSS with raw assets and the five-callback WebGPU check passed (`car`, `newraw`, `newgpu`). The `pad*` rechecks below exercised the rejected variant and need repeating on the combined build.

- In-game ground cover matched at 12,580 placements across 28,125 cell visits around spawn and landmarks. Chromium covered Liwa and Lahbab. WebKit covered Al Badayer and Fossil Rock (`cells-*`).
- All 72 convoy batches matched. Unique vertex and index arrays fell from 3,210,744 to 2,235,648 bytes on mobile and from 6,315,888 to 3,897,552 on desktop. These counts exclude GPU memory. All four player models retained their geometry and vertex colours (`vehicle*`, `desk*`, `ride-*`, `webkit-*`). Liwa mean absolute RGB differences were 0.63 and 0.56 out of 255 by day and night (`look*`), then 0.63 and 0.37 on the experimental build (`padLook`).
- Day and night traffic collisions passed again (`padCar.log`). Across 40,320 Liwa wheel checks, collision bodies stayed aligned. Penetration peaked at 1.51 cm. Clearance over uneven ground reached 33.3 cm. The weak shadow under traffic remains visible on mobile (`car.log`, `seats.log`).
- All 105 poses in a Fossil Rock slide matched between the WebKit release and standalone WebKit and Chromium (`grip0`, `padGripKit`, `padGripChrome`). Sand spray particles differed between captures. All 48 CPU-only updates at 12 Hz matched across a tile boundary (`cross0`, `cross1`). Rapid Start with delayed CSS and raw assets passed. WebGPU opened with 64 pipelines and added none in five callbacks (`padRaw`, `padGpu`).
- Offline WebKit passed the four race and vehicle starts, minimap and five-second tow tests with simulated time and rendering suppressed after attachment (`pad-modes.log`). Offline Chromium passed Arabic Karak touch layout switching, nine viewport checks, braking, cancellation, keyboard and restart checks (`pad-input.log`). Brake to reverse still needs a full driving check in 08.
- `npm run build` then `npm test` passed on the retained build (`launch/cover.build`, `launch/cover.tests`) and the rejected variant (`launch/validated.build`, `launch/validated.tests`). The rejected game SHA-256 begins `329827d5c564`, standalone HTML `748dab73ce6f`. Rechecked all 120 reference hashes. The local `compare.py` reads matched pairs, e.g. `python3 out/mobile-four-hours/compare.py launch/oasis abcdef`. Summaries under `launch/*-pairs.json` separate measured work from browser gaps.

## 04 · WebKit second navigation

Use the launch command in 03 with `--webkit --warm`. Each fresh process drove 24 rendered callbacks, navigated in the same tab and repeated the drive. Results below are medians of three alternating pairs unless noted. The 288 px cap applies only to this measurement. The browser routed both visits to local files. No network cache performance was measured. Evidence is under `out/mobile-four-hours/visits/`.

On the retained first-pass build (`arrive*`), time to control dropped from 4.639 to 3.680 s and p95 of browser gaps from 50 to 38 ms. Callback p95 stayed at 111 ms. Counts over 100 ms rose from 2 to 3. Draw submission p95 went from 63 to 71 ms, texture calls held at 6 ms and buffer calls at 1 ms.

- The new `--visits` diagnostic keeps both traces, process memory, page lifetime and object timings. In single runs (`layers0`, `layers1`) WebKit unloaded the first document. WPE web process private memory on the local build was 194 MiB in the first menu, 752 after the drive, 754 in the second menu and 859 after the second drive. Both starts had 89 geometries and 34 textures. The next page inherited a large process footprint. This cannot identify how much was still live or reclaimable.
- The final full-screen pass and the tyre contact mesh accounted for 430 and 168 ms of 1,334 ms in second-visit WebGL draw calls. Timings include waiting for earlier work. An experiment shared motion samples, used explicit texture levels and skipped inactive effects. Six WebKit comparisons on the same HDR image gave identical output bytes (`shadecmp.log`), but p95 worsened from 124 to 194 ms and callbacks over 100 ms from 6 to 20. Host timings varied sharply. Excluded `glass.patch`.
- Explicit WebGL context release on a non-cached page exit left a similar footprint in the diagnostic and raised p95. The next menu still occupied 748 MiB in one diagnostic. In three pairs (`exit*`) p95 rose in every pair, median 159 → 171 ms, and gap p95 rose 49 → 77 ms. Counts above 100 ms fell 6 → 5 and control fell 4.999 → 4.193 s. Excluded `exit.patch`. The production context restoration and back/forward cache behaviour remain intact.

- After the restart fix, three more real-clock pairs (`retained*`) reached control in 5.941 → 4.512 s. Callback p95 increased 141 → 196 ms, with nine callbacks over 100 ms in each median run. The drives shared inputs but the frame times changed the exact positions. The area disposal path runs only when changing regions. Use the final combined check to judge the opening drive.
- Tried discarding only the unsampled HDR depth buffer before the WebGL resolve. A probe verified one discard per draw, on the intended target, with no GL errors on either engine. Three WebKit pairs using `--fixed-hz 12` matched all 24 positions. Callback p95 rose 122 → 150 ms against production (`depth*`) and 153 → 263 ms against the local build without the discard (`depthOnly*`). The second comparison had 10 → 18 callbacks over 100 ms. Excluded `depth.patch`.

### Draw the sky after the solid foreground

The mobile WebGL scene keeps the existing sky, mountain and dune shaders in their original relative order. Solid foreground geometry now supplies depth before this backdrop is drawn. That gives the GPU an opportunity to reject hidden fragments. Transparent spray and dust still draw last. No change to resolution, view distance, geometry, texture sampling, simulation or preparation timeouts.

Three alternating pairs per row against `4f0a1a2`, with the same browser settings as above. Fixed steps feed the simulation a deterministic clock. Browser callbacks and measured work use real time throughout.

| Fossil Rock · wagon · Auto medium | Control, seconds | First / second, ms | Callback p95, ms | Count over 100 ms | Sum of 24 callbacks, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebKit second visit · fixed 12 Hz · `sky*` | 5.334 → 4.437 | 127 / 138 → 137 / 103 | 172 → 137 | 11 → 7 | 2,535 → 2,307 |
| WebKit second visit · normal · `skyReal*` | 5.616 → 4.633 | 173 / 206 → 155 / 141 | 223 → 222 | 24 → 20 | 3,856 → 3,546 |
| Chromium cold · normal · `skyChr*` | 12.239 → 12.164 | 70.3 / 80.5 → 51.2 / 91.2 | 91.8 → 73.4 | 1 → 1 | 1,208 → 1,080 |

All 24 positions matched with fixed steps. The 20% p95 improvement there did not carry through to the normal clock, where p95 was essentially flat. On the normal clock, simulation positions vary slightly and the host was under heavy load. Work across the 24 callbacks and counts over 100 ms improved in every normal WebKit pair. These compare the combined build with production. They cannot isolate the sky change or establish a Safari speedup.

Chromium matched all positions and improved total work, peak and counts above 50 ms in every pair. The median browser gap p95 worsened 624 → 742 ms, with 23 gaps over 100 ms in both builds. The median second callback also worsened. Recheck browser scheduling in the next passes. All 18 traces had 43 opening programs, no late additions and no missing height rows on this short route.

`scripts/panorama-study.js` compares full RGBA buffers from two renders of the same scene and camera before physics advances. Use `rally-study.py --mobile --mode 1 --region fossilrock --cold --quality auto --lite --script scripts/panorama-study.js --shots fossilrock-start,fossilrock-turn,fossilrock-high,fossilrock-low,fossilrock-night` and append corresponding shots for each region. The first diagnostic (`order.js`) supplied both orders explicitly. Across all four regions, 20 WebKit landscape pairs were byte-identical. Chromium portrait matched 19 of 20. Lahbab at night differed in 12 of 1,316,640 channel values, by up to 23 levels (`orderLive`, `orderPortrait`). On repeating Fossil Rock and Lahbab in portrait using the standalone HTML and the checked-in probe, all ten pairs including the night view matched exactly (`orderOffline`). The original discrepancy remains unexplained.

**Keep the panorama change for the combined checks.** The fixed route and Chromium callback p95 improved and the normal WebKit count over 100 ms fell. The normal WebKit p95 target remains open. `npm run build` and `npm test` passed (`visits/sky.build` and `visits/sky.tests`). Game SHA-256 begins `373f7c17b14f`, standalone `5818ad80a5df`. All 120 reference files still matched the manifest. No physical device, deployment or distribution test.

A continuous WebKit Dune Bash check (`visits/follow`, Auto low, 288 px cap) ran for 71.86 seconds of wall time with three rotations, 352 draws, 27.02 simulated seconds and 22.42 in motion. The damage callback took 8 ms and the next frame opportunity came at 160 ms. Recovery drew 29 frames over 5.005 seconds and driving resumed. Rendering continued when the straight-line drive stopped near (−48, 637) for the last 3.92 simulated seconds. The final snapshot had no highlighted reset. Revisit this position with `--tap-reset` and a longer drive. The texture estimate peaked at 14.67 MiB. Ten-second callback p95 ranged from 160 to 254 ms. This was a stability check on a heavily loaded software renderer.

## 05 · Restarts and region changes

The old area cleanup used `instanceof` against the pinned Three.js classes. On leaving Fossil Rock, 103 of 105 unique resources belonged to the newer scenery builders and missed cleanup. The fix uses Three’s mesh flags, releases shared buffers and materials once per region and returns the borrowed oasis reflection shader before clearing the group. Atlas textures shared across areas retain their own lifetimes.

Run `python3 scripts/rally-study.py --mobile --mode 1 --region fossilrock --quality auto --cold --lite --restarts 8 --output <path>`. Add `--webkit` for WebKit or `--root out/mobile-four-hours/release` for the reference. Each tab alternates Fossil Rock, Lahbab, Liwa and Al Badayer. Every visit includes a restart, rendered spawn and landmark, real left and brake taps, held throttle and release. Each change includes a simulated five-second tow. The probe checks raw release immediately and allows the existing throttle filter to decay over seven ticks. It counts disposal events, WebGL creates less explicit deletes, persistent input listeners and DOM nodes. No forced GPU readback. Chromium heap samples follow CDP garbage collection. WebKit uses web-process private memory (USS) with natural collection. Neither measures actual phone GPU memory.

- Two 20-change runs (`visits/long1`, `visits/longkit1`) each disposed all 2,135 tracked resources once. On returns 12, 16 and 20 both engines reported 144 geometries, 664 buffers, 150 vertex arrays, 41 textures and 40 programs. Chromium JS heap rose 23.90 → 24.19 MiB between visits 12 and 20. Backing storage held at 45.69 MiB and all old sampled objects cleared. WebKit private memory ranged up to about 1,181 MiB. At visit 18 all old weak references had cleared. At 20 the last two areas were still observable. The process footprint and real-device memory pressure remain open.
- Three alternating pairs of eight changes per engine (`visits/{chrome,kit}-cycles.json`) released 16 → 854 of 854 tracked resources, with zero duplicates. Eighth-return medians in both engines fell from 168 to 141 geometries, 756 to 654 buffers, 173 to 149 vertex arrays and 43 to 40 programs. Both retained 41 textures and 56 colliders. No reloads or input failures. Persistent input listener counts held at 41 in WebKit and 42 in Chromium.
- Chromium backing storage after collection fell from 48.56 to 44.64 MiB. Its growth between returns four and eight fell from 1.51 to 0.01 MiB. Heap changed from 23.74 to 23.56 MiB. WebKit USS changed from 1,132 to 1,137 MiB at return eight and 1,198 to 1,193 MiB at peak. These runs show fewer retained graphics resources. A reduction in total WebKit process memory is unproven.
- `visits/regions{Kit,Chrome,GPU}` passed seven staged views apiece. These cover all four regions in WebKit WebGL, Chromium WebGL and Chromium WebGPU. Identical telemetry, rebuilt landmark identities and pool coordinates followed each move. Repeated captures of Al Madam and the Liwa oasis differed by 0.43–1.99 levels per channel on average, including distant scenery changes. The pool, palms, buildings and reflections remained visible.
- The Arabic standalone build passed another five changes in WebKit (`arCycles`). WebKit also passed Brake through a stop into reverse, 25 taps and four rotations with the pedal held (`revKit`, `tapKit`).
- The Chromium two-thumb test passed its usual settled start but initially flagged both production and local cold starts. It was rounding 0.029850 rad to 0.030 before enforcing the 0.03 slip limit. The test now compares full precision and only rounds its log. Cold control, the powered slide and 400 pedal changes across five layouts then passed (`precise`). Handling and thresholds are unchanged.

## 06 · Rock programs on the first turn

`terrain/origin-*` reproduced the three late links against `4f0a1a2`. The two rock shapes share one material but need different programs. The cliffs use a normal mesh and the loose outcrops use instance transforms and tints. The existing opening compile can use one actual mesh of each kind without drawing hidden geometry. A second source of stalls remained. Three looks up the shader’s uniform and attribute locations on first use even after linking.

- In single diagnostic drives (`samples-*`), selecting the two layouts stopped the late links. Both layouts still issued late uniform queries.
- The first timing experiment prepared uniform locations only when the browser advertised parallel linking (`ready-*`). WebKit exposed that extension. Chromium here did not. In three pairs Al Badayer’s affected sample fell from 82.6 to 63.8 ms but total work in the four draws rose from 162.7 to 208.4 ms. Excluded this version.
- A five-visit tour in the same tab also exposed repeated linking. After the initial fix, each map change discarded the rock material, including its warmed programs. Five further rock program creations appeared on revisits and switches (`tourR`). The earlier region cleanup also left first-use work for landmark finishes on the next map.

Use `python3 scripts/rally-study.py --mobile --quality auto --cold --mode 1 --region fossilrock --script scripts/mobile-route-study.js --shots drive --output <path>` and add `--root out/mobile-four-hours/release` for the reference. Use the same mode at Al Badayer and at Lahbab, adding `--webkit` for Lahbab. Liwa runs in Free Roam with `--mode 3`. These are 360 scripted updates at 30 Hz with four real renders. The time to control is from clicking Start to the game loop starting. The GPU may finish later. Only normal launch studies include the browser’s continuous animation timing.

### Retained rock preparation

The mobile WebGL path now reads the layouts Three reports ready in the opening compile batch. It uses no new wait, draw, mesh upload, lower graphics setting or speculative physics tick. The two rock programs live with their maps in the session’s field library. Each change still releases the old terrain buffers. WebGPU and desktop preparation are unchanged. On implementations without parallel compilation the driver can block on these queries, so the start time matters.

Three alternating pairs per region against the frozen production build (`terrain/linked-regions-abc.json`). Every candidate route had zero new programs and zero first-use uniform lookups during the four draws. All 360 telemetry rows matched in every pair. Smaller is better for times, in milliseconds. These are per-column medians, including driver waits.

| Map · engine | Late links | Start to control | First draw | Target update | Target work | Four draws combined |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lahbab · WebKit | 1 → 0 | 4,680 → 4,499 | 246 → 201 | 144 | 259 → 256 | 784 → 789 |
| Al Badayer · Chromium | 1 → 0 | 7,694 → 7,183 | 38.5 → 39.6 | 82 | 89.1 → 29.6 | 170.5 → 108.2 |
| Fossil Rock · Chromium | 1 → 0 | 8,170 → 7,867 | 43.5 → 49.5 | 359 | 48.2 → 22.3 | 199.9 → 128.9 |
| Liwa · Chromium | 0 → 0 | 7,713 → 7,711 | 32.6 → 35.3 | 80 | 52.9 → 31.3 | 123.5 → 96.4 |

The known Chromium sites improved in all three pairs. The first Fossil Rock draw was slower in every pair. WebKit’s 4/4 callbacks over 100 ms persisted. Its shader work is resolved, but the render stall remains. Check these again in 07 and 10. Build and tests passed (`terrain/linked.build`, `terrain/linked.tests`). The game hash starts with `0c80e9d80243`.

In a diagnostic tour with the same input and 1,800 matching positions, the rock links stayed ready through all four changes. The project still recompiled some landmark finishes after changing areas (`tourLinked`). The probe now records region changes separately from driving. Output for the instrumented studies is in `drive-summary.json`, alongside the trajectory. The first attempt to load the shared probe returned a function to Playwright, which invoked it without a game. Wrapping the installer fixed the harness.

The separate WebGPU sweep (`terrain/gpu40`, `--lite --gpu --phone-profile`) emitted no new pipelines in 40 draws. All 900 poses and all four tyre traces matched the WebGL CPU run. It was a compilation check. Software GPU submissions including queue completion were very slow, peaking at 7.48 s.

### Changing regions without discarding shared programs

The old and new scenery can share programs while each releases its own objects. During a mobile WebGL area change the game now releases old geometry and instance buffers first, installs the new objects and asks Three to match representative materials against the existing program cache. It releases the outgoing materials even if installation or compilation fails. No extra frames or waits. Tests cover both failure paths. The first attempt (`terrain/tour-abc.json`) missed the baked trail ribbon and four links still occurred. The retained version includes it.

Three alternating Chromium pairs (`terrain/areas-abc.json`, `--shots tour --lite`) used the same 1,800 updates across Fossil Rock → Al Badayer → Lahbab → Liwa → Fossil Rock. Every trajectory matched. Over the four switches and 16 subsequent draws per run, new links fell from 9 to 0, first-use lookups from 11 to 0, and final program count remained 44. The change calls themselves added no links or lookups on either side. Median total time in the four changes fell from 1,849 to 1,746 ms. The 16 draws fell from 1,666 to 1,040 ms and the peak from 492 to 369 ms, lower in every pair for both draw measures. The median count above 100 ms stayed at four. Changes plus the four drives took 10.39 → 9.50 s. Pair C was slower at 10.44 → 14.11 s, including 2.60 s in switches, so fast switching is still inconsistent.

- A WebKit tour reproduced the identical path with zero new links or layout queries, but the first change took 1.38 s (`tourKit`).
- The eight-change restart checks passed again on web Chromium and Arabic standalone WebKit (`cyclesChromium`, `cyclesKit`). All 854 tracked resources disposed once per run. At the eighth return, both showed 141 geometries, 654 buffers, 149 vertex arrays, 41 textures and 56 colliders. They kept 44 programs through the changes, four more than the 05 result. No new input listeners. Chromium backing storage was 44.64 MiB. WebKit private memory peaked at 1,374 MiB, then dropped to 1,237 MiB. Standalone memory remains a risk. WebKit also logged three cancellations of one blob URL. No lost taps or page reloads.
- Seven landmark views in each Chromium backend matched the recorded poses from the 05 checks, with mean absolute channel differences of 0–0.37 out of 255 (`sites`, `sitesGPU`, `landmark-compare.json`). Inspected the Liwa pool and tea stand, Al Badayer palms, Lahbab tower and Al Madam buildings. Build and tests passed (`trails.build`, `trails.tests`). Retained game SHA-256 starts with `cdb7d3ac32be` and standalone HTML with `e554d74ebe61`.

## 07 · Thirty simulated seconds on mobile

Build `07cca93`. Run `python3 scripts/rally-study.py --mobile --cold --quality auto --mode 1 --region fossilrock --script scripts/cold-drive-study.js --shots road --output <path>`. Add `--webkit` for WebKit. Replace `--shots road` with `--shots sampled --lite` for 42 real WebGL submissions among the 900 updates. Every reference run adds `--root out/mobile-four-hours/release`. Auto selected Low on both engines. CPU-only updated and prepared the scene on a 390 × 844 viewport with rasterization intercepted. Render sampling used the same viewport with the 448 px test cap. This is a fixed 30 Hz input trace, with neither phone FPS nor a measurement of actual presentation times.

Per-column medians in ms against production. Six alternating pairs per engine for CPU-only after repeating in the opposite order, three per engine for the sampled draws. Crossing is the worse of updates 36 and 37. Counts are per run. Half counts are medians over six runs. The two groups use different sample counts and must be read separately.

| Engine and workload | Start to control | First | Crossing | p95 | Peak | >50 | >100 | Total work |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| WebKit CPU · 900 | 5,559 → 4,563 | 52 → 52 | 15.5 → 18 | 11 → 14 | 63 → 133.5 | 1 → 6 | 0 → 1.5 | 4,742 → 5,563 |
| Chromium CPU · 900 | 8,431 → 9,841 | 35.2 → 41.6 | 19.6 → 26.8 | 9.75 → 12.1 | 49.75 → 55.65 | 0.5 → 0.5 | 0 → 0 | 3,806 → 4,115 |
| WebKit drawn · 42 | 5,497 → 5,941 | 197 → 189 | 114 → 104 | 197 → 142 | 289 → 225 | 42 → 42 | 27 → 16 | 5,142 → 4,515 |
| Chromium drawn · 42 | 8,766 → 7,607 | 68.5 → 38.9 | 38.1 → 31.2 | 61.9 → 29.8 | 117.9 → 38.9 | 5 → 0 | 1 → 0 | 885 → 550 |

| Last 15 s | p95 | Peak | >50 | >100 | Total work |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebKit CPU · 450 | 5.5 → 6 | 14.5 → 36 | 0 → 0 | 0 → 0 | 1,313 → 1,442 |
| Chromium CPU · 450 | 5.15 → 5.4 | 40.55 → 38.25 | 0 → 0 | 0 → 0 | 1,196 → 1,218 |
| WebKit drawn · 18 | 191 → 117 | 191 → 117 | 18 → 18 | 14 → 8 | 2,142 → 1,799 |
| Chromium drawn · 18 | 25.3 → 13.1 | 25.3 → 13.1 | 0 → 0 | 0 → 0 | 153 → 141 |

- All 36 traces delivered the same 900 poses and 3,600 wheel samples, including contact positions, compression, sink, pressure, cut and shear to four decimal places. Zero rows missing when heights were needed. All CPU runs stepped Rapier 1,800 times. Vehicle and wheel hashes start with `0b1defb7` and `4120fcf2`. See `terrain/phases-cpuKit-abc.json` for the first set and `terrain/phases-cpuKit-abcdef.json` for all CPU pairs.
- The shale program previously appeared at tick 349 in all six sampled reference runs. No candidate did that. A separate herd shadow shader first appeared once per engine in the three candidates, at tick 224 in WebKit and 499 in Chromium. The worst individual candidate draws were 415 and 106 ms. The sampled medians improved, but stalls remain.
- CPU p95 rose in five of six WebKit pairs with one tie and five of six Chromium pairs. Four local WebKit runs had at least one update over 100 ms. The slowest events appeared under different work, including draw preparation and field updates. A larger cost persisted after reversing the test order. This is a regression risk even though the rendered samples improved.
- To check the cause, three additional WebKit CPU pairs tested the archived `ed33d2c` before the panorama and shader changes against production (`terrain/phases-preRocksKit-abc.json`). P95 was 14 → 13 ms, peaks 72 → 64 ms with zero events over 100 ms on either side. That reproduces neither the higher p95 nor the stalls. The release timing itself varied across the two series. A direct comparison of intermediate revisions is still needed before attributing the regression to any one change.

### Moving for the full duration

The original input crosses a seam and lands twice, then runs against a solid obstacle around update 501 at (−22.8, 445.3). Only 51 of the last 450 samples are above 10 km/h. The final columns therefore include a long stationary stretch. Keep this collision case.

The new `--shots detour-sampled --lite` check keeps the same launches, steering, handbrake and landings through update 370, then recentres steering for 140 ticks. It fails below 400 moving samples in the final 450. The CPU equivalent is `--shots detour`. One diagnostic rendered pair per engine (`terrain/turn{Kit,Chr}{0,1}`) held above 10 km/h throughout the last 450 updates. All four runs crossed nine tile transitions, reached the 24,000 mark limit, peaked at 135.967 km/h and ended at 116.966 km/h with no missing height rows. All poses and tyres matched (hashes `78f34159` and `8d100b09`). Both references linked the shale at tick 349. Neither candidate did. WebKit linked a herd shadow at tick 249. No timing claim from this extra route.

### Combined launch recheck

Same Chromium touch configuration as 02. Three alternating pairs per map, 24 callbacks each. Liwa uses an immediate Start, fixed steps and actual browser scheduling. Fossil Rock uses the usual 1.3 s menu dwell and browser timing. Times in ms. Gap is between callbacks. See `terrain/liwaStart-matched.json` and `terrain/goChr-matched.json`.

| Map | Control | First | Second | p95 | Peak | >100 | Gap p95 | Max gap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Liwa · fixed 30 Hz | 8926 → 8690 | 62.9 → 44.7 | 30.9 → 35.8 | 40.6 → 44.2 | 62.9 → 54 | 0 → 0 | 495.1 → 365.4 | 1058 → 933.1 |
| Fossil Rock · browser timing | 10445 → 9025 | 45.5 → 35.8 | 50.1 → 56.4 | 61.3 → 50.6 | 73.9 → 56.4 | 0 → 0 | 546.6 → 415.9 | 887.7 → 674.9 |

Liwa kept identical positions, no new programs and no missing rows. Total callback work fell 574.3 → 516.8 ms and browser gaps shortened in every pair. Its callback p95 still rose in two pairs. The engine and software graphics driver continue to produce large gaps.

**Review hold.** The candidate has removed the targeted shader work and passed the vehicle checks. CPU-only driving and Liwa still need attention. Recheck WebKit under normal second-visit timing, separate the panorama change from the shader changes if possible, and use a verified fallback for the review package if the regression persists. Production remains unchanged. Verified the 120 frozen release files again. No edits to `base/`.

## Final comparison · Recheck the hold

The first combined build (`07cca93`, game `cdb7d3ac32be`) reduced time to control on a normal WebKit second visit in all three pairs. Callback p95 worsened in two pairs, 163 → 176 ms. Counts over 100 ms stayed at seven. See `review/warmFull-matched.json`. Excluded the experimental late sky draw order from the review package. That was the only runtime change after 07. The original sky, ridge and dune order is checked in the sightline tests. Rock and landmark preparation, convoy and scatter work, cleanup and all graphics settings remain in place.

Same fresh-browser setup as 02, against the 120 frozen files from `4f0a1a2`. Independent medians in ms. Trials alternate and switch order for the middle pair. Six-pair sets reverse the starting order in their second half. Comparisons run at different times have different reference costs and cannot isolate draw order as the sole cause. All new traces are under `out/mobile-four-hours/review/`.

- **WebKit second visit** with normal timing, six pairs (`backWarm-abcdef.json`). Control 4,867 → 4,478, p95 207 → 163.5, both lower in every pair. Counts over 100 ms went 7.5 → 6.5, higher in the first three pairs and lower in the repeats. Gap p95 72.5 → 70. First callback 107 → 121.5 and second 121 → 115.5. All 24 callbacks remained above 50 ms in the median run. Real browser timing changes exact positions.
- **Liwa immediate Start** in Chromium at fixed 30 Hz, three pairs (`backLiwa-abc.json`). Control 7,734 → 7,040, first callback 53.1 → 43.5, second 25.4 → 27.9. P95 34.7 → 35.4 improved in two pairs. Peak 53.1 → 43.5. Gap p95 312.9 → 291.8. The first-turn slowdown was smaller here and remains worth checking. All 24 positions matched.
- **Chromium CPU-only**, six pairs (`phases-backChr-abcdef.json`). For 900 updates, p95 10.7 → 9.8, peak 54.55 → 46.3, over 50 ms 1 → 0.5 and over 100 ms 0 → 0. The worst single local update still took 106.1 ms, and two local drives exceeded 100 ms once each. No repeats above 100 in the second set. Crossing 23.15 → 18.15. Final 450 updates p95 5.75 → 5.15, peak 40.8 → 12.5, no events over 100 ms.
- All CPU traces used the exact same 900 vehicle poses, four tyre traces, 1,800 steps and zero missing height rows. Every short launch had zero late programs and zero missing rows. No launch timeout, quality setting or simulation change. The matched results support using the original panorama order in the local review build. They do not establish smooth playback on phones.
- **Chromium normal cold Start**, Fossil Rock, first three alternating pairs (`backStart-abc.json`). Control 8,185 → 7,431 (9.2% lower, faster in two pairs), first 46.3 → 27.6, second 47.8 → 46.7. P95 45.9 → 43.7, peak 49.7 → 46.7, median counts above 100 ms stayed zero. Callback gaps are the main concern. Their p95 increased 357.8 → 404.4 ms, higher in all three pairs. Both medians had 23 gaps over 100 ms. A faster callback alone does not mean the image reaches the screen sooner.
- **WebKit CPU-only**, three pairs (`phases-backKit-abc.json`). Control 5,088 → 5,153, first 49 → 50 and crossing 16 → 23. P95 14 → 12, peak 107 → 71, over 50 ms 2 → 2 and over 100 ms 1 → 0. Last 450 updates p95 8 → 6, peak 32 → 15. Every pair did less total CPU work despite a slower first crossing.

## 08 · Mode and input checks

Staged approaches and fixed simulation steps make these checks repeatable. Tow tests inject full damage. They verify state and animation progress independently from the cost of rasterizing every frame.

- **Karak Rush** · Chromium paid 550 AED and eight bonus seconds on the 769 m offer. A rough landing spilled 31%. WebKit in Arabic paid 776 AED on the 1,146 m offer. Picked up a second order, towed the car, then confirmed that the active order was cancelled and one completed delivery and all 776 AED remained. See `rush.log` and `earn.log`.
- **Trail Hunt** · Reached the first Lahbab flag in Arabic. The next target stayed selected through tow and minimap touches reached the controls. On the separate distant checkpoint test, the clock advanced from 1.23 s to 3.73 s halfway through repair. Returned with no missing height rows and accelerated to 36.49 km/h. See `hunt.log` and `flag.log`.
- **Free Roam** · Crossed two Liwa tile edges. Checked day and night convoy collisions, planted wheels, solid ghaf and watchtower contacts and yielding stakes. Vehicle contact reduced 137 → 63 km/h by day and 136 → 4 km/h at night. Light stake contacts kept at least 83.94 km/h. See `free.log` and `traffic.log`.
- **Dune Bash** · The 360-update Fossil Rock drive landed twice across three tile changes with a 60.71 m best jump. The matched slide captures show separate damage and combo panels. The scripted tow keeps 480 banked points and clears a pending 720-point combo. See `sport.log` and the tow checks.
- **Input** · Tested Brake to reverse from rest and after a forward run on both engines. The Chromium touch tests covered 400 changes of pedal, steering and Slide across five layouts, 25 taps and four rotations under held input. The two browser layout runs passed 48 damage and score arrangements per engine. See `reverseKit`, `reverseChr`, `thumbs`, `taps` and `layout*` logs.
- **Recovery fixture** · The original Lahbab wagon path glanced off the rock, rolled over and came to rest 17.12 m beyond the old test target on both builds. Automatic righting clears the safe route, so extending the throttle alone did not test manual recovery (`escape`, `refRock`, `testRock`, `escape2`). Moved the test approach 1.5 m to hit the face squarely, keeping full throttle, the 240-tick window and the one-metre tolerance. The Arabic reset prompt appeared. The wagon backed clear to 7.77 m from the target, drove out to 19.64 m at 44.15 km/h and steered through 0.55 rad before the final tip closed (`escape3.log`). This changes the fixture only. A driver pinned again immediately after automatic righting may lack a usable trail.
- **Arabic offline controls** · Chromium switched joystick and buttons during a live run, kept the choice through a reload, and passed touch, brake cancellation, keyboard, and bounds and hit-target checks at nine sizes, including 280 × 370 and 568 × 320 (`arabic.log`).

- **Offline tow in all four modes** · WebKit opened the standalone file directly with HTTP and HTTPS blocked (`modesKit.log`). This host's managed Chromium rejected file navigation before loading the game (`modesChr.log`). A separate `--embedded` test gave Chromium the same standalone bytes via Playwright at a synthetic offline origin, with no asset server (`embeddedChr.log`). Both ran Karak Rush, Trail Hunt, Free Roam and Dune Bash, each with a different vehicle and alternating English and Arabic. Checked the saved body and active mode, a single non-blocking minimap, no commentary, immediate recovery UI before the terrain and draw calls, animated progress through five seconds, pause/resume, mode-specific score retention and return to throttle. The separate Arabic WebKit delivery run logged three cancellations of one local blob URL at teardown. The checks passed without a page reload.

## 09 · Visual comparison

Matched all 105 recorded poses on the 390 × 844 Chromium Fossil Rock route. Compared the six stations from rest through slide recovery in the unscaled captures, with and without the HUD (`ref-look/`, `look/`, `views.csv`). Both stationary images matched their reference pixels exactly. Mean absolute channel differences in motion ranged from 0.6563 to 1.1638 on a 0–255 scale. The paired frames retain contact shadows, distinct tread marks, flying sand, dunes, distant ridges, the damage icon and separate score row. These views test graphics, not frame cadence. The separate performance drives use smaller buffers on both sides of each pair.

`Shamal-Compare.html` embeds the 12 pairs and works without a server. WebKit loaded it with web requests blocked at 390 × 844, 320 × 568 and 1320 × 870. Tested every camera and HUD selection, keyboard movement of the divider and horizontal overflow (`checkView.log`).

## 10 · Combined driving and release checks

Repeated the moving 30 s Fossil Rock route with the selected runtime `6805816` against `4f0a1a2`. Three alternating pairs in each engine, starting with different sides. The route checks the first handbrake turn, landings, nine tile transitions and sustained motion to the 24,000 mark limit. Captured 42 WebGL draws over 900 updates at 30 Hz, 18 in the second half. The 448 px cap is a test setting for both runs. Product resolution is unchanged.

| Median per drive, ms | Control | First draw | Crossing | p95 | Peak | >50 ms | >100 ms | Last 15 s p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| WebKit | 6,253 → 5,398 | 305 → 219 | 131 → 159 | 201 → 183 | 305 → 219 | 42 → 42 | 31 → 28 | 175 → 163 |
| Chromium | 8,664 → 9,822 | 43.3 → 40 | 40 → 42.3 | 50.6 → 36.9 | 75.4 → 55.9 | 3 → 1 | 0 → 0 | 17 → 36.9 |

- The full-route p95 improved in two WebKit pairs and all three Chromium pairs. Crossing rose in two pairs on each engine. The sampled Chromium route reached control later in two pairs and its last 18 draws got worse in two pairs, with peaks at tick 899 (89.4 and 36.9 ms). The WebKit first draw still reached 360 ms once. These fixed-step draws measure submission on software graphics, not every presented frame. The normal Start tests use a different harness and viewport buffer.
- Every trace matched the same 900 poses (`78f34159`) and 3,600 tyre samples (`8d100b09`). No missing rows. All 450 final updates stayed above 10 km/h. Peak 135.967 km/h, finish 116.966 km/h, best jump 60.708 m, drift 29.043 m. See `review/phases-roadKit-abc.json` and the `roadKit` and `roadChr` runs.
- All six references linked Outcrop shale at tick 349. None of the six local runs did. A separate herd shadow still linked once in WebKit at tick 499 and once in Chromium at tick 224.
- **Other locations** · The final WebGL checks registered no late links or first-use lookups on the individual Fossil Rock, Lahbab and Al Badayer passes. Chromium also visited Fossil Rock, Al Badayer, Lahbab, Liwa and Fossil Rock in sequence across 1,800 updates. No late program or lookup on the 20 sampled draws, and the count remained at 44. WebKit still took 434 ms for the sampled Lahbab draw near (−129, −465) even with the program ready. See `sport`, `sandstone`, `badayer` and `switch`.
- **WebGPU exception** · The final 40-draw software WebGPU sweep matched the 900-pose collision route and had no missing heights. It created three pipelines, two at tick 174 (unnamed and Gazelle coat) and one at 224 (Herd shadows), so the earlier zero-pipeline observation did not hold. This is a single diagnostic, insufficient to attribute a regression or compare timings. The wildlife paths remain a risk. See `driveGPU/drive-summary.json`.
- **Restarts** · Eight further map changes in each engine, two input probes after every change. Both final runs released 854 of 854 tracked assets once with stable input listener counts. Each ended at 141 geometries, 654 buffers, 149 vertex arrays, 41 renderer textures and 44 programs. Chromium ended at 23.70 MiB heap and 44.64 MiB backing storage. WebKit private process memory reached 1,120.75 MiB at the last return, up 48.87 MiB from return four. This is a process reading on Linux and does not measure phone GPU memory. See `cyclesKit/cycles.json` and `cyclesChr/cycles.json`.

### Normal Chromium launch, all six pairs

Reversed the starting order for three additional Fossil Rock pairs (`review/backStart-abcdef.json`). Second-set reference starts took 14.25–16.51 s versus 7.23–9.20 s earlier, so the absolute values depend heavily on the host. Across all six pairs, control improved in five. The independent medians went from 11.722 s to 10.590 s, 9.7% lower. The first callback improved in all six, 56 → 40.45 ms. The second went 68.5 → 67.75 ms.

The median of run p95 values rose 66.9 → 69.8 ms despite four better pairs. Median count over 50 ms went 4 → 5, over 100 ms stayed at zero. One local run and two reference runs had a callback above 100 ms. Gap p95 went 592.5 → 615.4 ms. Gaps worsened in all three original pairs and improved in all three repeats. Both sides had a median of 23 gaps over 100 ms between 24 callbacks. All launch poses matched, with zero missing rows and zero late programs. Treat control latency as improved in this test. There is no consistent improvement in frame delivery.

### Local package and decision

**Keep runtime `6805816` for local review. Hold deployment.** The intermediate `07cca93` sky ordering is excluded. Later commits cover the test harness and results only. Ran `npm run build` before `npm test` on three successful passes, including after the test harness changes (`review/verified.build`, `review/verified.tests`, `review/final.build`, `review/final.tests`). All three produced the same standalone digest. The final rebuilt ZIP differed from the review ZIP only in its two timestamp fields. Both archives passed CRC checks and contained identical HTML. Rechecked all 120 files from `4f0a1a2` and the unchanged pinned base. No remote changes.

- `review/Shamal-Offline.zip` contains exactly one file, `Shamal-Dune-Bash.html`. Verified CRC, byte equality to the tested standalone and the bundle hash. ZIP digest starts `b1c606a6a8af`, HTML `ab921565e3e5`, web game `6774681096bd`. Full SHA-256 values in `review/SHA256SUMS`.
- `review/Shamal-Review.xlsx` records the ten completed checks and risks. `review/Shamal-Compare.html` contains the visual pairs. `review/Shamal-QA.zip` collects this report, selected logs, traces and comparisons. The earlier plan and production reference remain separate.
- **Still open** · Measure normal cold starts, the first 30 seconds and a ten-minute drive on physical iPhone Safari and Android Chrome. Repeat after restarts. Track frame delivery, memory pressure, lost input, temperature and reloads. Pay particular attention to the first crossing, late wildlife pipelines and a second impact just after automatic righting. No phone performance or crash-free claim.
