# Desert Tour verification

This is a local web and standalone build. No live site, remote branch or access setting was changed.

## Driving checks

- With steering assistance enabled, the handbrake still bites at turn-in. The rear wheels progressively regain rotation once the slide develops. The adjustment leaves parking, reversing, hard braking, bikes and Karak alone. Digital steering returns to centre sooner on slide exit.
- The outside wheels of heavier vehicles load the sand more strongly. Tyre spray, chassis movement and climbing sound follow the load. Reduced motion still limits camera movement.
- Light impact scratches depend on the same damage value as the HUD. Repairs restore the paint and lamps. Existing damage thresholds and the five-second recovery rule are unchanged.
- The menu still has four events followed by a mandatory vehicle selection. The Workshop favourite is a hint. It does not select a car for the player.

## Things to try

| Event | Test drive |
| --- | --- |
| Karak Rush | Compare the three opening fares. Check the cost of a spill and chain hot, full cups. Try Daily with the wagon at sunset, then restart. Daily changes at midnight in Dubai. A shared delivery code contains the site layout, selected orders and score. It is a local challenge, with no account or verified ranking. |
| Trail Hunt | Choose Shuffle, collect the gold flag for five seconds off, then visit all six regular flags. The eight variants in each region have separate local records. |
| Dune Bash | Link a drift and a banked turn, or pass close to a solid obstacle. Bank a record, then cross the start of its line at driving speed. The translucent ghost records up to 32 seconds of poses. The pause menu can hide it. |
| Free Roam | Find a half-buried survey truck, photograph a landmark and hold a drift beside a landmark in each desert. The trophy cabinet also tracks three driving feats per vehicle. |

The Workshop includes rim choices unlocked through mastery and heritage plate presets. A completed stamp pays 50 XP and 70 credits once on a successful save. The trophy book and ghosts have separate local storage keys. Keep browser data to keep the records.

## Reproduction

Run `npm run build` before `npm test`. The suite includes route codes and daily rollover, 48 layouts with 24 café-to-customer bearings each, records and optional gold, assisted slides, close-pass limits and bounded replay storage. Use `CHROME` for the local Chromium executable.

```sh
python3 scripts/series-menu.py
python3 scripts/series-menu.py --offline
python3 scripts/rally-study.py --mobile --quality auto --lite --mode 3 --side --region lahbab --wild-trail --shots wild --arabic --size 844x390 --script scripts/desert-tour-study.js --capture --hud
python3 scripts/rally-study.py --mobile --quality auto --lite --mode 1 --region fossilrock --shots trick,slide,damage --script scripts/desert-tour-study.js
python3 scripts/rally-study.py --mobile --quality auto --lite --mode 4 --region delivery --daily-shift --shots today --script scripts/desert-tour-study.js
python3 scripts/rally-study.py --mobile --quality auto --lite --mode 3 --region liwa --shots relic,damage --script scripts/desert-tour-study.js --webkit --offline
python3 scripts/rally-study.py --mobile --quality auto --lite --mode 4 --region delivery --code K-200-7LK-0 --script scripts/rush-study.js --shots corridor,start,climb,shift
python3 scripts/launch-study.py --race sport --buffer 288 --frames 24 --materials
python3 scripts/rally-study.py --mobile --cold --mode 1 --region fossilrock --quality auto --script scripts/contact-study.js --shots study
python3 scripts/endurance.py --mode 3 --region fossilrock --drifts --buffer 240 --quality auto --textures --retained --heap-series --seconds 1800
```

## Browser observations

These runs use headless Linux browsers with phone-sized viewports and software graphics. No physical iPhone or Android phone was available. Screen captures used a reduced drawing buffer. They establish layout and rendering checks only.

- The web and standalone launchers passed keyboard and emulated gamepad navigation in English and Arabic, including the four-event list, mandatory vehicle selection, Workshop image decoding, favourites, both challenge code formats and return to the race menu.
- Chromium WebGL passed the Arabic landscape gold detour and restart in Lahbab, a saved personal ghost in Fossil Rock, a discovery in Liwa, daily restart, repairs and a mock share of the in-game card. No content was actually posted. Chromium software WebGPU passed the Badayer slide and paint checks. WebKit passed the standalone Liwa discovery and paint restoration.
- Chromium policy blocked direct file navigation. The standalone HTML was served in memory for its menu test. WebKit separately exercised the actual file from disk with external requests blocked using `python3 scripts/start-drive.py --offline --webkit --tow`. The recovery check injects damage and scores and advances the real simulation. It is a logic and UI state test, not a measurement of smooth playback.

## Mleiha delivery comparison

The same feedback driver, test duration and route code were used on both builds. Each started with a held touch pedal, followed by direct steering axes after the pointer was released. These are simulated drives, not a claim about every route or a human player's score. The earlier district placed a rock near the western approach. The new layout protects all 24 bearings from large rock placements and keeps the original heights, travel budgets and small obstacles. The pass condition was at least two deliveries without a four-second stall. The comparison ended after 153.3 seconds of driving with time still on the clock.

