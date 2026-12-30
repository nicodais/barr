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
