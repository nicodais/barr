# Mobile starts, rock contacts and ghaf trees

The comparison uses a frozen web build of `839f662` and a candidate built
from the same pinned base. Tests ran serially on Linux with Playwright,
mobile touch viewports and software graphics. WebKit and Chromium here
cannot establish iPhone Safari or Android Chrome frame rates, process
memory, thermal behaviour or touch latency.

## Opening terrain

The first lighting pass covers a 1,024 m square. The mobile horizon now
prioritises gaps in that square around the actual start, even before the
chase camera is ready. Under each of two existing asset waits and on both
sides of the loading paint, it checks a 10 ms budget between batches. A
batch stops after eight cells, when it runs out of priority cells or after
about 3 ms of work. A slow cell can exceed the budget. Unfinished cells
return to the normal streaming queue. There is no new timer or extra
simulation tick.

The cold lighting probe used the first 300 simulation callbacks at 30 Hz.
It counted unique visible terrain cells in the opening shadow window and
recorded texture revisions around the rig update. That update includes
other lighting and reflection work. These are single paired samples.
The repeatable version in `scripts/skyline-study.js` covers the first
120 callbacks, including all the early rebuilds below.

| Start | Ready cells out of 64 | Rebuild frames before frame 30, old → new | First rig update with a rebuild, ms |
| --- | --- | --- | --- |
| Fossil Rock, Chromium | 38 → 64 | 8, 17, 26 → none | 70.7 → 19.6 |
| Fossil Rock, WebKit | 33 → 64 | 8, 17, 26 → none | 49 → 8 |
| Liwa, Chromium | 46 → 64 | 8, 17 → none | 58.3 → 14.7 |
| Liwa, WebKit | 40 → 64 | 8, 17 → none | 25 → 10 |

The first rebuild moved to frame 35 in Fossil Rock and 31 in Liwa when
driving tiles changed. This does not guarantee a complete starting grid
on every phone or a shorter download. A prototype using queued messages
still left 21 cells unfinished in WebKit, where the next callback could
arrive 88 ms later.

## Rock contacts

All sampled convex hulls retain their world-space footprints. Mobile now
starts with only the hulls within 184 m. On approach, the game prepares
at most one inactive hull per short update within 200 m. A move of 16 m
refreshes the active set. The 144 m approach and 184 m exit thresholds
keep at least 128 m of coverage. A warp installs missing nearby hulls
immediately. Installed handles stay with the region until teardown, so
visiting every rock can still reach the original allocation count.

| Free Roam | Defined rocks | Installed at spawn | Installed after warp, return and drive | Most enabled |
| --- | ---: | ---: | ---: | ---: |
| Fossil Rock | 216 | 7 | 17 | 8 |
| Liwa | 225 | 0 | 8 | 8 |
| Badayer | 241 | 10 | 14 | 11 |
| Lahbab | 213 | 0 | 22 | 22 |

Chromium web and WebKit offline agreed on these counts in the collision
pass. Both repeated Fossil Rock after the other regions. Each made 240
checks, including 45 nine-frame driving intervals per visit. No missing
nearby rock vertices, disabled landmark handles or stale hulls from a
previous region were detected. The Rapier test also casts a ray against
a long ledge immediately after moving the car, before another physics
step. Separate tests cover the preload limit and abandoning queued work
when a field is replaced.

## Ghaf trees

Mobile trees use continuous tapered rings along the trunk and main forks.
The root flare follows the same two-metre triangular ground surface as the
tyres. The lowest ring is buried 30 cm. The foliage keeps its central rib
and individual sprays up close. A second index range flattens each spray
to a quad when the fold becomes too small to resolve. The smallest leaf
mip averages 41.2% opacity, below the old 46% cutoff. A 40% cutoff keeps
the crown visible. The solid trunk contact and the eleven projected
shadow volumes are unchanged.

| Mobile ghaf | Previous | Current |
| --- | ---: | ---: |
| Geometry arrays, KiB | 788 | 733 |
| Near triangles submitted | 18,520 | 18,472 |
| Distant triangles submitted | 18,520 | 7,672 |
| Meshes | 2 | 2 |

