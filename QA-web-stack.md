# Shamal web graphics verification

The December 30 web pass compares the previous local build at `9267960` to `ebb7b8f`. Gameplay continues to use the original Rapier clock. The WebGPU renderer uses Three.js 0.183.2. The embedded WebGL 2 engine and the pinned game remain intact. Newer Three.js versions tested during development had runtime incompatibilities with the older scene objects. Both renderer paths require a real scene draw when changing dependencies.

## What changes for the player

Wind-exposed areas show sharper crests while sheltered sand has more patches of fine deposits. Broad ridges displace the near mesh by up to 18 mm using the same world coordinates as the lighting. Displacement fades near wheel contacts, inside fresh cuts and before the patch boundary. This is visual relief. Vehicle contact forces and tyre imprint history continue to come from the simulation. Distant terrain skips two fine mineral samples and their specular calculations.

On WebGPU, the loading screen prepares the spray material against the game's HDR target. Desktop and High mobile profiles with sufficient storage bindings project each grain once per frame with a compute shader. The centre and streak axes go straight to vertex buffers. Mobile Auto, constrained profiles and WebGL use the lighter vertex path. The only GPU readback is in the optional test script.

## Asset pipeline

* Two UASTC KTX2 material masters are transcoded at build time using the Basis Universal library bundled with Three.js. The web game requests the matching ASTC, BC7 or ETC2 mip chains. There is no runtime transcoder heap. See [sand sources](assets/sand/README.md) for credits and rebaking.
* In the medium phone profile the two native streams total 1,747,696 bytes, compared with 2,422,285 bytes for the five JPEG maps they replace. Both paths also load the same bedforms tile. The three native encodings and two sizes occupy about 10 MiB on the static host. They are alternatives, never downloaded together.
* The same 16 near and distant scenery meshes and collision vertices are packed in a GLB with EXT_meshopt_compression. A disposable Web Worker transfers decoded arrays. The worker plus GLB total 340,319 bytes across two resources, previously 355,778 across nine. Round-trip tests compare every attribute, normalization flag and index to the original. The Khronos validator reported no errors or warnings, with informational notices for the unsupported extension and unused resources. The project tests exercise the actual decoder.
* If the browser lacks a native compression format, receives invalid texture data or enters safe mode, it retains the existing scan loader. Standalone HTML uses this path to avoid embedding every compression target. Worker restrictions fall back to the original scene kit. In Chromium a test with blocked workers and deliberately invalid mip responses still reached the Liwa drift using the canvas and source mesh paths.

## Matched driving captures

Run `npm run build` before `npm test`. The release passed both. The local browser harness used intercepted files, software graphics and mobile viewport emulation. Tests include Liwa at sunset, acceleration, drift, a rear wheel close-up, tyre wake and braking. Each before/after pair had identical recorded vehicle trajectories at the same resolution and inputs.

| Renderer and profile | Buffer | Previous peak | New peak | Change |
| --- | ---: | ---: | ---: | ---: |
| Chromium WebGPU, mobile Auto | 1033 × 503 | 53.75 MiB | 42.11 MiB | −21.7% |
| Chromium WebGL 2, mobile Auto | 1033 × 503 | 42.99 MiB | 30.32 MiB | −29.5% |
| WebKit WebGL 2, Arabic, Low | 810 × 394 | 23.26 MiB | 17.84 MiB | −23.3% |

These are estimates of explicit texture allocations at the graphics API boundary. They exclude the swap chain, driver overhead, decoded image storage, shader caches, compute and geometry buffers and other process memory. The tests used ASTC. BC7 and ETC2 were transcoded and checked for mip structure and format, with hardware validation still pending. The results do not establish phone frame rates, thermal performance or stability on a particular Safari or Chrome version.

The Chromium desktop WebGPU run exercised the compute path across all six views. A separate High mobile WebGPU test used a 448 × 251 software buffer and a 6,000-slot ring. It compared every active projected centre with an independent double-precision calculation. Maximum coordinate error was 0.066 mm, with 1,606 active centres in the drift.

```sh
CHROME=/usr/bin/chromium python3 scripts/rally-study.py --mobile --mode 1 --region liwa \
  --size 824x401 --dpr 1.5 --phone-profile --quality auto --capture --textures \
  --script scripts/stack-study.js --shots dune,straight,drift,rear,trail,stop --output out/stack-gl
```

Add `--gpu` for WebGPU. For Linux Playwright WebKit, replace `--phone-profile --quality auto` with `--webkit --arabic --quality low`. Add `--offline` for the standalone game. The measurements and comparison gallery were made with the release game files. Browser study scripts are excluded from the game bundle.

## Endurance and offline

Playwright WebKit ran Free Roam at Fossil Rock with alternating slides for 68.75 simulation seconds and 256.51 wall seconds. The software test capped the buffer at 288 × 150. It drew 824 frames without a tab reload, context recovery or reported exception. Across the 25 samples, scene attributes measured 23.45–23.80 MiB, materials stayed at 176, and tracked textures peaked at 14.01 MiB. This is a bounded stress check. Longer physical-device sessions and thermal tests are still needed.

```sh
python3 scripts/endurance.py --webkit --continuous --drifts --mode 3 --region fossilrock \
  --buffer 288 --play-seconds 66 --seconds 520 --retained --textures --output out/stack-soak
```

The Arabic WebKit standalone game also completed the six views with the same recorded trajectory as the web build. It used canvas-packed sand and the worker geometry path with no external asset requests. Its HTML SHA-256 is `e3662ac7a04327a21fd6bdeb966c452951538606e90608c759556180adee07e4`. The ZIP contains a byte-identical copy. Its SHA-256 is `9f2dac82635eef33c1ffd6974ae4f575e376868472d0751d979019db342e23a8`.
