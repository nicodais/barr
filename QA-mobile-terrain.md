# Mobile terrain and Karak approaches

Compared with 5f528f9 on Linux using local Playwright, software rendering and touch viewports. All captures used the original vehicle, lighting, steering inputs and mobile quality settings. The page loads from the local build with external network requests blocked.

## Terrain submission

The study counts the active index range in the main camera's draw callback. It covers the streamed terrain tiles in view, including their edges. It excludes the close tyre deformation mesh, the distant horizon, props and other scene draws. These counts measure geometry work. Actual frame time depends on the driver, device, pixel shading and buffer uploads.

| Renderer / location | Captures | Original triangles | New triangles | Reduction |
|---|---:|---:|---:|---:|
| WebKit GL, Low, Liwa, 810 × 394 | 8 | 339,456 | 190,978 | 43.7% |
| Chromium WebGPU, Auto medium, Al Badayer, 448 × 218 | 7 | 299,080 | 158,484 | 47.0% |

Both pairs of trajectory files matched byte for byte across 278 and 225 samples respectively. The files include position, speed, slip, wheel contacts, suspension attitude and track counts. Captures include a hard slide, low side angle, reverse view and overhead. There was some variation in individual pixels between runs. The worst mean absolute difference across any colour channel was 0.63 levels on WebKit and 1.43 levels on Chromium out of 255.

The new CPU pass surveys 8 × 8 blocks when a tile is reseated. It changes the submitted index range as the view turns and avoids overwriting the unchanged prefix. It keeps skirts, the 35 cm contact seam and the original triangle order. Dynamic shadow views retain the full off-camera surface. The tradeoff is additional CPU checks and index uploads. Desktop rendering is unchanged by the culler.

The automated test checks 480 frusta against independent per-cell bounds with both depth conventions, four terrain resolutions, negative coordinates, reused buffers, skipped uploads, an index type change and a moving contact patch. It replays only the requested upload ranges into a separate array before comparing the visible indices.

## Reproduction

Run `npm run build` then `npm test`. Set `CHROME` to a local Chromium binary. Install Playwright WebKit for the GL checks. Capture an older build by adding `--root` with the path to its frozen static files. Use separate output directories. The final report stage reads the last pose and does not need a screenshot.

```sh
python3 scripts/rally-study.py --mode 1 --region liwa --mobile --size 824x401 --dpr 1 --webkit --quality low --script scripts/tile-view-study.js --shots start,pace,climb,slide,side,back,above,exit,report --render-on start,pace,climb,slide,side,back,above,exit --output out/tile-liwa
python3 scripts/rally-study.py --mode 1 --region badayer --mobile --size 824x401 --dpr 1.5 --gpu --phone-profile --quality auto --lite --script scripts/tile-view-study.js --shots start,climb,slide,side,back,above,exit,report --render-on start,climb,slide,side,back,above,exit --output out/tile-badayer
python3 scripts/rally-study.py --mode 4 --region delivery --mobile --size 824x401 --dpr 1 --webkit --quality low --script scripts/dispatch-study.js --shots depot,north,east,west,dispose --render-on depot,north,east,west --output out/refill-stops
```

## Karak Rush

Four matched shots isolated the WebKit speckling. With only the fabric sampler changed on the stalls, the number of pixels below 12/255 luma over the four JPEGs fell from 35,347 to one. The issue affected the plain surfaces sharing a material with patterned cloth. The neutral swatch had constant texture coordinates. Trilinear mipmaps avoid a degenerate anisotropic lookup. The threshold is a check for this specific defect at the original viewpoints, lighting and geometry.

Each counter now faces its own refill circle. The survey checks the view from each approach, then releases all four signs. The shared canvas texture must be disposed exactly once. The physics tests probe the actual Rapier colliders at both counter edges and check that flags, crates and the refill lane remain clear of the rigid shape. The placement tests compare anchors against the shadow records and ground height.

## Sustained rendering

A separate WebKit Low run at Al Badayer used alternating throttle, slide and countersteer inputs with the game clock running. The Linux software renderer used a capped 260 × 136 buffer and its portrait equivalent. The drive completed 67.75 simulated seconds across 812 frame callbacks in 389.1 wall seconds. It travelled at least 2,086 m between sampled positions, reached 136 km/h, exercised nine drift inputs, rotated seven times and reached 23,991 retained sand marks within the 24,000 limit. The wagon was stationary for the last two samples while the game continued rendering.

Sampled scene attribute storage was 22.17–23.22 MiB. Estimated explicit texture storage peaked at 15.60 MiB and the scene retained 178 materials. These are partial counters. Driver allocations, total process memory, real phone frame times and thermal stability need hardware checks. This run used the new tile submission on the stops build, before the subsequent Karak changes.

