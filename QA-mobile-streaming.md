# Mobile rendering verification

The reference was the local Desert Tour build at `f6cf591`. The candidate keeps the render resolution, mesh detail, view distances, lighting, sand simulation frequency and particle budgets. Both use the same phone-sized Fossil Rock drive with the wagon on Auto.

## Work submitted

The geometry study runs the real scene preparation on 900 driving updates at a simulated 30 Hz. It replaces the raster call with a counter and consumes the reported index ranges. The 900 logged poses, wheel contacts, telemetry and mark counts matched the reference.

| Sand under and around the car | Reference | Candidate |
| --- | ---: | ---: |
| Submitted triangles | 19,535,904 | 15,692,292 |
| Requested index bytes | 17,962,560 | 8,383,500 |
| Largest frame of index writes in bytes | 272,160 | 128,304 |
| Requested ranges, before driver merging | 1,344 | 2,293 |
| Culled triangles on surrounding terrain | 14,804,652 | 14,804,652 |

Finer visibility checks trade some CPU work and more small ranges for fewer off-screen vertices and lower bandwidth. The first prototype needed 3,701 ranges. The final implementation defers hidden indices until visible and merges short gaps to cap each update at six ranges. An unculled draw flushes all deferred blocks.

The buffer study renders 18 frames including stationary views, acceleration, steering and skipped submissions. It counts client bytes passed to WebGL `bufferSubData` or WebGPU `writeBuffer`. It excludes initial allocation, texture transfers and internal driver traffic. The candidate also reconstructs the uploaded terrain indices and checks each visible entry after every draw.

| Measured writes in bytes | Reference | Candidate | Reduction |
| --- | ---: | ---: | ---: |
| WebGPU, all buffers | 45,339,232 | 15,718,188 | 65.3% |
| WebGPU, tyre patch indices | 6,189,696 | 822,312 | 86.7% |
| WebGL 2, all updates | 9,002,568 | 8,112,220 | 9.9% |
| WebGL 2, tyre patch indices | 1,329,696 | 411,156 | 69.1% |

The largest WebGPU saving came from stopping repeat writes of unchanged outer terrain. For example, its vertex uploads fell from 13,501,080 to 860,220 bytes. The outer index writes in WebGL grew by 44,544 bytes during this particular launch. Streaming and the number of tiles ready at the opening draw vary between runs. The close terrain's vertex uploads stayed at 3,784,500 bytes on both APIs across both builds. The same 18 views finished at the same pose.

## Timing

Timing varied considerably on the shared software host. The two 900-update runs had identical geometry counts on each build but opposite directions of change in CPU time. Both skipped rasterization after launch.

| Drive and draw preparation | Reference | Candidate |
| --- | ---: | ---: |
| First drive, p95 | 18.5 ms | 32.4 ms |
| First drive, updates above 33.33 ms | 13 | 44 |
| Repeat drive, p95 | 24.8 ms | 21.7 ms |
| Repeat drive, updates above 33.33 ms | 30 | 13 |

In the separate cold WebGL test with a medium phone profile, 44 programs were ready at launch and no new programs appeared in 24 rendered driving frames on either build. The summed driving callback work was 1,448.7 ms before and 1,133.0 ms after. The slowest callback took 160.0 ms before and 117.3 ms after. A separate 900-update contact test with rendering entirely disabled had 5 updates above budget before and 19 after. Its first update included 60 ms in the physics step alone on the candidate.

These timings do not establish higher frame rates. The more consistent results are the bytes submitted and geometry skipped.

## Sustained driving and graphics

A simulated 120-second Chromium drive with five orientation changes completed with 391 slip samples. It exercised live physics, sand marks, streaming and scene preparation with rasterization suppressed after the initial draw. The track history reached its 24,000-cell limit. Across 12 samples after collection, retained JavaScript heap peaked at 27.83 MiB and finished at 27.55 MiB. Backing storage peaked at 42.68 MiB. The texture estimate was 20.66 MiB and excludes the driver and framebuffers.

Six 390 × 844 WebGL captures from standstill through a drift used exactly matching recorded trajectories. Mean absolute RGB differences between equivalent JPEG frames ranged from 0.004 to 1.086 on a 0–255 scale. The comparison page uses the source captures with a movable divider and was tested at 390 × 844 and 1366 × 768.

## Checks

- Built with `npm run build` and ran `npm test`. The tests include camera turns, shadow fallback, skipped uploads, both index widths, geometry recycling, 24,000-cell capacity and unchanged skyline uploads.
- Compared 600 reflection strips and 512 dust shadow maps with the reference implementations using the same inputs. All bytes matched. The randomised particles in full game captures can differ.
- Opened the standalone file directly in Playwright WebKit with HTTP and HTTPS blocked. Karak Rush and Dune Bash passed the five-second tow, repair and score checks. This test exercises gameplay and the HUD with drawing suppressed.
- Chromium passed Arabic landscape Trail Hunt in Lahbab including the optional flag and restart. WebKit rendered a Liwa Free Roam discovery and passed the damage paint and repair check.
- Tests used Linux headless browsers and software graphics. Physical iPhone and Android frame rates, GPU driver memory and sustained thermal behaviour remain unverified.

## Repeat the measurements

Use the same Chromium binary for both builds. Set `CHROME` to its executable and use `--root` for a frozen copy of the prior web build. Give each run a separate output directory.

```sh
npm run build
npm test
python3 scripts/rally-study.py --mobile --cold --quality auto --mode 1 --region fossilrock --script scripts/mobile-geometry-study.js --shots road --output out/check/geometry
python3 scripts/rally-study.py --mobile --cold --quality auto --mode 1 --region fossilrock --lite --script scripts/mobile-buffer-study.js --shots study --output out/check/gl
python3 scripts/rally-study.py --mobile --cold --quality auto --mode 1 --region fossilrock --lite --gpu --phone-profile --script scripts/mobile-buffer-study.js --shots study --output out/check/gpu
python3 scripts/rally-study.py --mobile --cold --quality auto --mode 1 --region fossilrock --size 390x844 --capture --hud --script scripts/load-study.js --shots stand,thrust,advance,flick,side,catch --output out/check/views
python3 scripts/launch-study.py --race sport --buffer 288 --frames 24 --materials --output out/check/start
python3 scripts/rally-study.py --mobile --cold --quality auto --mode 1 --region fossilrock --script scripts/contact-study.js --shots study --output out/check/contact
python3 scripts/endurance.py --mode 1 --region fossilrock --drifts --quality auto --seconds 120 --buffer 390 --textures --retained --heap-series --rotate 20 --output out/check/endurance
python3 scripts/rally-study.py --mobile --quality auto --lite --mode 3 --side --region lahbab --wild-trail --shots wild --arabic --size 844x390 --script scripts/desert-tour-study.js --capture --hud --output out/check/trail
python3 scripts/rally-study.py --mobile --webkit --quality auto --lite --mode 3 --region liwa --shots relic,damage --script scripts/desert-tour-study.js --render-on relic --output out/check/roam
python3 scripts/start-drive.py --offline --webkit --tow --races karak,sport
```
