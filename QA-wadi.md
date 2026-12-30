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