```sh
python3 scripts/endurance.py --webkit --mode 1 --region badayer --quality low --continuous --drifts --buffer 260 --textures --retained --seconds 1020 --play-seconds 66 --rotate 50 --output out/terrain-drift
```

## Opening orders and restart

The VIP approach exposed a 46° climb 57 m from the start. Full throttle could crest it, but the standard touch accelerator rolled the wagon back toward the starting point. The western ridge is shifted and lower only in the delivery district. In the revised game, the first order test holds the normal on-screen accelerator with no steering or fast button. The study also checks a hard landing, a rollover, repair, refill, order change, timeout, local best, intercepted share data, retry and wreck. It does not send anything externally.

| First order | Browser and viewport | Steepest metre | First fare | Subsequent shift |
|---|---|---:|---:|---|
| Dune camp | Chromium GL 320 × 568 | 31.85° | 125 AED | 1,265 m, 962 AED |
| Falconers | WebKit GL standalone, Arabic 360 × 720 | 22.27° | 238 AED | 1,173 m, 1,061 AED |
| VIP majlis | Chromium GL 824 × 401 | 25.94° | 326 AED | 1,290 m, 960 AED |

Each subsequent shift used 1,980 simulated frames of steering, throttle and brake inputs without relocations and completed four deliveries. The HUD mutation observer recorded zero changes in the 60 idle frames in all three runs. The preceding WebKit control recorded one redundant hidden attribute change per idle frame.

A fast retry of an offline result initially logged a WebKit resource loading error. The image now keeps its temporary URL until the browser finishes loading it, even if the user has already restarted. An out-of-date image cannot replace the current result. The same Arabic run passed on the revised build. The unit check also forces previous and current images to finish in reverse order, checks failed decode and validates that discarded URLs are released.

```sh
steps=start,idle,climb,arrival,paid,pickup,landing,roll,refill,repair,report,again,shift,wreck,again
python3 scripts/rally-study.py --mode 4 --region delivery --order 0 --mobile --size 320x568 --dpr 1 --quality low --script scripts/rush-study.js --shots "$steps" --hud --render-on arrival,paid,shift --output out/camp
python3 scripts/rally-study.py --mode 4 --region delivery --order 1 --mobile --size 360x720 --dpr 1 --quality low --script scripts/rush-study.js --shots "$steps" --hud --render-on arrival,paid,shift --webkit --offline --arabic --output out/falconers
python3 scripts/rally-study.py --mode 4 --region delivery --order 2 --mobile --size 824x401 --dpr 1 --quality low --script scripts/rush-study.js --shots "$steps" --hud --render-on arrival,paid,shift --lite --output out/majlis
```

Chromium WebGPU also verified the VIP order, 326 AED payout, next order, spill, rollover, repair, score card and restart on the revised terrain. WebKit registered 25 taps across five delivery layouts and cleared held controls on all four rotations. The Chromium Liwa check verified the two-thumb slide, recovery and 400 pedal switches across five layouts. The latter uses a scripted clock and its timing display is unsuitable for a hardware benchmark.

```sh
python3 scripts/rally-study.py --mode 4 --region delivery --order 2 --mobile --size 824x401 --dpr 1 --quality auto --phone-profile --gpu --lite --script scripts/rush-study.js --shots start,idle,climb,arrival,paid,pickup,landing,roll,refill,repair,report,again --render-on arrival,paid,pickup --output out/majlis-gpu
python3 scripts/rally-study.py --mode 4 --region delivery --order 2 --mobile --size 824x401 --dpr 1 --quality low --webkit --taps --output out/karak-taps
python3 scripts/rally-study.py --mode 1 --region liwa --mobile --size 824x401 --dpr 1 --quality low --touchcycles --output out/liwa-touches
```

## Fossil Rock foliage and Karak drop-offs · 30 December

In the unmodified Free Roam camera, the old thorn texture broke into isolated specks on the hillside. Compare 4073072 to 393cad9 with the same wagon, lighting and eight poses. The study counts indexed triangles times instance count in the main camera's draw callbacks, including the second layer of streamed bushes. The two camera paths produced identical recorded physics samples for park, brush, thorn, stalk, approach, plain, run and slide. Each shrub has real forks and leaves now. Near vegetation stays full size, and unresolved plants taper into the sand around their existing pivots.

| Software renderer in an 824 × 401 touch viewport | Internal buffer | Shrub instances before → after | Shrub triangles before → after |
| --- | --- | --- | --- |
| Linux WebKit WebGL 2 Low | 810 × 394 | 264 → 235 | 298,912 → 81,546 |
| Chromium WebGPU Medium Auto with test cap | 448 × 218 | 1,203 → 236 | 1,376,638 → 81,951 |

