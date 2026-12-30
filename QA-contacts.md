# Mobile impacts, tyre spray and two watchtowers

The baseline was `a474b13`. The local tests used Chromium and Playwright
WebKit on Linux, touch viewports and software graphics. The hardware and
thermal behaviour of a phone, native Safari and on-screen latency still
need device testing. No site was changed.

## How to reproduce

Run `npm run build` before `npm test`. Use Python Playwright with a local
Chromium executable in `CHROME` and installed WebKit. Set a unique output
directory for each run and keep browsers serial. For comparisons, add
`--root` with a frozen copy of the previous web release. The study scripts
run from the current checkout on both releases.

```bash
python3 scripts/rally-study.py --mobile --cold --quality auto --mode 1 \
  --region fossilrock --script scripts/contact-study.js --shots study --output out/check-path
python3 scripts/rally-study.py --mobile --mode 1 --quality auto --region badayer \
  --script scripts/dent-study.js --shots checks --output out/check-wagon
python3 scripts/rally-study.py --mobile --mode 1 --quality auto --region badayer \
  --script scripts/dent-study.js --shots live --size 812x390 --lite --gpu --phone-profile \
  --capture --hud --output out/check-upload
python3 scripts/endurance.py --region fossilrock --mode 1 --quality auto \
  --retained --heap-series --seconds 60 --output out/check-storage
```

## Tyres and damage

- The Fossil Rock drive uses 900 callbacks at 30 Hz, including three
  landings. Real simulation, UI and lighting are active. Drawing is
  suppressed in this timing test. Sampling the index buffer and counting
  transparent triangles happen outside the measured interval.
- The tyre sheets requested 541,714 triangles, down from 748,440. Every
  removed face had zero opacity at all three vertices. Two frames required
  no spray draw. The index ranges fell by 620,178 entries, or 2.37 MiB of
  32-bit indices over the drive. These are requested ranges. Driver traffic
  and frame rate cannot be inferred from these counts.
- An additional comparison against the baseline source over 688 steps at
  20, 30, 60, 90 and 144 Hz included turns, a jump, staggered tyre contact
  and landing. Positions, UVs and colours matched exactly. Filtering the
  original 890,280 triangles by opacity reproduced all 802,683 remaining
  faces in order. The automated suite also checks adjacency and winding.
- The body study applies seven hits and a repair, five times per vehicle.
  A trial sums eight wear callbacks. The table uses the median of five
  trials including the cold trial. The last column counts position bytes
  requested in the first sequence, assuming one update per affected
  attribute per draw. Every intermediate checksum and the restored shape
  matched the baseline.

| Vehicle and browser | Wear time per sequence (ms) | Requested position bytes |
| --- | ---: | ---: |
| Wagon, Chromium | 13.0 → 4.9 | 6,269,544 → 4,807,920 |
| Pickup, WebKit | 14 → 5 | 5,059,764 → 3,654,660 |
| Buggy, Chromium | 5.8 → 4.0 | 4,537,128 → 3,115,812 |

Use `--car pickup --webkit` or `--car buggy` for the second and third rows.
The wagon prepares about 700 KiB of indexed rest positions and bend
coefficients during loading. Previously a partial hit could allocate a
full position copy of the affected panels on the driving path. The new
arrays stay with the selected vehicle across repairs, adding memory on an
undamaged launch. The tyre cache also trades a small fixed set of arrays
for fewer repeated sine calculations.

## Driving latency and retained memory

The Auto setting selected Low. Each comparison alternated builds in
three pairs per browser, reversing the order in the middle pair. Every
drive matched all 900 rounded telemetry rows of its corresponding
baseline. Each cell gives the median of three runs before and after.
Peak wear is the single slowest damage update within a drive. Total spray
is the sum of all spray updates during the 30 simulated seconds.

| Browser | Peak wear (ms) | Total spray (ms) | p95 drive (ms) | p99 drive (ms) | Callbacks over 33.33 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chromium | 14.4 → 4.3 | 320.2 → 247.8 | 12.6 → 14.6 | 25.0 → 23.6 | 3 → 7 |
| WebKit | 9 → 5 | 339 → 280 | 13 → 14 | 23 → 24 | 4 → 4 |

The whole-frame results are mixed. Chromium had 1, 8 and 7 long callbacks
on the new build. WebKit had 5, 4 and 3. The worst new callbacks were
113.4 ms in Chromium and 99 ms in WebKit. The opening callback exceeded
budget on all 12 drives. Later outliers included terrain and physics work.
No paired drive had a wear update over 17 ms. Repeated separate batches
also showed wide variation, including one WebKit drive with 20 long
callbacks. These results support reductions in targeted work. They do
not establish a general frame-rate gain or resolve all launch hitches.

