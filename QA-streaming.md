# Mobile terrain streaming

The comparison build is `5c9edf1`. These tests use the local web release in
Linux Playwright with software graphics. The Chromium and WebKit drivers
emulate touch devices. They cannot establish iOS display latency, GPU memory
pressure, thermals or physical frame rates.

## Reproduce

Run `npm run build` and then `npm test`. Set `CHROME` to the local Chromium
binary if needed. Use separate output directories and run one browser at
a time. To check a frozen earlier web build, add `--root` with its location.
Keep the test scripts the same across builds.

```bash
python3 scripts/rally-study.py --mobile --cold --mode 1 --region liwa \
  --script scripts/stream-study.js --shots cycle --capture --hud --output out/check/cycle
python3 scripts/rally-study.py --mobile --cold --mode 1 --region liwa \
  --script scripts/stream-study.js --shots coarse --webkit --output out/check/coarse
python3 scripts/endurance.py --mode 1 --region liwa --quality auto --retained \
  --heap-series --seconds 60 --output out/check/memory
```

The driving comparison starts with an unsettled car. Each run advances
30 seconds from the first player frame with a moving sun. The script times
game callbacks with drawing suppressed, then optionally captures a real
frame. The six values for each timing series are first, p95, p99, maximum,
total milliseconds and count over 33.33 ms. Only the WebKit stress case
substitutes a coarse clock for the speculative tile budget. It advances
one millisecond per query. Timing still uses the browser clock.

## Correctness

- At 142.56 km/h and 24 Hz, all 72 incoming collision grids across the
  four cardinal directions matched full height samples. Preparation never
  exceeded eight rows per tick. A tow keeps its own ten-row limit.
- In 380 synthetic terrain changes the partial skyline visited 949,123 of
  6,225,920 cells. The ground mask and floating-point shadow heights for
  airborne sand matched the full sweep exactly at each tested sun direction.
  Movement of the atlas, a new light direction or many simultaneous tile
  changes trigger a complete projection.
- The minimap test checks the initial draw before driving, a four-tick
  crossing with the old image still anchored in world coordinates and
  immediate replacement on a long warp. The horizon test starts 3 km from
  the camera's initial origin and checks that early tiles follow the car.
- The portrait Chromium comparison at 390 × 844 showed distinct damage
  and score rows, a visible player marker and separated touch controls.
  On the final driving frame the mean absolute differences in the saved
  scene JPEG channels were 0.18, 0.13 and 0.09 out of 255.

## Thirty-second drives in Liwa

Medians of three launches per build and browser, one browser at a time.
Each row compares the frozen web build with the final local build.
Callbacks include simulation, updates and minimap work. Display and
presentation time are excluded. The two scripts use different physics
input rates and should only be compared within their own rows.