Counts are sums across eight views, specific to shrubs. The smaller WebGPU buffer brings the projected size cutoff much closer. Neither percentage predicts the change in overall frame time. Both runs loaded the replacement 14-mesh landscape through Meshopt. The GLB fell from 310,852 to 205,692 bytes. Removing the two alpha maps also saves 104,498 bytes of web requests before transport compression. The original scans remain in the project.

```sh
python3 scripts/rally-study.py --mode 3 --region fossilrock --mobile --size 824x401 --dpr 1 --textures --webkit --quality low --capture --script scripts/shrub-study.js --shots park,brush,thorn,stalk,approach,plain,run,slide --output out/shrubs-webkit
python3 scripts/rally-study.py --mode 3 --region fossilrock --mobile --size 824x401 --dpr 1.5 --textures --phone-profile --quality auto --gpu --lite --capture --script scripts/shrub-study.js --shots park,brush,thorn,stalk,approach,plain,run,slide --output out/shrubs-gpu
```

Texture estimates varied during overlapping software runs. The first WebGPU comparison peaked at 27.52 MiB before and 34.52 MiB after, without a per-format record. To isolate the change, the QA probe now reports live texture counts by format, dimensions, layers and mip count. Repeating the WebGPU command sequentially with only `--shots park,run,slide` on 4073072 and 49ff49d loaded ASTC sand and Meshopt on both. Each pose went from 22.69 to 20.03 MiB of explicit allocations, with peaks of 27.52 and 24.86 MiB. The only difference at park and slide was two fewer 512 × 512 sRGB textures with ten mip levels. The earlier high peak remains unexplained. These figures measure specific sampled allocations and cannot be extrapolated to total tab memory.

### Karak service footprints

A WebKit drive to each customer picked up 17 intrusions in the small ground-cover layer. There were three rocks at the Dune camp, six plants with the Camel trainers and eight tufts at the fort. The old checks only covered the main scatter layer. Both generators now reserve the same space before creating the pose or collision record.

The inspection camera also found a building intersection at the fort. All four customers were inside a wall. The delivery-only fort now sits six metres farther west. The destination centre, fare and time calculation are unchanged. A regression checks the distance from the customer area to every part of the fort. The station tests also exercise the 18 figures on sloping ground, their shadow locations, counter corners and a 350 KiB combined geometry budget for the six counters and crews.

WebKit ran the Arabic standalone build in an 824 × 401 touch viewport. All ten stops passed both ground-cover checks, the fort queue was visible and the four café signs released their shared map exactly once. These are close-ups using scripted placements. The vehicle is positioned before each approach.

```sh
python3 scripts/rally-study.py --mode 4 --region delivery --mobile --size 824x401 --dpr 1 --webkit --quality low --arabic --offline --script scripts/dispatch-study.js --shots watchtower,coffeehearth,falconry,majlis,cameltrack,fossilbed,depot,north,east,west,dispose --render-on watchtower,coffeehearth,falconry,majlis,cameltrack,fossilbed,depot,north,east,west --output out/counter-checks
```

### Sustained driving and recovery

All runs used desktop software rendering, a touch viewport and the real simulation. Graphics counts and typed-array sizes exclude substantial browser and driver allocations. Wall-clock speed here cannot predict phone FPS, thermal throttling or the iOS tab memory limit.

* Chromium WebGL 2 at a 260-pixel cap missed the 66-second game-time target. It drew 665 callbacks over 1,022.8 wall seconds and advanced 55.5 game seconds through eleven orientation changes. It was moving at 56 km/h when the harness timed out. There was no observed crash or navigation. In the last four samples after forced garbage collection the used JS heap stayed between 28.18 and 29.47 MiB. This run used 393cad9 before the delivery-only art update.
* Linux WebKit WebGL 2 completed 67.33 game seconds on 49ff49d at a 208-pixel cap over 713.47 wall seconds. Across 807 callbacks the car travelled at least 1,512 m, reached 101 km/h and finished at 74 km/h with nine slide inputs and ten orientation changes. The highest sampled tyre record count was 23,985. Estimated explicit textures peaked at 18.76 MiB. Scene attribute arrays ranged from 22.48 to 23.35 MiB and the material count stayed at 179.
* Chromium WebGL 2 on 49ff49d also ran 90 simulated seconds with five sampled draws, eleven slide inputs and two rotations. The separate test verified suspension, restoration after one induced context loss, the recovery prompt on repeat loss and an explicit low-memory restart. It used a scripted clock.

