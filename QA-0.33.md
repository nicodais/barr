# Graphics memory checks for Shamal 0.33

## Compare the same drive

The test starts in Liwa with Auto quality, drives at a fixed simulation rate of 30 Hz and samples a rendered frame every ten simulated seconds. Both revisions use the same input script. The native desktop viewport is 1440 × 900 CSS pixels at DPR 2. Desktop rasterization is reduced to 360 × 225 after initialization to keep the software renderer practical. The counts include initial allocations at the game's native size. The mobile viewport is 714 × 374 CSS pixels at DPR 2.5. The first measured frame used a 714 × 374 drawing buffer.

| Estimated texture storage at 10 s | 0.32 | 0.33 |
| --- | ---: | ---: |
| Mobile WebGL 2 | 100.16 MiB | 41.60 MiB |
| Desktop WebGPU | 165.03 MiB | 68.39 MiB |

The mobile frame used Low and submitted 378,056 triangles in both builds. Desktop Auto had selected Medium in 0.32 and Low in 0.33 by that point. Its result includes the change to Auto's starting tier. Both versions used the same raster size in each comparison.

At 60 seconds both versions used Low on both platforms. The mobile frames each submitted 348,061 triangles. Desktop submitted 403,064 in 0.32 and 395,313 in 0.33.

| Estimated texture storage at 60 s | 0.32 | 0.33 | Reduction |
| --- | ---: | ---: | ---: |
| Mobile WebGL 2 | 112.16 MiB | 46.93 MiB | 58% |
| Desktop WebGPU | 173.64 MiB | 68.39 MiB | 61% |

The estimates count texture storage requested through WebGL 2 texStorage2D and WebGPU createTexture, less explicit releases. They approximate the mip chain and pixel format sizes. They exclude browser-managed swap chains, geometry, 2D canvases, driver overhead, shader compilation and JavaScript memory. Compare like backends only. The instrumentation is loaded by the test runner and stays out of the game.

## Reproduce

Install the project dependencies and run the release build followed by the Node tests. Browser runs require Python Playwright with Chromium. Set the CHROME environment variable if using a system Chromium binary.

```sh
npm ci
npm run build
npm test
python3 scripts/endurance.py --quality auto --region liwa --drifts --render --retained --textures --seconds 80 --interval 10 --buffer 0 --output out/phone
python3 scripts/endurance.py --quality auto --region liwa --drifts --render --retained --textures --seconds 80 --interval 10 --desktop --gpu --loss --buffer 360 --output out/desktop
python3 scripts/endurance.py --quality high --region liwa --safe --textures --render --seconds 2 --buffer 0 --output out/safe
python3 scripts/endurance.py --quality auto --region liwa --desktop --loss --render --textures --seconds 2 --buffer 280 --output out/recovery
```

For a comparison against 0.32, serve the earlier dist directory with the same driver via --root. Skip the zero-multisampling assertion for that release. The measurements above used equivalent API instrumentation on both builds.

## Recovery and device testing

The desktop WebGL test uses the browser's WEBGL_lose_context extension to interrupt and restore the context. A second interruption waits for the restart prompt. The WebGPU test uses the application's interruption handler when --loss is supplied. The safe profile test starts with saved High and Ultra preferences and checks that dynamic shadows are off and the saved Ultra value survives. It recorded 19.59 MiB of textures at two seconds in mobile WebGL 2. The desktop WebGL 2 interruption test restored the first context, then offered a low-memory restart on the second loss. The restart returned to the mode selector.

Chromium with software rendering exercises code paths and allocation requests. It cannot reproduce the operating system's memory pressure on a physical phone or the thermal and driver limits of a particular GPU. For hardware testing, use --continuous on a suitable host and compare normal and low-memory launches, changing orientation, pausing and restarting a run. Check the browser task manager for total memory and device tools for GPU usage.
