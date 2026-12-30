# Backlit dunes and mobile sand textures

These are local Playwright measurements on Linux with software graphics, touch viewports and no public network. The browser study starts each race through vehicle selection. A scripted drive advances the game's own physics and renders the requested frames. A separate endurance check uses continuous rendering.

## Low sun at Lahbab

Compared 3242c0e and 25ad316 on Chromium WebGPU with Auto selecting Medium. Both launches reached the same 94.784 km/h pose. The 93 recorded samples matched byte for byte. The segmented highlight survived disabling the environment and disappeared when the direct sun was disabled. At 1033 × 503 the line was still visible. At 448 × 218 it broke into especially bright dots. This pass changes the direct reflection of sand on both ground meshes. Car paint, sky reflections, terrain height and driving physics are unchanged.

The camera stepped vertically in quarter-pixel increments through four positions. Within each band the study follows the brightest pixel in each column. The range across those four samples measures how much the peak changes as it moves. A second measure compares the unshifted frame to a 3 × 3 average of each build's own 1344 × 654 capture. Lower values indicate a more stable highlight. Values use JPEG luma from 0 to 255.

| Band | Mean peak range before → after | 95th percentile before → after | Mean error against 3× before → after |
| --- | ---: | ---: | ---: |
| Distant crest | 28.86 → 5.69 | 57.72 → 14.51 | 5.06 → 2.04 |
| Near crest | 17.01 → 11.68 | 25.86 → 19.16 | 6.71 → 5.26 |
| Wider dune field | 16.75 → 12.64 | 26.11 → 24.20 | 3.71 → 2.85 |

The original and updated frames differ by 2.29 luma levels on average on the approaching bank and 6.57 near the tracks. The sunlit tyre marks and ripple relief remain visible. This is one backlit view. Peripheral tiles can be at different stages of streaming during capture. Explicit texture storage was 32.78 MiB at 448 × 218 and 37.61 MiB at 1033 × 503 in both runs.

A repeat on 4b0e57e with `--lite` and `--shots low,phase1,phase2,phase3,high` gave a distant peak range of 5.90, a near range of 11.67 and a wider field range of 12.48. The 95th percentile in the wider field rose to 29.13. Some highlights away from the target ridge still fluctuate. The recorded drive was unchanged. Estimated explicit storage at 448 × 218 was 29.78 MiB.

## WebGL surface programs

WebKit Low linked two existing shaders for the contact mesh and surrounding dunes. At the same Lahbab launch pose, switching from a dynamic patch flag to compile-time selection reduced active uniforms on the outer shader from 77 to 69 and active texture samplers from 10 to 8. The tyre mesh retained all ten samplers and went from 77 to 76 uniforms. The outer shader still reads the vehicle shadow, terrain relief, grain, wind and scenery maps. The contact mesh retains its rut shadows, brake glow and deformation. The near surface no longer needs the seam discard. Both drives matched across all 124 samples, including the slide and braking shots. These are linked program counts. They do not measure GPU time.

## Reproduction

Run `npm run build` followed by `npm test` on each revision. Use the study scripts from the newer revision with the previous generated game in a separate directory. Set `CHROME` to the local Chromium binary. The crest analysis needs Pillow and NumPy.

```sh
for root in before after; do
  python3 scripts/rally-study.py --mode 1 --region lahbab --mobile --size 824x401 --capture --textures --root out/$root --gpu --quality auto --phone-profile --dpr 1.5 --script scripts/crest-study.js --shots full,low,phase1,phase2,phase3,high --output out/crest-$root
  python3 scripts/rally-study.py --mode 1 --region lahbab --mobile --size 824x401 --capture --textures --root out/$root --webkit --quality low --lite --script scripts/sand-program-study.js --shots sun,run,slide,rut,brake,night --output out/samplers-$root
done
python3 scripts/crest-metrics.py out/crest-before out/crest-after
```

## Offline memory

Compared 5c7e012 and 4b0e57e using the standalone file. Both browsers selected the canvas packing path. Previously the dust shader sampled two separate source photos after the surface had already packed them. Both colour lookups now return the existing packed textures. Grit on the car uses the same linear luminance as the ground, which can change individual specks on the paint. The five superseded source scans are removed from the loader cache only after both packs succeed. The separate ripple texture and other artwork remain available.

| WebGL Low test | Launch before → after | Six captures, peak before → after | Removed |
| --- | ---: | ---: | --- |
| WebKit, Lahbab | 19.34 → 16.67 MiB | 20.17 → 17.51 MiB | 2 × 512² sRGB mip chains |
| Chromium, Wadi Sabr, Arabic | 44.91 → 38.91 MiB | 44.91 → 38.91 MiB | 2 × 768² sRGB mip chains |

The allocation bins changed by exactly those two textures on each launch. Figures account for explicit texture storage, excluding decoded images, driver overhead, browser surfaces and process memory. The browsers have different device profiles. Compare each row to itself. Devices already using native block compression shared these textures before this change.

Each run captured the starting scene, launch, slide, wheel marks, braking and night driving. The two trajectory files for each course matched across all 124 samples. Wadi retained its lane sampler on both meshes, with 11 near the tyres and 9 on the surrounding terrain. The Arabic menu, gate indicator, spill glass and minimap were visible in the portrait captures. Dust positions and the timing of terrain shadow updates can vary between runs. The Node tests also simulate an interrupted canvas read and check the original texture cache survives.

Build each revision first. The offline switch reads the current `out/Shamal-Dune-Bash.html`. Save each run under its own output name.

```sh
python3 scripts/rally-study.py --webkit --mode 1 --region lahbab --mobile --size 824x401 --offline --quality low --lite --capture --textures --script scripts/sand-program-study.js --shots sun,run,slide,rut,brake,night --output out/lahbab-offline
python3 scripts/rally-study.py --mode 4 --region wadi --mobile --size 390x844 --offline --arabic --hud --quality low --lite --capture --textures --script scripts/sand-program-study.js --shots sun,run,slide,rut,brake,night --output out/wadi-offline
```

## Continuous play and touch recovery

An initial WebKit run on 5c7e012 stopped during a Playwright tap. The recovery control was visible and enabled, but the software browser exceeded the harness's 15 second action timeout after 28.58 game seconds. The harness now allows 60 seconds for the action and confirmation. It still requires a real tap on the highlighted button and an observed reset. The game's input handling and timeouts are unchanged.

On 4b0e57e the WebKit Low drive passed 66.42 game seconds, including 60.17 seconds above 3.6 km/h, 796 render callbacks, 15 portrait/landscape changes, eight slide inputs and one successful recovery tap. The final speed was 88 km/h. Estimated texture storage peaked at 17.51 MiB. Sampled scene attributes ranged from 22.73 to 23.39 MiB with 176 materials throughout. No tab reload or page error occurred.

This used a 208-pixel long edge and took 1,071.45 wall seconds after warmup. It exercises the live simulation, graphics resources and rotation on a software renderer. Physical Safari and Chrome frame pacing, total memory pressure and thermal behaviour remain unverified.

```sh
python3 scripts/endurance.py --webkit --mode 1 --region lahbab --quality low --continuous --drifts --tap-reset --buffer 208 --textures --retained --seconds 1370 --play-seconds 66 --rotate 60 --output out/sand-live
```
