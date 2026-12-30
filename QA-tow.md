# Vehicle recovery

## What to watch

Start a drive, roll the vehicle or land hard, and watch the damage icon.
At 100% the game puts the five-second countdown on the impact frame.
It retains the last 3D image for that presentation. Terrain streaming and
scene submission resume on the next frame. The disabled car lifts, rights
itself and settles. The tow icon changes to a wrench at three seconds.
With reduced motion the camera stays steady and the progress bar advances.
Pause should hide the recovery notice and hold the countdown.

A completed tow leaves the car drivable with a green icon. The driver keeps
banked earnings, points and flags. A live order or unbanked combo is lost.
A timed event can still end during recovery. Retry must work at the buzzer.

## Reproduction

Run `npm run build` before `npm test`. Install Playwright with WebKit and
Chromium. Set `CHROME` if using another local Chromium binary.

```bash
python3 scripts/start-drive.py --tow
python3 scripts/start-drive.py --tow --offline --webkit
python3 scripts/endurance.py --webkit --continuous --tow --region liwa \
  --mode 1 --buffer 220 --play-seconds 8 --seconds 420 --quality auto --retained \
  --output out/tow/live
python3 scripts/rally-study.py --mobile --mode 1 --region liwa --lite --webkit \
  --script scripts/tow-impact-study.js --shots comparison --output out/tow/impact
python3 scripts/rally-study.py --mobile --mode 3 --side --region fossilrock \
  --lite --size 780x360 --webkit --arabic --script scripts/tow-return-study.js \
  --shots hit,mid,return --render-on mid --hud --output out/tow/hunt
```

The start tests advance a controlled game clock, including a two-second pause.
They instrument terrain and draw calls to check the first two presentations.
They also check the optional Extreme Mode path in Dune Bash and Free Roam.
The continuous run uses real browser callbacks and a small drawing buffer
for software rendering. It records impact callback cost, the time until the
next browser frame, visible recovery frames, release time and driving again.
The paired study alternates the two rendering paths in one session. It measures
work until the impact callback returns, including synchronous render work.
These observations cannot measure when pixels reach a physical display.

## Checkpoint cost

In a 780 × 360 Arabic WebKit run at Fossil Rock the selected flag was 560 m
away. Before terrain preparation the return frame needed all 585 rows of
nine 65 × 65 heightfields. After preparation the same nine colliders were
created with zero outstanding rows. This removes 38,025 height samples from
that frame. Partial grids are safe if the phone renders too few frames to
finish the work. The game spends up to ten rows per frame on preparation and
checks a 1.3 ms time budget after each row. It creates no speculative physics
objects or GPU buffers.

## Impact cost and limitations

In one heavily loaded Linux WebKit software rendering session, the Liwa
wagon impact callback took 675, 1031 and 1178 ms with the scene submitted
in the same turn. With the early return it took 54, 54 and 13 ms. All six
recoveries finished. The times include software graphics overhead and CPU
contention. The meaningful regression check is zero scene submissions on
the impact callback and a new 3D frame on the following callback. A phone
can still stall before damage detection or during a later frame.

A separate comparison against `ff164aa` on the mobile wagon exercised seven
successive combinations of suspension, engine and body damage, then a full
repair. Position data matched after each step across 33 meshes. Buffer
version changes fell from 184 to 113. Position arrays marked for upload
totalled 6,269,592 bytes versus 6,603,168 bytes previously. These are CPU
array sizes. Actual GPU transfers depend on the driver and renderer.
