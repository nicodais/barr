# Wadi Sabr on mobile layouts

Karak Rush → Classic → Wadi Sabr. Baseline `69115f7`. Run `npm run build` then `npm test`. The tests use the packaged talus meshes and cover all 48 walls, the course boundary, shared near and far indices, the buried skirt, bank slopes and tile changes.

## Cliff and sand contact comparison

Use the same script against two frozen web builds with `--root` and separate output directories. The first view follows the actual car for 93 steps. The other views move only the camera along the wash, including two locations where the coarse terrain exposed a visible gap.

```sh
python3 scripts/rally-study.py --mobile --mode 4 --region wadi --script scripts/wadi-study.js --capture --shots run,bend,bank,rim,turn --webkit --size 844x390 --quality low --output out/wadi-landscape
python3 scripts/rally-study.py --mobile --mode 4 --region wadi --script scripts/wadi-study.js --capture --shots run,bend,bank --gpu --size 390x844 --quality auto --phone-profile --hud --arabic --output out/wadi-portrait
```

| Wall geometry only | Before | After |
| --- | ---: | ---: |
| WebKit WebGL, bytes of unique attributes and indices | 2,242,992 | 1,268,736 |
| WebKit, triangles summed over five views | 142,800 | 86,976 |
| WebKit, wall draws | 84 | 84 |
| Chromium WebGPU, bytes of unique attributes and indices | 2,271,072 | 1,284,864 |
| Chromium, triangles summed over three views | 34,080 | 19,776 |
| Chromium, wall draws | 16 | 16 |

Both recorded trajectories matched their baselines byte for byte. WebKit went from 7 of 207 submitted loose rock instances more than 1 cm above the drawn sand to 0 of 208. The worst baseline gap was 99 cm. The WebGPU check found 0 of 32 floating after the change. Each submission counts separately even if the camera sees the same rock twice. The check uses the mesh vertices and rendered terrain at their world positions. It does not prove every point of a rock touches the sand.

These are software-rendered browser checks. Attribute and index sizes exclude textures, driver overhead and the rest of the scene. The comparison does not measure phone frame rate or iOS memory limits.

## Driving and retries

```sh
python3 scripts/endurance.py --wadi --seconds 85 --retained --heap-series --quality low --render --buffer 264 --output out/wadi-drive
```

The scripted Chromium run drove for 85.03 simulation seconds with 21 gates across two retries. Four frames were rendered for sampling. The final collected JavaScript heap was 22.92 MiB. The pilot uses steering, throttle and brakes, and retries only when a run ends. No stuck-car teleports are injected. Use `--continuous` for a separate test with a live render loop.

## Gate construction and placement

The 24 checkpoints still use six groups of four, two materials and one shared 1,024 × 1,024 atlas. Placards and fabric use the atlas. Only the frame geometry stores vertex colours. Each guide post samples the stripe and reflector from the same atlas instead of stacking three boxes. The barrier bases flare and follow the camber, including the chevrons.

| Gate geometry | Before | After |
| --- | ---: | ---: |
| Meshes | 12 | 12 |
| Triangles | 22,144 | 11,776 |
| Bytes of attributes and indices | 2,049,504 | 709,728 |

The unit test constructs the real sectors with a stub canvas, checks normal lengths, UVs, indices and memory limits, then locates all four bottom corners of each of the 192 barrier blocks. The shallowest of 768 corners was 0.46 m below the two-metre driving mesh. This measurement covers the near driving surface. Distant terrain is coarser and may obscure marker posts.

## Input on the standalone build

```sh
python3 scripts/rally-study.py --mobile --mode 4 --region wadi --webkit --taps --offline --arabic --size 390x844 --quality low --output out/wadi-taps
```

The Arabic standalone passed 25 trusted taps and releases covering throttle, brake, left, right and fast, across 390×844, 568×320, 320×568, 844×390 and 412×850. The four held-input rotation checks used a mouse pointer through the same handler. WebKit logged two cancelled requests to the same local blob URL without a page error. This check exercises the controls after launch, with physics paused.

## Construction timing and live loop

In a local Node comparison against the old gate builder, median construction time was 70.89 ms before and 18.49 ms after. This alternated builders for 20 measured pairs after four warmups, with a fresh Three scene, the same Wadi height function and a no-op atlas canvas. It covers only gate construction. Individual runs were noisy, including a 399 ms outlier on the new version. This cannot predict the first playable frame on a phone.

```sh
python3 scripts/endurance.py --wadi --continuous --seconds 550 --play-seconds 15 --rotate 40 --quality auto --buffer 240 --retained --output out/wadi-live
```

The final Chromium WebGL run completed 187 rendered frames and three rotations with 15.42 seconds of simulation, 14.83 moving, two gates and three retries. Material count stayed at 130 and scene attributes ranged from 18.83 to 19.08 MiB. The four collected heap samples were 18.81, 19.28, 20.85 and 20.97 MiB. This short run cannot establish long-term memory stability. The software renderer needed 216.74 seconds of wall time even at a 240-pixel drawing buffer. The real-time Karak clock expired repeatedly while physics was frame-limited. No gameplay clock or scoring change was made.

An earlier WebKit continuous run before the final rock height and gate changes completed 408 rendered frames, 33.75 seconds of simulation, 32.92 moving, seven rotations and six gates. Both final browser comparisons used the updated gates and matched the original 93-step trajectory.