| Mobile test | First frame (ms) | p95 (ms) | p99 (ms) | Frames over 33.33 ms | Max (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chromium, 900 frames | 86.7 → 52.0 | 15.4 → 14.4 | 33.1 → 26.6 | 8 → 5 | 86.7 → 108.7 |
| WebKit stress, 720 frames | 144 → 61 | 28 → 16 | 61 → 32 | 22 → 7 | 144 → 61 |

- The 938.24 m Chromium and 974.87 m WebKit trajectories matched their
  earlier recordings throughout. This includes wheel contacts, slip,
  speed, position, jump and drift records at the script's precision.
- WebKit previously needed 1,429 rows of height samples at the instant
  of collision grid creation, across all 24 incoming grids per drive.
  The new code completed every grid in advance. Chromium had 0, 3 and
  4 rows outstanding across its three reference drives and zero in all
  three new drives. Early preparation adds some cache pressure. The
  median peak of the measured terrain arrays increased by 70,646 bytes
  in Chromium and 19,946 in WebKit. Separately the ambient light buffer
  shrank by 65,536 bytes.
- A cold Chromium trace reached five updates of the distant terrain
  before the first player frame, up from one in the earlier prototype.
  This varies with browser scheduling. The first mobile frame no longer
  reprojects the starting shadow map. Median first lighting work fell
  from 21 to 1.1 ms in Chromium and from 38 to 1 ms in the WebKit test.
- Host load varies. The worst new Chromium frame was 125.7 ms. Its median
  total CPU time for a drive rose from 5.47 to 5.58 seconds. The earlier
  prototype without early horizon work had 11 long Chromium frames at
  the median. A separate experiment that waited for every scenery job
  to finish before priming the light grid missed the available idle
  time and was dropped. The results still leave intermittent stalls.
- As a check on variance, one later rerun of the frozen reference measured
  23 long frames on Chromium and 73 on WebKit under heavier host load.
  These extra runs are separate from the table. The reliable changes are
  the number of samples left at each crossing and the work removed from
  the first player frame. Phone timings need hardware testing.

## Memory and recovery

The scripted Chromium Auto check now counts actual terrain time. Previously,
a tow caused a failed duration check at 55.03 seconds and the test driver
could teleport the disabled car after three seconds. It now leaves the
vehicle alone during a tow and drives the missing seconds at the end.

At 60.02 s the two builds finished at the same position and speed without
a scripted reposition. Both had 185 scene materials, 311 event listeners
and 22.12 MiB of scene attribute buffers. Attribute storage peaked at
22.92 MiB on both. Retained JS heap after GC grew from 22.11 MiB at 10 s
to 26.35 MiB at the end, compared with 22.05 to 26.21 MiB previously.
Backing storage finished at 41.58 MiB, previously 41.59 MiB. The run
includes building tyre history. A minute cannot rule out a longer leak.

```bash
python3 scripts/endurance.py --webkit --continuous --tow --region liwa \
  --mode 1 --buffer 220 --play-seconds 10 --seconds 420 --quality auto \
  --retained --output out/check/live
python3 scripts/start-drive.py --tow --offline --webkit
python3 scripts/start-drive.py --tow
python3 scripts/rally-study.py --mobile --mode 4 --region fossilrock \
  --webkit --arabic --offline --reverse --lite --output out/check/reverse
```

Continuous WebKit with Auto quality and a 220 × 115 drawing buffer ran
12.52 game seconds in 40.57 seconds of wall time after warmup. It submitted
176 scene frames and finished at 132 km/h with no resets. Injecting fatal
damage led to a 7 ms impact callback with no blocking scene submission.
The next animation callback occurred 186 ms after impact. The timer and
repair HUD were active, 27 scene frames rendered during recovery and the
car was released after 5,002 ms. Physical time to display remains unknown.
The standalone Arabic WebKit input test held Brake from forward travel
through a stop into reverse and checked that releasing the button cleared
reverse. WebKit logged cancellation of a local blob request during this
test. The assertions and page error check passed.

Chromium web and WebKit offline passed the five controlled starts and tow
checks with alternating language, including Karak Rush, Wadi, Trail Hunt,
Free Roam and Dune Bash. The harness checked pause, repair, driving again,
the optional Extreme switch, banked earnings, order or combo loss and retry.
The offline test opened the standalone HTML file and blocked external HTTP
requests. Build and test both passed. The pinned base matched `584a126`.

A landscape Chromium WebGPU check ran the wagon on Fossil Rock with a
448 × 215 software buffer in an 812 × 390 touch viewport. At 76 km/h the
turn capture showed tracks and spray, the player marker and separate
damage, score and tip rows. Reproduce with the following commands.

```bash
python3 scripts/rally-study.py --mobile --mode 1 --size 812x390 --region fossilrock \
  --quality auto --phone-profile --gpu --lite --hud --capture --shots start,rush,bend \
  --output out/check/landscape
python3 scripts/rally-study.py --mobile --mode 1 --region badayer --reverse \
  --lite --output out/check/chrome-reverse
python3 scripts/endurance.py --webkit --continuous --drifts --tap-reset \
  --region lahbab --mode 1 --buffer 240 --play-seconds 32 --seconds 600 \
  --quality auto --retained --textures --output out/check/drive
```

The Chromium touch test in Al Badayer passed the same Brake and reverse
checks. The continuous WebKit drift run in Lahbab reached 36 game seconds
in 84.09 seconds after warmup. It recorded 431 draws, five slide inputs,
26.58 seconds in motion and 68 km/h at the end. The scripted driver got
pinned near (−24, −628). The test tapped the game's highlighted Reset once
and drove on. All eight samples had 176 materials. Scene attributes ranged
from 22.53 to 22.80 MiB and explicit texture allocations peaked at 14.76
MiB. These are partial resource counts for a 240 × 125 drawing buffer.

The 22,772,309-byte ZIP passed CRC verification. Its embedded HTML matched
the tested standalone file and the release manifest. The HTML SHA-256 is
`4d19da634d48002e787e96e1d0cb4e294575efccbbf30d5b97051597e9f1476b`.