```sh
python3 scripts/endurance.py --mode 3 --region fossilrock --quality low --continuous --drifts --buffer 260 --textures --retained --seconds 1020 --play-seconds 66 --rotate 60 --output out/foliage-chrome
python3 scripts/endurance.py --webkit --mode 3 --region fossilrock --quality low --continuous --drifts --buffer 208 --textures --retained --seconds 1250 --play-seconds 66 --rotate 60 --output out/foliage-webkit
python3 scripts/endurance.py --mode 3 --region fossilrock --loss --quality low --render --interval 20 --drifts --buffer 260 --textures --retained --seconds 90 --rotate 30 --output out/foliage-recovery
```

The same build passed WebKit's 25 taps and four held-pointer rotations in Karak Rush. Chromium verified two-thumb sliding, coasting and braking in Liwa followed by 400 pedal changes across five layouts. Use the touch commands above. The scripted 30 Hz simulation does not measure a hardware frame rate.

## Sand lighting and streaming in Liwa · 30 December

Compared local builds with 740a6ee on Linux. WebKit used WebGL 2 on Low with an 824 × 401 touch viewport and an 810 × 394 drawing buffer. Each of eight sand poses and ten skyline poses followed the same recorded trajectory as its control. The tests use software rendering. No phone, Safari, thermal or frame rate measurements are implied.

### Shadow coverage

The terrain samples the body silhouette inside its projected square, independently of the wheel contacts and the wider dust shadow. The local props still fade at the edge of the 96 m shadow atlas. The WebGPU material also skips reading the high resolution tyre imprint beyond its blend range. No new texture is required.

The WebKit check refreshes the actual vehicle projection and atlas before drawing the ground alone. It compares RGB readback with the body and scatter lookups forced on at the same tick, then counts the active terrain pixels at those two branches. In all six poses **zero RGB pixels changed**. The two lookup counts exclude the plume and the tyre field. These are visible pixel counts, so actual memory traffic, overdraw and hardware branch behaviour can differ.

| Views | Terrain pixels | Body lookups | Scatter lookups | Reduction across these two reads |
|---|---:|---:|---:|---:|
| Dawn, noon, acceleration and drift | 774,138 | 210,600 | 720,653 | 39.85% |
| All four plus a close braking view and a wide view | 1,308,088 | 402,695 | 1,108,867 | 42.22% |

### Dunes in motion

The low sun now falls behind neighbouring ridges, using the height of the crests on each side of a slope. This is a radial approximation on the distant belt. It leaves the original geometry, draw count and tyre surface intact. In all ten views the belt still used one draw, the same 2,928–8,352 submitted triangles per pose and 321,408 bytes of indices and vertex attributes. Estimated peak explicit texture storage in this test was 18.84 MiB in both runs.

The fine ripple filter now measures screen coverage after the wind warp. The broader normal follows the height scale of the displacement around tyre cuts. Three observations from matching JPEG frames are listed below. Coordinates are half-open rectangles measured from the upper left. Luma uses the encoded RGB values with weights 0.2126, 0.7152 and 0.0722.

* In `dawn-72` at x 35–782 and y 130–258 the 5th to 95th percentile luma range widened from 127.5–173.9 to 112.7–173.9. More separation is visible on the shaded slopes.
* In `dusk` at x 32–282 and y 269–393 the mean absolute difference between neighbouring rows fell from 10.34 to 8.15. Mean luma held at 87.6 and 87.5. Ripples remain visible in close shots.
* The raised Liwa crescent was still coloured as a salt flat. Colour now follows the depth of the authored sand, using the region's iron palette. In `day-0` at x 66–278 and y 289–359 the slope's mean RGB changed from 211/192/171 to 211/168/134. Test coverage includes the bare toe, the upper face and the transition between them.

A 478-frame WebKit descent also reproduced a sudden fog flash. The far visibility limit briefly fell from 920 to 421.12 m when a pending backup tile already had a detailed mesh. Counting only uncovered gaps reduced the largest drop to 11.21 m across the drive, with byte-identical trajectories. The two runs used the same ripple and distant lighting changes to isolate the effect of the streaming correction. Small distance changes still depend on tile readiness and scheduling. The unit test leaves a separate, genuinely missing outer arc and checks that it stays concealed.

```sh
python3 scripts/rally-study.py --webkit --mobile --mode 1 --region liwa --quality low --size 824x401 --script scripts/shade-reads-study.js --shots dawn,noon,run,drift,lip,wide --output out/coverage
python3 scripts/rally-study.py --webkit --mobile --mode 1 --region liwa --quality low --size 824x401 --script scripts/dune-drive-study.js --shots start,drop,runout,bowl --output out/haze
python3 scripts/rally-study.py --webkit --mobile --mode 1 --region liwa --quality low --size 824x401 --textures --capture --script scripts/erg-study.js --shots noon,dusk,day-0,dawn-72,dusk-115,night-240,launch,lip,flight,land --output out/skyline
```

