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
