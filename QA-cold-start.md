# Mobile driving from a cold start

Compared the web release at `a5dc7e8` with the local candidate. Tests used a fresh headless browser per run, a touch viewport, Auto quality and the wagon in Dune Bash. Chromium used software rendering. Playwright WebKit on Linux is a proxy for mobile WebKit. These measurements describe this host. Physical devices, thermal throttling, driver caches and network conditions remain untested.

## Rendered launches

A trace of the opening camera, acceleration and first steering input used WebGPU with the eight-core phone profile, a landscape viewport and the same 288-pixel long-edge test cap on both builds. The cap is a test option only. The timing column measures synchronous JavaScript and driver work in the frame callback. It excludes waiting for the next animation frame.

| WebGPU, 36 driving frames | Reference | Candidate |
| --- | ---: | ---: |
| Pipelines prepared before control | 52 | 63 |
| New pipelines while driving | 6 | 0 |
| First driving callback, ms | 133.9 | 54.9 |
| Longest callback, ms | 179.6 | 133.9 |
| Longest render call, ms | 161.3 | 75.0 |
| Callbacks over 100 ms | 4 | 1 |
| Callbacks over 50 ms | 8 | 11 |
| Start tap to control, seconds | 14.45 | 14.77 |

The six late builds belonged to a distant discovery, a structure, the bluff instance pool, limestone, palm fibre and foliage. A separate WebGPU compilation pass created redundant pipelines. The shipped path includes a representative of each common finish in the existing opening draw. Hidden meshes submit zero indices and the draw restores the scene list, visibility, frustum checks and ranges even after an exception. There is no new render target. On this run, the game spent 0.33 seconds more loading on the software GPU. It prepared five extra pipelines beyond what this short launch needed. The final callback peak occurred 13 frames into the drive without a new pipeline. The previous iteration also had no late builds, but its longest callback was 78.3 ms and its loading time was 17.08 seconds. These single runs do not establish typical phone load time or frame rate.

The WebGL 2 launch check used the same viewport and cap with 24 frames. Both engines had 44 programs at the start and zero additional programs over the drive. In Chromium, the two reference and candidate first-frame times were 47.5 and 43.2 ms. The WebKit runs were ordered reference/candidate, candidate/reference, reference/candidate. Median time from start tap to control rose from 5.16 to 5.55 seconds. The median first callback rose from 236 to 252 ms, of which rendering took 185 and 197 ms. The first callbacks ranged from 202 to 275 ms on the reference and 250 to 266 ms on the candidate. The median of the three per-drive median callback times fell from 94 to 82 ms. The median count over 100 ms went from six to five. One candidate launch overlapped the end of another browser check. Software rendering dominates this trace. WebKit still needs work on frame one.

## Driving for 30 seconds

The CPU study starts before any settling drive, with throttle, steering reversals and handbrake input. The route covers 900 updates at a simulated 30 Hz and 1,800 physics steps. The test times simulation and real scene preparation, substitutes an observer for rasterization, and consumes terrain index ranges on each update. The long frame counts here are CPU budget overruns. The rendered launch above measures a different workload.

Medians across three fresh processes per build and engine, WebGL 2, with a 390 × 844 CSS viewport. The last changes concerned WebGPU rock and bird batches only. The candidate rows use the same WebGL and vehicle code.

| Metric | Chromium reference | Chromium candidate | WebKit reference | WebKit candidate |
| --- | ---: | ---: | ---: | ---: |
| First update, ms | 48.9 | 34.2 | 50 | 51 |
| Physics in first update, ms | 16.4 | 2.3 | 4 | 3 |
| Vehicle in first update, ms | 5.1 | 2.2 | 8 | 5 |
| p95, ms | 9.1 | 10.1 | 11 | 11 |
| Worst update per run, ms | 48.9 | 34.3 | 59 | 58 |
| Updates over 33.3 ms | 1 | 2 | 3 | 5 |
| Updates over 50 ms | 0 | 0 | 1 | 3 |
| Total CPU study time, ms | 3,398 | 3,693 | 4,971 | 4,725 |

The median first update in Chromium improved by 30%. WebKit first updates were 51, 97 and 48 ms on the candidate. Long-frame counts were higher in the CPU-only study and the Chromium p95 increased by 1 ms. Some isolated spikes moved between physics, lighting and scene preparation on identical inputs. There is no evidence of a general frame rate gain across engines. The 900 recorded poses, contact counts, surface marks and driving telemetry matched the reference throughout.