Counts include the positions, packed attributes and indices. The survey
counts 22,072 stored faces across both index ranges. Only one leaf range
draws at a time. In-game captures in Liwa on WebGL and Lahbab on WebGPU
covered the roots, canopy and silhouettes at 5, 16, 100 and 225 m. The
Liwa comparison exposed the old cut ends at the base and the disappearing
distant canopy. Tests check shared vertices on every interior trunk ring,
root burial, UV precision, mip coverage, distance thresholds and reversal.

## Thirty-second driving comparisons

In each engine the same mobile wagon started cold at Fossil Rock. Three
drives per build alternated release order. Each used 900 callbacks and
included three landings, 59 high-slip samples and 788 visible sand-spray
frames. All twelve trajectory files matched byte for byte, including
position, slip, velocity, marks and jumps at the harness's precision.
The benchmark suppresses GPU draws and measures simulation, lighting,
streaming, UI and effect submission on the JavaScript thread.

| Engine | Median of three drives | Previous | Current |
| --- | --- | ---: | ---: |
| Chromium | Callbacks over 33⅓ ms | 23 | 10 |
| Chromium | 95th percentile, ms | 23.6 | 20.7 |
| Chromium | 99th percentile, ms | 47.9 | 34.6 |
| Chromium | Slowest lighting update, ms | 48.5 | 23.4 |
| Chromium | First callback, ms | 74.4 | 103.4 |
| WebKit | Callbacks over 33⅓ ms | 14 | 11 |
| WebKit | 95th percentile, ms | 21 | 21 |
| WebKit | 99th percentile, ms | 43 | 37 |
| WebKit | Slowest lighting update, ms | 41 | 26 |
| WebKit | First callback, ms | 99 | 92 |

Individual long-frame counts were 23, 20, 34 then 6, 13, 10 in Chromium
and 14, 24, 9 then 10, 11, 14 in WebKit. The worst individual current
first callback took 177 ms in Chromium, including a 69.4 ms first physics
step. WebKit reached 170 ms. Both browsers still hit a cold-start hitch.
The smaller collider count did not reliably accelerate the first step.
The game still uses one simulation clock and never advances a hidden
physics step to warm up. Timings vary on this shared software runner.

## Memory and longer drives

A separate 60.03 s Chromium endurance comparison used six controlled
garbage collections, including a recovery and resumption. Both runs
reached the same positions at each checkpoint. The latest drive used
23.58 MiB of collected JS heap at 10 s, 26.46 MiB at 35 s and 26.44 MiB
at the end. The previous ending value was 26.42 MiB. Backing storage
finished at 42.75 MiB versus 42.78 MiB. Geometry attribute storage ended
at 22.39 MiB versus 22.45 MiB. The 179 materials, 33 textures and 311
listeners stayed constant. Some memory estimates overlap. This sample
cannot rule out longer-term growth or tab eviction.

The endurance run had a 167.1 ms worst callback in the first 10 s versus
104 ms before. The interval ending at 35.03 s included a 120.1 ms peak
and a 69.8 ms peak in draw preparation. The final interval had a 13.7 ms
95th percentile and a 71.4 ms peak including terrain streaming in the
profile. These are additional reasons to retain cold start, rendering and
terrain crossings in future on-device profiles.

## Recovery and controls

Chromium web and WebKit offline passed the race-first and vehicle menus
and all five tow scenarios covering both Karak routes, Trail Hunt, Free
Roam and Dune Bash. The tests check the visible countdown before another
scene draw, movement through tow and repair, pausing, input after recovery
and the saved 480-point Dune Bash score after losing a 720-point chain.
Held brake stopped forward motion and selected reverse from rest and
after driving in Badayer on Chromium and in the offline Arabic Fossil Rock
test on WebKit.

Continuous WebGL tests used a 220 × 115 software drawing buffer to
exercise the actual frame scheduler and presentation path. They include
the real storage and game loops. The harness triggered full damage and
checked the timer, visible car, repair transition and restored controls.

| Engine and region | Scene draws | Impact callback, ms | Next animation callback, ms | Recovery draws | Recovery, s | Final km/h |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Chromium, Fossil Rock | 128 | 3.3 | 49.8 | 8 | 5.150 | 109 |
| WebKit, Liwa | 164 | 12 | 347 | 26 | 5.035 | 139 |