### Cross-browser and sustained checks

* On the High setting in Sunbowl Derby the game uses a real shadow map. Across six desktop WebKit views at 448 × 254, the projected body texture was skipped for all 511,537 visible terrain pixels. Forcing both reads back on produced the same RGB output.
* Chromium WebGPU completed the eight Lahbab poses at Medium Auto with a 448 × 218 cap and the same recorded trajectory as the control. The low sun still reveals a straight shoulder across part of the Lahbab starting view on both builds.
* The Arabic standalone edition completed all six portrait views at 401 × 824 in WebKit. Replaying each paused tick with the conservative horizon pass and a complete grain upload reproduced all six captures. The texture estimate peaked at 25.09 MiB in this run. The portrait HUD kept the map, score, vehicle and pedals separate.
* WebKit completed 25 native taps and four held-pointer rotations on Karak Rush order 2. Chromium covered Liwa steering, two-thumb sliding, coasting, braking and 400 pedal switches in five sizes.

The first WebKit continuous Liwa run on 64ce648 reached 67.17 game seconds in 446.81 wall seconds, with 805 callbacks and six orientation changes. It continued to draw at rest after getting pinned near (66, −95) at about 17 game seconds. A running clock alone cannot establish sustained driving. The test now records time above 3.6 km/h. Its optional `--tap-reset` uses the visible recovery button once the car has been still for at least three game seconds and an exit is available. Players retain manual control of recovery.

The repeat on the same build passed 67.75 game seconds in 626.56 wall seconds, including 61.92 game seconds moving. It reached the same stop. The driver tapped Reset at 21.75 s and reached 36 km/h by 23.67 s. Across 812 callbacks, nine slide inputs and nine rotations the car reached a sampled 182 km/h and ended at 86 km/h. Sampled geometry attributes stayed between 22.42 and 22.92 MiB, the material count stayed at 185 and the tyre history reached 23,978 sampled marks within its 24,000 limit. Peak explicit texture estimates varied between 14.67 and 20.09 MiB across the two runs. These figures exclude browser and driver storage. Both continuous tests capped the software drawing buffer at 208 pixels and used the real frame loop. Neither tab crashed or reloaded. Real phone memory, frame pacing and battery use still need measurement.

```sh
python3 scripts/endurance.py --webkit --mode 1 --region liwa --quality low --continuous --drifts --tap-reset --buffer 208 --textures --retained --seconds 1230 --play-seconds 66 --rotate 60 --output out/moving
```

## Lahbab launch and power lines · 30 December

### Surface and recorded runs

The first view at 063e128 had several parallel shelves across the full view. Six asymmetric banks now flank the first gates and curl around the first left turn. The old central path and the lower shelves along the route remain. The banks feed the same terrain samples used for lighting, tyres, ground placement and physics. The dedicated event surfaces and the flagged summit keep their previous shapes.

* WebKit GL Low rendered eight poses at 810 × 394 before and after 10d160c. The launch, acceleration, turn and countersteer traces matched byte for byte over 199 samples, finishing at 111.92 km/h. At the six reference points the sand rose by 15.5, 17.5, 19.8, 31.4, 16.0 and 24.5 metres.
* On the two-metre grid the affected vertices reached a maximum central-difference slope of 36.15°. The wider WebKit survey including existing steep slopes stayed at 37.50° in both builds. All 9,243 medal samples at 60 Hz, four offsets per sample and all ten gate approaches including seven metres of sliding room remained clear. An extra check sampled the transformed coarse shells of 376 surrounding rocks against the sand. All had at least one vertex below the surface.
* In Chromium WebGPU at Medium Auto, the separate slide towards the western bank crossed newly raised sand. The first 210 of 327 samples matched 063e128. On the new shoulder the paths diverged by at most 0.46 m horizontally and 0.048 m vertically. Speed differed by at most 1.03 km/h. Every sample retained the same wheel contact count. This off-line drift is separate from the protected medal routes.
* The surface comparison covers the generated Lahbab field. It does not measure frame rate or establish that every possible landing will be smooth.

### Power lines

WebKit GL Low at 810 × 394 in Lahbab, comparing 10d160c and 0c7d442. Counts cover the five towers, their lines and visible hardware in the main camera only. Both runs registered discovery and produced identical 114-sample trajectories.