The second route test (`--shots sweep`) advances those same 900 updates, renders the first four frames and then every 25th frame using WebGPU, and waits for the driver after each selected frame. It captured 40 actual renders. Late pipeline requests fell from 12 to zero. The initial version still compiled three close rock shaders about 15 seconds into the drive. A subsequent run revealed the falcon variant, whose first appearance varies. Both now participate in the opening draw. The reference and final WebGPU route logs matched byte for byte. This test samples the route and cannot exclude late shaders on other frames, routes or devices.

In the rendered launch, the remaining slow callback coincided with the pending terrain queue growing from two to four tiles. An additional instrumented 30 Hz route checked for unfinished collision height samples at the moment Rapier requested them and found none. Investigate terrain upload and draw work at that transition before increasing speculative CPU work.

## Correctness and visual checks

- The isolated suspension check runs on an 8 m pad during the existing launch wait. Tests verify four loaded wheels, world disposal on both success and failure, a byte-identical snapshot of the live world and matching telemetry through 90 subsequent steps.
- The ambient lighting cache retains interior samples on single-tile crossings. Tests compare the full texture to fresh rebuilds for positive and negative crossings on both axes, reversals, a simultaneous interior detail change, diagonal moves, large jumps, changed sun and changed peaks. A local Node comparison alternated the old and new functions on a fully populated synthetic grid and checked identical output every time. Median crossing work fell from 4.17 to 2.89 ms. A separate 360-instance contact and shadow fixture went from 2.17 to 2.01 ms. Both figures exclude GPU upload.
- The renderer retains the same resolution policy, geometry detail, lighting, sand simulation, particles, effects and camera. No first-seconds quality preset or input delay was introduced.
- Compared six 390 × 844 WebGL captures from rest through a fast slide. Mean absolute RGB differences from the reference ranged from 0.01 to 1.31 levels out of 255 per frame, with the HUD hidden. The corresponding HUD captures ranged from 0.00 to 1.19. The route logs matched byte for byte. Inspected the sand wake, tyre impressions, vehicle, horizon and controls in the captured views. The images vary slightly between runs.
- The build and regression suite passed. With HTTP and HTTPS blocked, the standalone HTML passed WebKit menu, driving and tow checks with Karak Rush, Trail Hunt, Free Roam and Dune Bash, alternating English and Arabic and four vehicle types. These checks suppress 3D rendering to isolate simulation and UI. The archive passed CRC verification and its contents matched the tested HTML byte for byte. The standalone SHA-256 is `4fdc41f5e24d5ec45bac4705fd045b98a509181ff5e828c8c33765133e2cdc79`.

## Reproduction

Run `npm run build` before `npm test`. Use a fresh output directory for each run. Pass `--root` to target a saved web build. The CPU route summary includes first-update cost, peak cost in the rest of the first second, p95, p99, maximum and total milliseconds for each group. Each time interval reports counts over 33.3 ms and 50 ms, p95, maximum and total milliseconds.

```sh
python3 scripts/launch-study.py --race sport --buffer 288 --frames 36 --gpu --materials --max-new 0 --output out/check/launch-gpu
python3 scripts/launch-study.py --race sport --buffer 288 --frames 24 --materials --output out/check/launch-gl
python3 scripts/launch-study.py --race sport --buffer 288 --frames 24 --materials --webkit --output out/check/launch-wk
python3 scripts/rally-study.py --mobile --cold --mode 1 --region fossilrock --quality auto --script scripts/cold-drive-study.js --shots road --output out/check/chromium
python3 scripts/rally-study.py --mobile --cold --mode 1 --region fossilrock --quality auto --script scripts/cold-drive-study.js --shots road --webkit --output out/check/webkit
python3 scripts/rally-study.py --mobile --cold --mode 1 --region fossilrock --quality auto --script scripts/cold-drive-study.js --shots sweep --lite --gpu --phone-profile --output out/check/sweep
python3 scripts/rally-study.py --mobile --cold --mode 1 --region fossilrock --quality auto --capture --hud --size 390x844 --script scripts/load-study.js --shots stand,thrust,advance,flick,side,catch --output out/check/views
python3 scripts/start-drive.py --offline --webkit --tow --races karak,roam,free,sport
```