Neither impact callback submitted a scene draw before setting the HUD.
The next animation callback is a rendering opportunity. It gives no
physical measurement of when the countdown became visible. Slow software
rendering is apparent in the 347 ms WebKit gap and the eight Chromium
recovery draws. Both runs repaired to 100% health and exceeded 10 km/h
afterwards. Separate portrait Chromium WebGL and landscape WebGPU captures
showed the score and damage indicator on separate rows.

## Additional contact checks

The initial combined landmark trial exposed a harness fault. Its instant
29 m/s launch counted as a collision, and damage carried into the next
test. The corrected trial waits for any tow, repairs between independent
trials and seeds the previous velocity to match the injected launch.
Damage during each approach and collision remains active.

| Site | Entry speed, km/h | Minimum in impact zone, km/h | Damage |
| --- | ---: | ---: | ---: |
| Lahbab ghaf, Chromium | 96.1 | 4.2 | 52% |
| Lahbab reserve post, Chromium | 102.5 | 3.7 | 55% |
| Lahbab camel track, Chromium | 98.6 | 83.9 | 0% |
| Liwa tower, WebKit offline | 103.2 | 3.7 | 55% |
| Liwa camel track, WebKit offline | 101.2 | 92.2 | 0% |

The wagon's centre came within 2.35 m of the trunk axis along the
approach without crossing it. Additional cold runs in Badayer and Lahbab
started with 64 of 64 lighting cells in both engines. Normal lighting
updates resumed at frames 17 and 27 respectively.

## Reproduction

Use `npm run build` before `npm test`, an installed Playwright WebKit
and a Chromium executable in `CHROME`. Specify a different output folder
for each run. For web comparisons use `--root` with a frozen copy of
the previous release and the same study scripts. Repeat the web probes
with `--webkit` to switch engines.

```bash
python3 scripts/rally-study.py --mobile --mode 1 --region fossilrock --quality auto --cold \
  --script scripts/skyline-study.js --shots run --output out/check-light
python3 scripts/rally-study.py --mobile --mode 1 --region fossilrock --quality auto --cold \
  --script scripts/contact-study.js --shots study --output out/check-drive
python3 scripts/rally-study.py --mobile --mode 3 --region fossilrock --quality auto \
  --script scripts/rock-activity-study.js --shots fossilrock,liwa,badayer,lahbab,fossilrock --output out/check-rocks
python3 scripts/rally-study.py --mobile --mode 3 --region lahbab --quality auto \
  --script scripts/scenery-study.js --shots ghaf,watchtower,cameltrack --output out/check-contacts
python3 scripts/rally-study.py --mobile --mode 3 --quality auto --size 824x430 --dpr 1 --region liwa \
  --sun sunset --script scripts/landmark-study.js --shots survey,ghaf-31-roots,ghaf-26,ghaf-31-approach,ghaf-31-skyline \
  --render-on ghaf-31-roots,ghaf-26,ghaf-31-approach,ghaf-31-skyline --output out/check-ghaf
python3 scripts/endurance.py --quality auto --region fossilrock --mode 1 --seconds 60 \
  --retained --heap-series --output out/check-storage
python3 scripts/endurance.py --continuous --tow --region fossilrock --mode 1 --buffer 220 \
  --play-seconds 10 --seconds 420 --quality auto --retained --output out/check-live
python3 scripts/endurance.py --webkit --continuous --tow --region liwa --mode 1 --buffer 220 \
  --play-seconds 10 --seconds 420 --quality auto --retained --output out/check-live-wk
python3 scripts/rally-study.py --mobile --mode 4 --region fossilrock --webkit --arabic \
  --offline --reverse --lite --output out/check-reverse
python3 scripts/rally-study.py --mobile --mode 1 --region badayer --reverse --lite --output out/check-brake
python3 scripts/start-drive.py --tow --webkit --offline
python3 scripts/start-drive.py --tow
```

The offline archive contains one HTML file. The extracted bytes matched
the local file used for the offline tow tests and the bundle manifest.
Its SHA-256 is
`172461c6e7c747bf45c87b817cb7e5e52febc43a59db25dd033f4d0bc9103867`.