| View | Original triangles | Current triangles | Current draws |
|---|---:|---:|---:|
| Approach, wide and along, each | 6,272 | 270 | 1 |
| Across | 6,272 | 334 | 1 |
| Near bank | 6,272 | 6,104 | 1 |
| Foot | 7,359 | 7,191 | 2 |
| Plate | 8,446 | 8,278 | 3 |

The far view dropped 95.7% of this site's submitted triangles. Sharing the steel uprights at the joints kept the combined attribute and index buffers for all distances at 507,234 bytes, down from 507,462. There is one shared material and no per-frame mesh rebuild. The intermediate view retains the outer pair of wires at their surveyed height and sag. In the far view only the tower silhouettes remain. Thin nearby wires can still break up against the sky at very low resolution.

Chromium WebGPU at 448 × 218 on Low rendered all seven views and eight additional tyre and slide poses. At this resolution the cross view also used the far silhouette. Geometry size and the approach, bank, foot and plate counts matched WebKit.

The first Al Badayer portrait comparison showed only sand in four of the seven views even though the draw callbacks ran. The eastern slope blocked the study camera. The revised study uses the western approach for those views and tests the camera line to the central tower. The Arabic standalone game in WebKit GL Low then showed the towers in all seven views at 394 × 810, with the same discovery status. There was no change to the player camera. The game still submits some steelwork behind dunes when it cannot safely reject the entire site.

```sh
python3 scripts/rally-study.py --mode 1 --region lahbab --mobile --size 824x401 --dpr 1 --webkit --quality low --textures --capture --script scripts/shoulder-study.js --shots sunrise,crest,high,pan,gates,run,drift,pass --output out/shoulders
python3 scripts/rally-study.py --mode 1 --region lahbab --mobile --size 824x401 --dpr 1.5 --gpu --lite --phone-profile --quality auto --textures --capture --script scripts/sand-study.js --shots sunrise,rolling,roost,slide,kick,cut,track,parked --output out/shoulder-slide
python3 scripts/rally-study.py --mode 3 --region lahbab --mobile --size 824x401 --dpr 1 --webkit --quality low --textures --capture --script scripts/pylon-study.js --shots approach,wide,along,cross,bank,foot,plate --output out/pylons
python3 scripts/rally-study.py --mode 3 --region badayer --mobile --size 401x824 --dpr 1 --webkit --arabic --offline --quality low --textures --capture --script scripts/pylon-study.js --shots approach,wide,along,cross,bank,foot,plate --output out/pylons-west
```

### Mobile input and continuous play

The buttons in 40bef30 read the current pedal state directly. Rebuilding the state on each change keeps both contacts when two fingers share the brake. A Chromium comparison temporarily counted calls to `Map.prototype.values` inside the live pad poll, restoring it immediately after sampling. At each of seven input poses the test polled 1,800 times with no physics steps in between. Calls fell from 82,800 to zero over 12,600 polls. All seven control checksums and the subsequent steering, throttle, handbrake, vehicle speed, slip, soil and roll measurements matched. That count measures iterator requests, with no assumption about allocations eliminated by either browser's optimiser.

Chromium also passed the shared-brake and cancellation sequence and 400 changes between Drive and Slide over five touch layouts. WebKit on the Arabic standalone edition passed 25 taps and releases, including Fast, and four resizes while holding Drive in Karak Rush on opening order 2.

The continuous drive used 0c7d442 in WebKit GL Low with a 208-pixel software buffer. This script supplies its own throttle, steering and handbrake, so the later pedal change was checked separately with browser input. It rendered 66.33 game seconds over 1,013.97 wall seconds, including 55.17 game seconds moving above 3.6 km/h. It registered 795 frame callbacks, eight slide commands and 14 buffer rotations. The driver tapped the highlighted Reset at 29.50 and 61.58 game seconds after getting pinned at (−181, −668) and (−532, −127). It finished at 81 km/h without a tab crash or reload.

Across 89 samples the drive retained 176 materials. Scene attribute storage ranged from 22.71 to 23.35 MiB and estimated explicit texture storage peaked at 14.76 MiB. These figures omit browser, driver and other process memory. Software graphics shared the machine with other checks. Physical iPhone and Android performance, thermal behaviour and long-session memory still need device measurements.

```sh
python3 scripts/rally-study.py --mode 1 --region liwa --mobile --size 824x401 --dpr 1 --quality low --touchcycles --output out/pedal-changes
python3 scripts/rally-study.py --mode 4 --region delivery --order 2 --mobile --size 824x401 --dpr 1 --webkit --quality low --arabic --offline --taps --output out/karak-taps
python3 scripts/endurance.py --webkit --mode 1 --region lahbab --quality low --continuous --drifts --tap-reset --buffer 208 --textures --retained --seconds 1240 --play-seconds 66 --rotate 60 --output out/lahbab-moving
```