The 60.03 s Chromium heap study reached the same six sampled locations
with identical speeds. The prior and current builds retained 26.41 and
26.44 MiB of JS heap at the end, and 42.86 and 42.78 MiB of backing
storage respectively. The new heap was 26.46 MiB at 35 s. Both ended
with 22.45 MiB of scene attributes, 299 geometries, 179 materials and
311 listeners. The software GPU was skipped in this study. Some of these
diagnostics overlap and cannot be summed to estimate process memory.

## Landmark comparisons

```bash
python3 scripts/rally-study.py --mobile --mode 3 --quality auto --size 824x430 --dpr 1 \
  --region lahbab --sun sunset --script scripts/landmark-study.js \
  --shots survey,watchtower-25-all,watchtower-18-base,watchtower-50-roof \
  --render-on watchtower-25-all,watchtower-18-base,watchtower-50-roof --output out/check-post
python3 scripts/rally-study.py --mobile --mode 3 --region lahbab --quality auto \
  --script scripts/scenery-study.js --shots watchtower --webkit --offline --output out/check-hit
python3 scripts/rally-study.py --mobile --mode 3 --region liwa --quality auto \
  --script scripts/car-study.js --shots day,night,check --render-on day --output out/check-traffic
```

Repeat the survey in Liwa. It counts geometry arrays across all detail
levels. Material textures and renderer buffers are separate.

| Site | Triangles | Geometry (KiB) |
| --- | ---: | ---: |
| Previous generic tower | 21,346 | 1,265 |
| Liwa masonry | 20,764 | 650 |
| Lahbab reserve post | 4,954 | 245 |

Liwa keeps its traditional profile, raised shutter and crenellations.
Shared mortar seams soften the stone edges and two hidden courses were
removed. The reserve has a glazed observation deck, radio aerials, shaded
openings, enamel oryx plaque and recessed steps inside the collider.
The two existing solid cylinders and the discovery and save IDs are
unchanged. Neither tower switches to the other at a distance. Sharjah
retains its separate fort. Both towers use three projected volumes on
the existing sand atlas. The tests turn the sun through both directions
and below the horizon, checking the contact and direct shadow separately.

On WebKit offline the wagon approached the reserve at 102.5 km/h
and its centre stayed 7.4 m from the tower axis at closest approach.
Speed fell to 3.7 km/h in the impact zone. In Liwa the daytime moving
car test slowed the player from 136.7 to 62.6 km/h, and night traffic
from 135.5 to 3.8 km/h. The closest centre spacings were 5.09 and 7.85 m.

## Recovery and controls

```bash
python3 scripts/start-drive.py --tow
python3 scripts/start-drive.py --tow --webkit --offline
python3 scripts/endurance.py --webkit --continuous --tow --region liwa --mode 1 \
  --buffer 220 --play-seconds 10 --seconds 420 --quality auto --retained --output out/check-live
python3 scripts/rally-study.py --mobile --mode 4 --region fossilrock --webkit --arabic \
  --offline --reverse --lite --output out/check-rtl
python3 scripts/rally-study.py --mobile --mode 1 --region badayer --reverse --lite \
  --output out/check-pedals
```

- Both five-start matrices passed. They exercised Karak Rush delivery and
  Wadi, Trail Hunt, Free Roam and Dune Bash. The tests check the initial
  timer before terrain and scene work, animation on the next frame, paused
  time, repair and restored controls. In Dune Bash an injected bank of 480
  persisted in memory and local storage after a 720-point unfinished combo
  was cancelled. The timed modes retained elapsed time and banked progress.
- The Badayer live draw study ran in Chromium WebGPU and offline WebKit
  WebGL. For the second run, replace `--gpu --phone-profile` with
  `--webkit --offline`. Both engines consumed the update ranges of all
  22 edited position attributes. The test also checks a second spray
  upload because WebGL allocates a full buffer on first use and clears
  ranges only on subsequent updates. Both matched the pristine panels
  after the tow and accelerated to 26.87 km/h.
- A continuous Auto WebKit drive in Liwa submitted 227 frames in 30.22 s
  of wall time with a 220 × 115 drawing buffer. It ran 15.27 s of terrain
  time and required no reset. An injected 100% impact returned in 6 ms
  without submitting a scene. The next animation opportunity was 124 ms
  from impact. The tow rendered 45 frames including the repair phase,
  ended at 5,049 ms and the vehicle reached 150 km/h. Software rendering
  remains slow. This run checks sequencing and cannot rule out phone stalls.
- Holding Brake from forward travel and from rest engaged reverse on both
  English Chromium and Arabic offline WebKit. WebKit logged one cancelled
  local blob request during the Arabic run. The control assertions passed.
- The self-contained HTML in the verified ZIP matched the tested standalone
  file and the bundle manifest. Its SHA-256 was
  `aa9f7ffd14c13c747bab3583b4593840d33cea93bcc5483eb953d0bed4fb8924`.
