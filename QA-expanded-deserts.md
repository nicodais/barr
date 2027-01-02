# Expanded deserts and gameplay modules

Tested locally against the frozen web release at `962ebee` on 2 January 2027. See [the gameplay guide](docs/gameplay.md) for the host interface and reproduction commands. The original runtime in `base/` is unchanged.

## Matched driving

Linux Chromium, software WebGL, Auto selecting Low, mobile viewport, 207 × 448 study buffer on both builds. Each cold Fossil Rock drive took 900 updates on a scripted 30 Hz clock. The study submitted 42 selected frames, including the first tile crossing and the next update. Timings below are sampled browser callback durations. They do not measure phone FPS or GPU presentation latency.

```sh
CHROME=/usr/bin/chromium python3 scripts/rally-study.py --mobile --cold --quality auto \
  --mode 1 --region fossilrock --script scripts/cold-drive-study.js \
  --shots detour-sampled --lite --output out/wide-world/drive1a
```

Use `--root out/wide-world/release` for the reference. The order was reference A, expanded A, expanded B, reference B, reference C, expanded C.

| Measurement | Reference A / B / C | Expanded A / B / C |
| --- | --- | --- |
| Start button to game start, s | 14.68 / 14.15 / 16.51 | 15.99 / 15.25 / 15.69 |
| Sampled p95, ms | 114.6 / 87.1 / 147.9 | 125.9 / 70.9 / 62.0 |
| Slowest sample, ms | 172.5 / 142.7 / 180.4 | 187.6 / 102.8 / 94.4 |
| Samples over 50 ms | 12 / 8 / 9 | 12 / 5 / 3 |

All six trajectories and wheel logs were byte-identical at the study precision. SHA-256 prefixes were `78f34159` and `8d100b09`. All nine terrain transitions happened at the same updates, with zero unfinished height rows needed at handoff and zero late shader builds. Driving timings varied widely. The expanded median Start time was about one second longer. A physical phone check of launch, sustained driving, heat and memory is still needed.

## Expanded terrain

- Free Roam at 390 × 844 passed the old 900 m boundary in all four regions. Maximum resident tile counts on those crossings were 49 in Liwa, 47 in Al Badayer, 46 in Lahbab and 47 at Fossil Rock. View distance stayed at 448 m. Each test seeded 27 m/s after settling at 828 m and drove 192 updates under throttle.
- All 48 Rapier heightfield probes near the first four ridges matched the terrain query to within 0.01 mm. Two Fossil Rock rays encountered a solid rock before the sand. The test checked the heightfield beneath those hulls. At the tested corner the car returned at (1580, −1580), the fade cleared and the car drove inward.
- In Dune Bash the wagon settled with four grounded wheels on all 32 primary summits. Repeating the first summit after visiting the other seven in each region gave the same height on each return.
- In a separate burst of synchronous ground queries around the first summit in each area, the pooled median for one complete 65 × 65 tile was 3.61 ms with the new layer bypassed and 4.99 ms with it active. This is extra work in the new areas. Normal driving spreads sampling across updates and reuses existing rows. The test measures a full tile at once and includes software-renderer noise.

## Validation

`npm run build` and `npm test` passed, including the platform-neutral bundle check, shared tile edges, two-axis return, held reverse, pause-adjusted towing, jump and score banking. The offline archive passed CRC and byte comparison against the standalone HTML.

Playwright WebKit opened the standalone HTML directly from disk. All six starts passed the minimap, saved vehicle, event boundaries and five-second recovery checks, alternating English and Arabic. This covered Karak deliveries, Wadi Sabr, classic Karak in Liwa, Trail Hunt, Free Roam and Dune Bash. Recovery kept banked points, dropped the active chain and left timed events running.

An additional Arabic WebKit drive crossed the former Liwa edge, climbed to the new summit and recovered from a corner in the standalone edition. The Chromium mobile touch test verified a short tap, holding Brake to reverse from rest and forward motion, then releasing to restore Drive.

- HTML SHA-256 `b0005e41b812828cf47abea383a05600ca11128623fd2a40c2ba6394461c4504`
- ZIP SHA-256 `3535cbb69e8d82a32d5f9b947afcbdae3937475fd3f9abfd85ae6e95bc33c4fd`