### Gate Sprint

A separate 120-second scripted Chromium GL Low run in Lahbab completed two sprints and reached gate four on the third attempt. It passed 24 gates in total with all three opponent audio channels active, no recoveries and no stalled attempts. The test used 3,600 simulation callbacks and rendered five sampled frames at a 288-pixel cap.

After forced collection, used JavaScript heap was 23.54, 25.12 and 26.72 MiB at 10, 60 and 120 seconds. Backing storage measured 50.23, 51.63 and 51.56 MiB. Explicit texture storage reached 26.18 MiB by 60 seconds and stayed there. The listener count stayed at 332. The three heap readings do not establish a plateau. Longer repeated sprints with and without sound would help distinguish cache growth from retained race state.

```sh
python3 scripts/endurance.py --mode 1 --race --region lahbab --quality low --render --interval 30 --buffer 288 --textures --sound --retained --seconds 120 --output out/lahbab-gates
```

## Tyre history under repeated sprints

Compared 44fdc17 with c6da408. Both builds passed `npm run build` followed by `npm test`. The game now keeps each sand sample in one spatial block and links the samples in age order. It still prunes from 24,001 to 23,500 marks and expires old tracks on the same schedule. The tests cover replacing, deleting, revisiting and clearing marks, including across the origin and the 32-bit address boundary.

### Gate Sprint memory

Both scripted Chromium WebGL Low runs completed four Lahbab sprints with three opponent sound channels, 40 gates, zero stalled attempts and zero recoveries. The test advanced 6,000 simulation callbacks and sampled eight rendered frames. To separate the effect of track history from restart costs, it forced collection every ten simulated seconds and logged both the mark count and the used JavaScript heap. The table pairs the sample near capacity with the next one just after each restart.

| Seconds | Marks before / after change | Heap before (MiB) | Heap after (MiB) | Heap after restart, before / after change (MiB) |
|---|---:|---:|---:|---:|
| 40 / 50 | 23,794 / 23,794 | 28.68 | 27.16 | 23.90 / 23.78 |
| 90 / 100 | 23,925 / 23,918 | 29.03 | 27.56 | 24.11 / 24.10 |
| 140 / 150 | 23,796 / 23,993 | 29.25 | 27.82 | 24.27 / 24.26 |
| 190 / 200 | 23,934 / 23,912 | 29.42 | 27.95 | 24.48 / 24.45 |

The saving with a nearly full trail ranged from 1.43 to 1.52 MiB. The 69–71 marks immediately after each restart account for very little of the remaining 0.67 MiB rise between the first and fourth restarts. Backing storage at these four points went from 55.35 to 55.42 MiB. The listener count stayed at 332. Both runs peaked at an estimated 38.85 MiB of explicit texture storage. These measurements exclude other browser and driver allocations. They establish neither a leak nor a plateau.

The driver's rounded position first differed by a metre at 80 seconds. The largest difference between sampled positions was about 4.1 m, with one gate of separation at 120 seconds. The final aggregate race clocks read 170 and 169 seconds. The scripted sprints assess completion and memory at similar occupancy. Use the controlled paths below for exact comparisons.

A separate short retry probe ran 23 muted starts followed by 23 audible starts in the same Chromium session. Each retry cleared the history and after 34 steps each had 293 marks, four bodies, 404 colliders, 185 materials and 299 geometries. Collected heap went from 19.80 to 21.49 MiB through the muted warmup and from 21.57 to 21.74 MiB in the audible block. This probe skipped rendering inside the retry loop and cannot isolate the cost of sound.

### Track index and sand output

The isolated Playwright exercise fills 24,000 samples with some second-axle passes, reads 240,000 keys including neighbours, then stamps the same trail another 72,000 times. It alternates the order of the builds and compares the lookup checksum, size and block count. Medians over ten samples after three warmups were as follows.

| Browser | Previous total | New total | Previous / new retained memory |
|---|---:|---:|---:|
| Chromium | 379.8 ms | 172.05 ms | 4.640 / 3.141 MiB |
| WebKit | 270 ms | 134.5 ms | unavailable |

This measures only the index. Retained memory here includes the difference in both used heap and backing storage across forced collections with the filled index still reachable. It has a different scope from the sprint table.

For the two 1,800-frame sand replays, both builds produced identical hashes over all contact textures and over the final full-precision marks in eviction order. Flat ground took 1,232,625 writes and the downhill settling test took 1,225,704.

### Timings with sand movement

