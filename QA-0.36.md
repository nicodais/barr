# Shamal 0.36 scenery and mobile rendering checks

## Matched Liwa drive

The baseline was the 0.35 web release at ab6205c. Both builds ran in Chromium with software WebGL 2, the touch viewport set to 824 × 401 CSS pixels at DPR 2.5 and a simulated eight-core, 8 GB profile. Auto chose Medium with a 1033 × 503 drawing buffer in both cases. The 127 recorded simulation samples matched byte for byte.

| Measurement | 0.35 | 0.36 |
| --- | ---: | ---: |
| Landmark and discovery geometry | 40.42 MiB | 6.07 MiB |
| Start, camera calls / triangles | 129 / 402,734 | 107 / 295,802 |
| Crest, camera calls / triangles | 131 / 454,627 | 108 / 315,557 |
| Slide, camera calls / triangles | 132 / 461,270 | 109 / 333,060 |

The geometry figure counts distinct attribute and index buffers under worldProps. It excludes textures, render targets, other game geometry, engine overhead and driver allocations. The draw script counts triangles submitted to the main camera, including instances. Each stage reports the preceding rendered view. The change is a 27–31% reduction in submitted triangles in these three views. Moving wildlife can vary between runs. These counters do not measure real phone frame rates.

## Coverage

- The full build and regression suite passed, including the ZIP, standalone file and manifest comparison. New tests construct the twelve custom landmarks on sloping ground and check finite buffers, valid indices, world bounds, shadow data, geometry budgets and transitions. The discovery and scatter tests check shared geometry, independent visibility, partial uploads, source matrix preservation and disposal.
- The mobile route uses the lightweight ghaf tree. Desktop retains the detailed tree. Oil installations and pylons use the existing models with new terrain shading.
- Visual checks used the live scene, including Liwa at sunset and Fossil Rock at dawn. The landmark study places the chase camera near each asset, so discovery and normal driving are checked separately.
- The Windows x64 preview cross-compiled and its archive passed a CRC check. Device testing on physical iOS and Android hardware and Windows execution remain open.

## Mobile checks

- The WebGPU run used the same profile, resolution and driving inputs. Its 127 trajectory samples matched both WebGL runs. Add --gpu to the first driving command below to repeat the check.
- The private web shell passed English and Arabic keyboard and simulated controller navigation. A rendered pickup drive through Old Falaj increased the discovery count from zero to one without the retired radio presenter.
- The touch test passed 400 rapid pedal changes across five portrait and landscape layouts, including a two-thumb slide. WebKit on Linux started the standalone game in Wadi Karak with the pickup and in Gate Sprint with the buggy, the second in Arabic. This WebKit test checks menu launch and simulation with drawing suppressed after setup.
- A 170-second scripted Style Rush ran 5,100 game frames with seven rendered samples, four orientation changes and two finishes. The material count remained at 191. Scene attribute storage ranged from 26.36 to 26.80 MiB. WebGL texture allocations reached 43.16 MiB, excluding driver overhead. The retained JavaScript heap after controlled collections measured 24.06, 29.13, 29.46 and 28.99 MiB at 10, 60, 120 and 170 seconds respectively. This exercises resets and allocations with sparse rendering.
- In a separate Badayer run with rendering enabled continuously, the tab remained active for 143.84 seconds of wall time, including two orientation changes. SwiftShader completed just 123 draws and 10.33 seconds of game time at 360 × 188 or 188 × 360. This is a check for tab termination on the test host. It cannot establish stability at full phone resolution or gameplay speed.
- Final oasis work moved the channel and basin clear of all nine palm trunks. A triangle clearance check covers the stonework. The on-device ghaf canopy uses wider folded sprays with the original triangle budget.

## Reproduce

Run from the repository root after installing npm dependencies and the Python Playwright package. Set CHROME to a Chromium executable. Use a separate saved web build with --root for comparisons.

```sh
npm run build
npm test
python3 scripts/rally-study.py --mobile --phone-profile --mode 1 --quality auto --size 824x401 --dpr 2.5 --script scripts/mobile-draw.js --shots start,dune,slide,end --render-on start,dune,slide --output out/check-gl
python3 scripts/rally-study.py --mobile --mode 3 --size 760x428 --region fossilrock --sun dawn --script scripts/landmark-study.js --shots survey,fossilbed,watchtower-8,tomb,ghaf --render-on fossilbed,watchtower-8,tomb,ghaf --output out/check-pois
python3 scripts/rally-study.py --mobile --mode 3 --car pickup --region liwa --lite --script scripts/quiet-study.js --shots discovery --capture --output out/check-discovery
python3 scripts/start-drive.py --webkit --offline --races karak,sprint
python3 scripts/rally-study.py --mode 1 --mobile --touchcycles --quality auto --size 824x391 --dpr 2.5 --output out/check-thumbs
python3 scripts/endurance.py --rush --quality auto --region liwa --drifts --render --retained --textures --seconds 170 --interval 30 --buffer 384 --rotate 40 --output out/check-rush
python3 scripts/endurance.py --quality auto --continuous --mode 3 --region badayer --drifts --seconds 100 --rotate 40 --buffer 360 --textures --retained --output out/check-continuous
```