| Measure | Before the route fix | With the route fix |
| --- | ---: | ---: |
| Deliveries | 1 | 2 |
| Fare earned | 208 AED | 537 AED |
| Average cup on delivery | 54% | 87% |
| Spills | 12 | 7 |
| Distance | 2,708 m | 3,385 m |
| Attempts to reverse out | 6 | 0 |

## Extended drive and controls

The endurance study used the intermediate feature build before final delivery-lane placement, daily record separation, visibility changes and the last field-cache tuning. It drove Fossil Rock with the phone profile, steering and sliding for 1,800.02 simulated seconds without a crash. Rendering was suppressed after load, with garbage collection between samples. Other browser checks ran concurrently. This is a retained-memory check, not a frame-rate test or a guarantee about device memory.

| Chromium measure | Peak sampled | End |
| --- | ---: | ---: |
| Retained JS heap | 28.74 MiB | 27.84 MiB |
| Backing storage | 43.35 MiB | 43.03 MiB |
| Live terrain chunks | 55 | 48 |
| Sand marks | 23,992 | 23,988 |

The first and last five minutes had median retained JS heap sizes of 27.25 and 28.09 MiB. The measured texture allocation was 17.66 MiB, which excludes driver and framebuffer overhead. This does not measure total tab or GPU memory.

The final standalone file passed tow checks for all four modes plus the Wadi Karak variant in WebKit. Chromium's touch check in Dune Bash covered brief taps, holding Brake from rest, braking through zero, reverse indication and cancelling it on release.

```sh
python3 scripts/start-drive.py --offline --webkit --tow
python3 scripts/rally-study.py --mobile --quality auto --lite --mode 1 --region fossilrock --reverse
```

## Mobile profile measurements

A cold Chromium WebGL launch used the medium phone profile, a 288-pixel buffer limit, Dune Bash and 24 actual rendered driving frames. The before sample is the local adjusted-damage build. The after sample is the final package. One run each is enough to check shader creation but too noisy for a load-time claim.

| Measure | Before | After |
| --- | ---: | ---: |
| WebGL programs at the starting line | 42 | 44 |
| New programs on the next 24 frames | 1 | 0 |
| Summed driving callback time | 2,344.6 ms | 1,780.8 ms |
| Longest driving callback | 221.1 ms | 218.2 ms |
| Navigation to driving | 29.89 s | 30.09 s |
| Drive tap to driving | 21.25 s | 23.07 s |
| Local request count | 31 | 31 |

There was no demonstrated improvement in overall cold launch time. The candidate prepared the previously late animal material during loading. The trace only measures callback work on a software renderer and does not include the whole GPU presentation interval.

For the 900-update study the reference is the archived published site rather than the intermediate damage build. The same scripted inputs drive the Fossil Rock wagon on low Auto at 390 × 844. Changed physics and contacts can produce different paths. Rendering is suppressed after launch. Buffer bytes count the instance prefixes marked for upload, not measured bus traffic. The field cache keeps the same instance lists on small changes and refreshes on camera turns, region or terrain changes, photo mode and replay. Physics still queries the local cells at each step.

Both driving comparisons marked 9,101,000 bytes of ground cover on the reference and 4,978,380 on the candidate (45.3% fewer). The candidate reused lists on 329 of 900 updates versus zero on the reference. The candidate also spent less total time updating the field in both comparisons. The broader timing results were worse in both run orders.

| Build and run order | Field work | Driving callbacks above 33.3 ms | 95th percentile | Longest |
| --- | ---: | ---: | ---: | ---: |
| Candidate first | 961.0 ms | 88 | 42.7 ms | 449.2 ms |
| Archived public second | 1,012.1 ms | 41 | 32.8 ms | 144.2 ms |
| Archived public first | 840.9 ms | 44 | 31.5 ms | 149.9 ms |
| Candidate second | 723.3 ms | 58 | 37.5 ms | 229.0 ms |

On the repeated candidate drive 40 of 58 slow callbacks occurred in the first 100 updates. The simulation was still warming up, with expensive physics, terrain and lighting callbacks. Device testing should focus on the first acceleration, the first drift and the first hard landing. The saved buffer work is real. A smoother overall phone experience has yet to be demonstrated.

### Package

- ZIP SHA-256 `55b8f8fcd6b5e521174394c31d72cf9e4c1d354d5e2a5e0d07fd4da7b346dc66`
- Standalone HTML SHA-256 `0739774fb00605fa7871f6096b84c04b3d5a77fec5743bb7369889cf8ae8204a`

The archive passed its CRC check. The embedded HTML matched the release manifest and the standalone download byte for byte.