Timing on the shared host was variable. Repeating the isolated index test with the final harness gave 398.3 to 243.85 ms in Chromium, 177 to 76 ms in WebKit and 4.640 to 3.140 MiB in Chromium. Single Node runs with another browser active and the new version first were slower for the full loop. CPU time increased from 15,787 to 19,580 ms on flat ground and from 18,955 to 26,132 ms on a slope. Identical output alone does not establish a performance improvement.

For a closer comparison, the final harness shares the four-wheel path between Node and the browsers. It warms both builds and alternates their order. Each browser sample runs 600 frames of downhill sand settling, tyre stamps, deposits, recentering and pixel writes. The check compares the number of writes, final mark count, depth sum and pixel checksum outside the timing interval. Both use the same transport model. The table reports medians over ten samples after three warmups.

| Browser | Settle, old / new (ms) | Write pixels, old / new (ms) | Total, old / new (ms) | Total reduction |
|---|---:|---:|---:|---:|
| Chromium | 261.25 / 239.05 | 135.50 / 141.00 | 559.30 / 452.05 | 19.2% |
| WebKit | 254.50 / 198.50 | 93.00 / 68.50 | 522.50 / 342.00 | 34.5% |

Totals include stamping. The individual columns are independent medians. Pixel writing in Chromium was slightly slower. The test excludes the renderer, graphics uploads and vehicle simulation.

The final Node harness also ran six alternating pairs of 900 frames per surface after warming both builds. Median CPU time including hashing went from 1,700.5 to 1,406.5 ms on flat terrain and from 1,496.5 to 1,182.5 ms on the slope. Both hashes matched for every pair. Together these tests support a lower total cost for this path, with no claim about whole-game frame rate.

### Rendered checks

The earlier and new Lahbab drives matched all 327 trajectory records on Chromium WebGPU Auto medium at 448 × 218 and all 199 on WebKit GL Low at 810 × 394. The latter used the Arabic standalone file with external requests blocked. Each script recorded eight views. The ruts and their raised edges remained visible through the turn. Some particles differed between images. Only the dedicated sand test checks exact texture output.

WebKit also completed 66.25 game seconds in a continuous Lahbab run, including 60.25 seconds over 3.6 km/h, 794 frame callbacks, 19 buffer orientation changes and eight slide inputs. The driver tapped the highlighted Reset after getting pinned on a rock at (−181, −668) at 29.33 game seconds. It finished at 98 km/h without a reload. All 117 samples showed 176 materials. Attribute storage ranged from 22.68 to 23.35 MiB and the explicit texture estimate peaked at 14.76 MiB. Rendering at a 208-pixel cap in Linux software took 1,392 wall seconds. Physical Android and iPhone frame rates, total memory and thermal limits remain unmeasured.

### Reproduction

Build and test first. Use a local Chromium executable and Playwright WebKit as above. Run timings separately from other tests. Repeat the sprint with `--root` pointing to a saved 44fdc17 web build and a different output directory.

```sh
mkdir -p out/prior/src
git show 44fdc17:src/stream.js >out/prior/src/stream.js
git show 44fdc17:src/transport.js >out/prior/src/transport.js
git show 44fdc17:src/slump.js >out/prior/src/slump.js
python3 scripts/track-lab.py --compare out/prior/src/stream.js
python3 scripts/track-lab.py --compare out/prior/src/stream.js --webkit
python3 scripts/track-lab.py --compare out/prior/src/stream.js --settling
python3 scripts/track-lab.py --compare out/prior/src/stream.js --settling --webkit
node scripts/settling-lab.mjs 1800 out/prior
node scripts/settling-lab.mjs 1800 out/prior --slope
node scripts/settling-lab.mjs 900 out/prior --pairs
node scripts/settling-lab.mjs 900 out/prior --pairs --slope
python3 scripts/endurance.py --mode 1 --race --region lahbab --quality low --render --interval 30 --buffer 288 --textures --heap-series --seconds 200 --sound --output out/sprints-history
python3 scripts/rally-study.py --mode 1 --region lahbab --mobile --size 824x401 --dpr 1.5 --capture --textures --quality auto --phone-profile --gpu --lite --script scripts/sand-study.js --shots sunrise,rolling,roost,slide,kick,cut,track,parked --output out/history-gpu
python3 scripts/rally-study.py --mode 1 --region lahbab --mobile --size 824x401 --dpr 1 --capture --textures --webkit --quality low --offline --arabic --script scripts/shoulder-study.js --shots sunrise,crest,high,pan,gates,run,drift,pass --output out/history-gl
python3 scripts/endurance.py --webkit --mode 1 --region lahbab --quality low --continuous --drifts --tap-reset --buffer 208 --textures --retained --seconds 1830 --play-seconds 66 --rotate 60 --output out/history-moving
```
