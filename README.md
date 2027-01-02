# Shamal — Dune Bash 0.36

Deliver karak, hunt for flags, explore desert landmarks and link tricks across the dunes. The web build uses Three.js r183.2 for WebGPU and retains the pinned WebGL 2 fallback. An offline edition and a Windows preview share the same game.

## Build and run

Use Node.js 20 or later, npm and Python 3. From the repository root, run

```sh
npm ci
npm run build
npm test
npm run preview
```

Open [localhost:5173](http://localhost:5173/). For a shorter build-and-serve command, use `npm run dev`. Restart it after editing source files. WebGPU requires a secure context such as localhost or HTTPS.

* `npm run build` runs the full release build. It creates the web game, driver log, download page and offline ZIP in `dist/`, plus the standalone `out/Shamal-Dune-Bash.html`.
* `npm test` runs the physics and game tests and checks that the offline game reconstructed from the manifest matches both downloads. Run it after building.
* [Windows packaging](pc/README.md) uses the same HTML file and requires Go. The browser build does not need Go.

## Project layout

The gameplay and renderer changes for this edition are in `src/`. The pinned Desert Tour 0.7 runtime, Rapier simulation, original assets and checksums are in `base/`. The adapter in `scripts/build.mjs` verifies the base and requires each runtime edit to match exactly once. This checkout includes all required build inputs. The previous TypeScript implementation is available in [the last commit before the rewrite](https://github.com/nicodais/barr/tree/c8c598651192646fb2366923850a9c82d2f5ef45).

Vercel runs `npm run build` and serves `dist/` from the domain root. The public site keeps its app icons, [share cover](docs/share-cover.md) and production-only Vercel Web Analytics. The standalone game runs without a server.

## Expanded deserts

Liwa, Al Badayer, Lahbab and Fossil Rock each cover 3.6 × 3.6 km. In Free Roam and Dune Bash, drive out from the centre and follow the gold mountain symbols on the minimap to the outer ridges. The orange line marks the edge of the playable desert. Mleiha deliveries and Wadi Sabr retain their course boundaries.

The [gameplay guide](docs/gameplay.md) explains how to use the simulation modules without a renderer and how to verify streamed ground against the vehicle physics.

## Desert scenery in 0.36

Twelve landmarks have new models. Look for the woven Karak stall in Liwa, the date palms and irrigation channel at the oasis, and the fossil outcrops and stone tomb in Fossil Rock. Windward slopes hold sharper ripples, while the sand on the steep lee faces is smoother. Morning and evening light separate the dune ridges from the hollows.

On phones, nearby stones and distant gravel use separate levels of detail. Repeated discoveries share their geometry and the game sends only the visible portions of instance buffers to the graphics processor. See [rendering and gameplay checks](QA-0.36.md) for the comparison with 0.35.

## Starting a drive

Choose a mode, then a vehicle, then the drive settings. Back, Escape and controller B return to the last selection. The same four choices appear in **Series**. The game bundle loads after vehicle selection. The offline HTML uses the same menus.

| Mode | How to play | Link |
| --- | --- | --- |
| Karak Rush | Deliver orders in Mleiha, or choose Classic to carry your tea across a desert or through Wadi Sabr. | `?mode=karak` |
| Trail Hunt | Find six flags in any order. Aim for the centre to earn time. | `?mode=hunt` |
| Free Roam | Explore at your own pace. Visit 1, 3 or 6 landmarks in a single desert for medals. | `?mode=roam` |
| Dune Bash | Chain drifts, jumps and other moves. Complete 1, 2 or 4 goals in one desert for medals. | `?mode=bash` |

Each mode has three medals. Workshop liveries unlock at 3, 6, 9 and 12 medals. Profiles retain previously unlocked liveries and archived event records. Only active modes contribute to the Series total. Workshop upgrades apply in Free Roam and Dune Bash.

Use `python3 scripts/series-menu.py` for keyboard and controller input, `python3 scripts/events.py` for layout checks and `python3 scripts/start-drive.py` for all four starts and both Karak variants. Each accepts `--offline`. Use `python3 scripts/guide.py` to check the driver log and links. Set `CHROME` to your Chromium binary.

### Vehicle damage

In standard driving, soft landings and light bumps leave the car undamaged. Landing speed is measured into the slope, so matching the downhill angle helps. If a hit tips the car over within 0.55 seconds, only the worse impact counts. Karak can still spill on a bump that the suspension absorbs.

The car icon changes from green through amber to red. Its percentage combines engine, body and suspension damage. At 100% the car stays in view through a five-second recovery. A tow icon changes to a wrench for the last three seconds. The progress bar shows when you can drive again. Reduced motion keeps the camera steady. Event clocks keep running during recovery. You keep banked points, earnings and collected flags. You lose your active combo or delivery. Trail Hunt returns you to your last flag without a manual reset penalty. A shift or Classic run can time out during repairs. See the [recovery tests](QA-tow.md) for pause, rollover and checkpoint checks.

## Earlier releases

The version notes below describe earlier builds. Retired modes and their original QA commands are included for historical reference. The table above lists every current mode.

## Graphics memory in 0.33

Open [low-memory mode](https://shamal.app/?graphics=safe) if the browser closes the game or reports a graphics error. It starts WebGL 2 with Low quality, compact textures and no dynamic shadow maps, even with a saved Ultra preference. Return to the normal URL to use your previous settings. For the standalone file, append `#safe` to the file URL.

Auto starts on Medium or Low, with Ultra still available on capable desktops. The game sizes its 3D buffers independently of the HUD, reuses surface textures and reconstructs edges in the existing lens pass. On WebGPU the lens also handles the final colour transform. See [graphics tests](QA-0.33.md) for memory estimates, recovery checks and hardware limitations.

## Car contact in 0.32

Select Gate Sprint and enable **Race medal rivals**. The pickup, wagon and buggy can block your line, trade paint or push you wide. The translucent personal-best car remains a timing reference when the rivals are off. Day and night traffic also have solid bodies in normal driving. No multiplayer connection is required.

The physics loop uses the same timed samples as the visible opponents. Each nearby rival has a rounded, banked Rapier shape. Its movement follows the recorded line with a short, damped displacement after contact. The existing time targets and finish rules are unchanged. A reset clears the active bodies before reseating them, and a 24-second circular buffer stores contact offsets for instant replay. See [the contact tests](QA-0.32.md).

## Scenery contacts in 0.31

Solid landmarks, mature tree trunks, large boulders, traffic and parked trucks can stop the car. The Canyon uses the actual faces of its cliffs. Derby barriers keep their original contact surfaces. Medal rivals have physical contact in 0.32. Extreme mode keeps its vehicle damage rules.

Brush, grass, loose stones, stakes and small props take a little speed off once on contact. A whole cluster can take at most 6% up front and the available penalty then refills by five percentage points per second. Crawling below 5.4 km/h is unaffected. The response keeps the direction of a slide and the vertical velocity of the car. Soft objects stay out of the tyre raycasts. A foliage rustle or a muted knock uses the existing effects mix.

The rock threshold is a gameplay choice. A solid rock must span at least 1.9 m and stand at least 0.97 m above its base in the sand. The streaming layer builds a hull from the seated scan only in the nine cells nearest the car and retires it when the car moves on. See [the test notes](QA-0.31.md).

## Driving in 0.30

Choose **Expeditions**, select a vehicle and pick a route. **E** or controller **Y** opens Workshop. Navigate the tabs with the arrow keys or D-pad. Confirm with Enter or A. B closes the panel. Pick a course and drive between the flags. Reset carries a three-second penalty once a run starts. The game also returns the car to the route after a missed gate, a sustained stall or going out of bounds.

| Event | Driver's objective |
| --- | --- |
| Moreeb Dune | Build speed before the 219 m ascent. |
| Empty Quarter | Coast on descents and refuel at every third gate. |
| Desert Festival | Use airtime and sideways slides to deduct up to ten seconds. |
| The Canyon | Slow down before the tight turns and use the banking. |
| Storm Chaser | Stay ahead as the dust front accelerates. |

These are fictional tracks inspired by the region. The course survey sets the heightfield, terrain rendering, checkpoint locations and reset transforms. Level 2 unlocks mirrored Pro variants with tighter flags. The weekly event rotates on Mondays at midnight in Dubai. All records and credits stay in the current browser profile. No server account, cross-device synchronisation or online leaderboard is required. Share a result with a code or the system share sheet.

The workshop starts with a wagon and 450 credits. Earn more by covering distance on the ground, drifting and finishing expeditions. Loaners stay in the garage. Ownership unlocks two stages of engine, damping and tyre upgrades. Wagon and pickup liveries and plates are set in the workshop. Choose rims in the garage. Gate Sprint, standard timed circuits, Karak and weekly runs use the base tune. The dedicated hill climb has extra climbing torque.

**Karak Rush** starts with a 60-second delivery shift in Mleiha. Choose **Classic** for the original distance and balance challenge. A turn, landing or sudden change in speed moves the liquid. Build a multiplier up to 4× by running close to the rim. Straighten and back off to secure points before a spill. The Daily Cup fixes the terrain, start, lighting, wagon and pressure for that day. At the results screen use **Story clip** in a browser with a supported video encoder. It records a silent vertical excerpt of the replay on demand and offers download or sharing. Image cards work independently of video support.

Press **V** or use the pause menu to cycle views. Cockpit adds a moving wheel and dashboard to enclosed vehicles. Bikes and buggies keep the open onboard view. On desktop, the optional Ultra setting increases shadow detail, scenery density and draw distance. Keep Auto on phones. The Windows x64 preview embeds the offline game in WebView2. See `pc/README.md` for build and Steamworks integration notes.

### Implementation and testing

* `src/dig.js` and `src/soil.js` use four contact patches, transient load, velocity and inflation pressure to change penetration and drag. Sand pockets map to the sorting function in `src/surfaces.js`. The pressure calculation is a reduced-order model. The numbers are simulation outputs.
* `src/expedition-art*.js` build five sets of scenery. Shared assemblies are batched and streamed by course distance. `src/cabin.js` creates the cabin once on first use.
* `assets/field/audio-credits.md` lists the CC0 recording sources and synthesis details. A commercial release should review the underlying game's assets, including existing music and marks, separately.
* `scripts/test-expedition.mjs`, `scripts/test-dig.mjs`, `scripts/expedition-art-test.mjs` and `scripts/audio-test.mjs` run with the existing regression suite. `QA-0.30.md` gives the browser test commands and remaining hardware checks.

## Driving in 0.22

* **Dune Bash**. Turn across the face of a soft dune, hold Slide briefly, then carry the throttle as the rear swings out. The outside tyre builds a ridge on its leading edge. The ridge resists the slide and spills away as the car straightens. Braking hard can lock a tyre and push a mound ahead of it. Launch off a crest and look back for grains falling into the ruts.
* **Reset**. If you are pinned against an obstacle, hold Drive for a moment. When Reset turns gold, tap it to return to a recent clear stretch facing back along your tracks. On a keyboard, press R. This extra recovery option only applies to Dune Bash and Free Roam.
* **Gate Sprint**. Choose Gate Sprint and look for **Race medal rivals** on the start screen. The pickup runs at the bronze pace, the wagon at silver and the buggy at gold. The three cars run on recorded lines at medal pace and can collide with you. Allow space to pass, especially when the line narrows. Contact can move a rival briefly, and the original medal times stay fixed. Your position comes from course progress and the finish clock. Turn the rivals off for a solo sprint against your own ghost. The preference stays on this device.
* **Night**. Select the fifth time of day on the event screen. The night sky loads on demand. Watch the beams shorten as you approach the back of a dune. Other cars cast light on the sand. A brake light can tint the dust behind you.
* **Film**. Pause after a slide or jump, choose Instant replay and tap the camera name to cycle views. Film looks for a trackside vantage point with a clear view of a strong turn, flight or landing. It uses a following shot on short or obstructed runs. Replays lasting at least 5.25 seconds start in Film unless reduced motion is enabled. You can switch to Wheel, Chase, Side, Aerial or Onboard at any time during playback. **Wheel** follows a loaded rear tyre. Sink is the depth in the contact simulation. Pause on a moment, tap 1× once or twice, and press **Clip** to save the highlighted four or two seconds in slow motion. At normal speed the entire replay is saved. Browser support for capture and sharing varies.

### Implementation notes

* `src/rotation.js` integrates tread speed and braking independently per tyre. `src/tread-fill.js` balances sand pickup, rotation and ejection from the tread. The full wheel and its smaller mesh both use a baked mask to separate lug faces from grooves. `src/berm.js` stores the cross-sectional area carried beside each tyre, limits the reaction to the available load and drops the previous shoulder when slip reverses. `src/slump.js` moves loose material downhill after disturbance on steep grades. This is a bounded real-time approximation of granular sand. The response depends on surface softness, load, pressure and slope.
* `src/plume.js` projects airborne density into the free channels of the existing body shadow map. `src/cut-light.js` traces the local sunward slope across the fresh tread tile. The same expressions run on WebGPU and WebGL. `src/contours.js` estimates subpixel coverage using linear light with compressed luminance weights, without a second colour buffer.
* `src/cut-log.js` retains 288 fixed-time steps, each with at most four wheel sweeps. `src/replay-cuts.js` temporarily gives the existing patch separate texture bytes. Rewinding rebuilds fresh ruts in chronological order. The recorded interval excludes older surface edits. Airborne particles are reconstructed from wheel contacts and telemetry. Closing a replay restores the original texture arrays, terrain coordinates and live vehicle state.
* To regenerate the procedural ripple and sky textures, run `python3 scripts/bedforms.py` and `python3 scripts/starlight.py` with NumPy, SciPy and FFmpeg available. The prepared maps are included. See `scripts/rival-models.py` for the Blender workflow for the three lightweight rivals.

### Checking this release

Run the browser checks from the project directory with Python Playwright installed and `CHROME` set to the local Chromium executable. The harness serves local files in an offline browser context. Rebuilding or playing normally requires none of these QA tools.

* `python3 scripts/rally-study.py --mode 3 --region lahbab --mobile --car wagon --script scripts/ridge-study.js --shots foot,approach,rise,shoulder,flags,descent --capture --hud --output out/ridge` drives towards the summit from 295 m away on full throttle. It checks the climb, body roll and crossing of the ridge. Add `--webkit` for WebKit or `--gpu --offline` for the standalone game in Chromium.
* `python3 scripts/endurance.py --continuous --play-seconds 65 --seconds 1170 --mode 3 --region lahbab --drifts --rotate 90 --buffer 288 --retained --textures --quality auto --output out/continuous` runs until the game clock advances at least 65 seconds. The larger limit gives slow software renderers time to reach that target. Each sample reports elapsed wall time, game time and frames drawn separately.
* `python3 scripts/medal-runs.py` drives twelve routes and checks the packed trajectories against the shipped files. Review any differences after changing vehicle physics. The optional `--update` writes the four replacement race assets. Rebuild after using it.
* `python3 scripts/rally-study.py --mobile --gpu --size 390x844 --script scripts/film-study.js --shots start,0,500,873,500-rewind,500-switch,end --capture --hud --arabic --output out/portrait` checks the Arabic replay HUD, camera selection, deterministic scrubbing and return to the live vehicle.
* `python3 scripts/rally-study.py --mobile --gpu --touchcycles --size 824x391 --dpr 2.5 --quality auto --output out/pedals` tests a two-thumb slide and 400 changes between Drive and Slide. It checks the handbrake on the first input poll after each pointer event. Physics advances during the slide, then stays at a fixed speed during rapid pedal changes.
* `python3 scripts/rally-study.py --mobile --mode 3 --region liwa --touchcycles --output out/free-pedals` runs the same input checks in Free Roam. The Liwa wagon gets a longer approach and a longer slide to account for its gentler acceleration and lower slip angle.
* `python3 scripts/rally-study.py --mobile --mode 3 --region liwa --size 784x432 --script scripts/garden-study.js --shots garden,canal,water,roots,dates,side,away,dusk --capture --textures --output out/garden` checks planting around the water and counts garden triangles in the main view and its reflection. Use `--region badayer` for the second grove.
* `python3 scripts/mobile.py --mode 1 --ar` checks driving instruments on short and tall mobile layouts and tests simultaneous throttle and handbrake input. Change to `--mode 2` to check the derby HUD. Add `--offline` after a release build to load the standalone game.
* `python3 scripts/endurance.py --gpu --race --sound --quality auto --seconds 3000 --continuous --retained --rotate 150 --region liwa --buffer 472 --loss` plays a continuous reduced-resolution race session, checks memory and orientation changes, then simulates a graphics interruption and verifies the WebGL restart button. The default Chromium backend in these checks is software-rendered. Elapsed wall time and simulated driving time differ. Use the phone diagnostics below for actual frame times.

## Practising a drift

Select **Dune Bash**, **Liwa**, the wagon and sunset. Leave the pressure at 22 PSI for the first run. Accelerate down the starting slope. Near 80 km/h, steer into a broad arc and tap the handbrake. Release it and feed in a little opposite lock. The outside tyres compress as the car leans, build a ridge, then climb free. For a comparison, repeat the turn at 15 PSI. The wider footprint rides higher and carries more speed through loose sand. Cross your earlier tracks before they settle to feel the change in support.

With the phone buttons, keep steering with one thumb and drag the other from **Drive** up to **Slide**. This applies partial throttle and handbrake together while moving forward. Drag back to **Drive** to accelerate out. Tapping **Slide** separately applies the handbrake.

On the website, open **Driver log** and scroll to **Hold the slide**. The three photos in `/guide.html#slide` come from one scripted 22 PSI wagon run in Liwa. The rear left tyre readings reflect the state of this simulated vehicle. They are specific to that run. To make a fresh set, use `CHROME=/usr/bin/chromium python3 scripts/rally-study.py --mobile --size 896x432 --region liwa --script scripts/ride-camera.js --capture --shots 046,080,112 --output out/lesson`. The seventh number in each seven-value sample is rear left sink in millimetres. The fourth number of the corresponding body sample is speed in km/h.

### How the surface works

* `src/soil.js` runs with the 60 Hz Rapier step. Each wheel samples ahead of the tyre, reads the suspension load and resolves contact velocity in the steered wheel plane. The depth and resistance change with pressure, compaction and the distance a tyre has pushed sideways. The resulting forces also act about the centre of mass. Countersteering unloads the old ridge. Loss of contact clears the forces.
* `src/treads.js`, `src/transport.js` and `src/fallout.js` sweep and settle the bed at 30 Hz on the simulation clock. A bounded group of representative grains accounts for heavier spray returning to the slope. Screen refresh and particle quality are independent of this budget. The model approximates loose dry sand and does not simulate individual grains across the whole desert.
* `src/bow.js` temporarily lifts a crescent in the displacement texture on the leading side of a sliding tyre. `src/sidewall.js` compresses the rubber on four-wheelers and keeps the rims rigid. The contact shadow follows each grounded wheel. Dust collected on the vehicle depends on which side is doing the work.
* A damped chase camera follows the weight transfer. Reduced motion and the Karak cameras retain their own framing. The stereo scrub and the controller's low-frequency rumble respond to the resistance at the wheels. Phones that support vibration receive a short cue when a slide starts. All effects use the existing settings.
* The new sandstone colour, normal and roughness maps in `assets/strata` come from the same procedural relief. To regenerate them with Node and FFmpeg installed, run `node scripts/sandstone.mjs`. The build uses the included JPEGs. The original release assets and their checksums remain in `base`.
* Viewed from more than 61 metres away, a ghaf tree uses broader fronds on the original stems and fewer bark rings. The detailed leaves return within 49 metres. This keeps the canopy steady when driving along a ridge.
* Auto on touch devices adjusts the 3D resolution after repeated missed frames. It recovers one step at a time when stable. The HUD stays at the screen's CSS resolution. The mobile contact mesh has 145 samples per axis, with the same spacing in the central 12 metres as desktop. Streamed terrain, wheel marks and ground cover reuse storage.

### Measuring a phone

Append `?perf=1` to the game address and drive for at least 12 seconds. Pause and look under **Quality**. The note shows the internal 3D buffer dimensions, average driving frame rate and P95 frame interval for the latest 12 seconds at that quality tier. A frame lasts about 17 ms at 60 fps and 33 ms at 30 fps. A reading of 50 ms at P95 means roughly 5% of the intervals lasted at least that long. The reading counts browser frame callbacks and includes missed updates. It excludes the pause screen, hidden tabs, photo mode and replays. All measurements remain in memory in this tab. On mobile, the normal address shows the tier, 3D buffer size and driving rate.

### Repeatable checks

* `node scripts/sand-proving.mjs out/proving.json --full` exercises four vehicles, two directions, three speeds, pressures and a range of surface conditions. Add `--stock` to compare with the original contact controller. These are controlled turns on level ground.
* `node scripts/sand-bank.mjs` drops the same four vehicles onto banks of 15°, 28° and 42°. Each run checks the work done at each tyre, the maximum depth, loss of contact, roll and left/right response. Run `node scripts/test-linespeed.mjs` for a return trip over the actual grooves left by each vehicle.
* `python3 scripts/rally-study.py --mobile --region liwa --touchslide --size 824x391 --dpr 2.5 --quality auto` steers and drifts using two real browser touch points. It also checks the optional frame report against a scripted clock.
* `python3 scripts/rally-study.py --mobile --region liwa --script scripts/soil-study.js --shots hz20,hz30,hz60,hz120` repeats the same input sequence across presentation rates and checks contact and airtime.
* `python3 scripts/rally-study.py --mobile --gpu --size 828x393 --region fossilrock --script scripts/tyre-study.js --shots stand,slide,bite,pull,foot,reflow --capture` checks rolling rubber and the build-up of sand. Omit `--gpu` for WebGL.
* `python3 scripts/endurance.py --gpu --quality auto --seconds 240 --drifts --loss --render` runs 7,200 simulation frames with periodic draws and exercises recovery from a graphics interruption. Add `--interval 30 --retained` for more frequent renders and post-collection heap measurements. Forced garbage collections affect wall-clock timing. Use `--continuous` on its own for wall-clock rendering tests. A physical device is required to assess thermal throttling and sustained frame rate.

## Driving

* **Dune Bash** gives each desert four goals. Initiate a drift, carve across a slope or dive off a crest, then link a different move before the bar runs out. Reverse your drift for a switchback. Vary your moves to raise the multiplier to ×4. A jump earns more if you land straight and keep the wheels planted. Slow to a stop or keep it clean for 3.25 seconds after a move to save your points. A roll or reset costs the unfinished chain. Goals and records live on this device. The pause menu lets you hide the score.
* **Gate Sprint** starts from Dune Bash on the event screen or in the pause menu. Cross the ten pairs of flags in order. Watch the next turn indicator and split against your best time. The clock starts when you drive. Recovery adds two seconds. A clean approach to each gate matters more than raw top speed. After you finish, retry to race a ghost of your best run on that route. You can hide the ghost in settings. Ghosts are local, intangible and limited to five minutes of driving. A replay of a recovery skips the jump back onto the course.
* **Karak Rush → Classic** has a same-device two-player option. After a solo run choose **Pass & Play** to use your score as the target. Pass the device to player two. A rematch starts with player one. Player two's score stays separate from solo records. **Play solo** returns to your original challenge.
* **Onboard** is an extra camera in the pause menu and the V cycle. It shows the hood or front fender and looks ahead through corners.
* **Instant replay** plays up to eight seconds of recent driving in Dune Bash, Gate Sprint and Karak. Pause and choose Instant replay or press H. At the end of a sprint or Karak run, choose Replay. Drag the time bar or use the arrow keys. Change view with V. Use the playback speed control for slow motion. Press P for a still, C for a silent clip where supported, or H or Escape to exit. Save locally or use the device's share sheet when available. Nothing posts automatically.

The browser game includes **Driver log** at `/guide.html`. It shows your saved goals, best time, Karak score, course layout and medal targets. Each desert links back to its selection screen. Records belong to the current origin and browser profile. They do not sync with an offline HTML file or another device. Guide screenshots load separately from the game. Run `python3 scripts/guide.py --zip` to check them and the two browser download actions.

Pause during a sprint to view the active gate, your position and the elevation of the direct line between flags. The white marker on the map indicates the next gate. The orange marker on the elevation profile is your position projected onto the current leg.

### Sprint medal targets in seconds

| Region | Bronze | Silver | Gold |
| --- | ---: | ---: | ---: |
| Liwa | 66 | 49 | 39 |
| Al Badayer | 78 | 58 | 47 |
| Fossil Rock | 64 | 46 | 36 |
| Lahbab | 68 | 48 | 38 |

### Rendering and simulation

The bed records each wheel's swept footprint, tyre pressure, direction and contact. A high-resolution local texture adds tread marks to a deformable mesh with 12.5 cm spacing near the car. A coarser grid retains ruts as the car moves. Loose sand leaves a sliding tyre in fans, falls under gravity and deposits on impact. Raised sand relaxes downhill and passing wheels disturb nearby grass and stones. Wind alone does not trigger wheel spray.

The skyline combines distant terrain samples and ridges with an eroded rock texture. Terrain and outcrops cast directional shade. The low-cost car shadow uses a projected body and individual wheel silhouettes. Rear lights pick out nearby sand. Mobile edge smoothing runs in the existing screen pass. Both rendering paths share the surface functions.

Replay is reconstructed from a fixed pool of poses and telemetry samples. It preserves the car's position, control inputs, wheel motion, race time and cup level. The environment stays at the time of review and the spray is recreated. It does not retain a history of every sand particle or undo tyre tracks. The playable duration shortens near a reset or when the previous position is outside the local scenery. Video format depends on browser support for canvas capture and MediaRecorder.

### Reproducing the checks

The normal build uses the included assets. To regenerate the erosion texture, use Python with NumPy, SciPy and Pillow and run `python3 scripts/erode.py`. The optional Blender tool `scripts/pacers.py` reduces the existing garage exports into one lightweight ghost file.

Use Python Playwright and Chromium for these additional tests. Set CHROME to your Chromium executable. The browser runs against local files through intercepted requests. The captures use a scripted clock. They check behaviour and image output and do not measure hardware frame rate.

* `python3 scripts/rally-study.py --mobile --gpu --size 844x390 --region fossilrock --script scripts/sand-study.js --shots sunrise,slide,kick,cut,track,parked,sand --capture` captures a slide, stopping and low tyre pressure. Omit `--gpu` for WebGL.
* `python3 scripts/rally-study.py --mobile --sprint --region fossilrock --script scripts/sprint-study.js --shots start,sprint,watch,retry,ghost,split,recover,menu,free --capture --hud` drives through the ten gates and checks recovery, ghost and replay.
* `python3 scripts/drive-inputs.py --rush --offline` checks touch input, a spill, saved points, two-player handoff, replay, a rematch and restoration of the original challenge. It advances the clock near the finish for the handoff tests.
* `python3 scripts/endurance.py --gpu --quality auto --seconds 240 --loss --render` checks four minutes of simulated driving with sampled GPU draws and forced device loss. Use `--continuous` to draw each frame in wall time. Software rendering can run well below real-time speed.
* `node scripts/test-patch.mjs --time` compares the moving mesh update to the direct interpolation reference. It also checks all position, normal and colour values at three origins.

## Desert light and motion in 0.19

* The sand uses four bands of fixed, seamless noise to vary the ripple field. The two sand scans supply colour, normal and roughness maps. Contact height, tyre direction, rut walls and tread marks affect the local surface normal. Packed tracks have a smoother finish. The vertex displacement and Rapier contact simulation still use the same bed.
* A small atlas projects contact shade and soft shadows from rock and plant instances around the vehicle. It stays aligned to world coordinates as the terrain recycles. The low and medium car shadows use the projected chassis and cabin. On High the sun shadow filter widens with low light.
* The upper hemisphere of the bundled HDR photograph blends with the sky model. Thin-layer scattering approximates the warm light carried through backlit sand at low sun. This is a local shading model. It does not simulate multiple scattering through a volume of sand.
* Each grounded wheel throws grains according to slip and speed. The headlamp shader integrates illuminated dust through the beam and shortens the beam when terrain blocks it. The oasis uses a mirrored camera for sky, ridges, vehicle, palms and shore within 52 metres. It excludes terrain and the water itself, and reuses one 160-pixel square target on mobile or 320 pixels on desktop.
* A linear colour grade separates cool shadows from warm highlights. The speed blur protects the car, horizon and the centre of the tyre path. It stops below 32 km/h, when paused, when taking photos and when reduced motion is active. WebGL 2 uses the existing photo render target when it supports floating point colour buffers. Otherwise it skips the extra screen pass.
* Run `CHROME=/usr/bin/chromium python3 scripts/light-study.py --with-water --output out/study` with Python Playwright for repeatable camera captures. Add `--gpu` for WebGPU, `--offline` for the self-contained export, `--wide` for landscape or `--water` for the oasis alone. The test fails on shader errors, browser crashes and unexpected renderer changes.

## Touch and keyboard driving in 0.18

On a touch device, choose **Buttons** or **Joystick** under **Controls** on the event screen or in the pause menu during a run. The choice is saved on this device when browser storage is available. Joystick gives you one-thumb driving and a position setting in the pause menu. With Buttons, use the two left arrows to steer. Hold **Drive** with your right thumb. In Karak Rush the pedal targets 78 km/h for deliveries, 34 km/h on Wadi Sabr and 52 km/h in Classic open desert. Slide up to **Fast** for full power. Lift to coast or press **Brake** to slow down. Keep holding **Brake** through the stop to back up. The button changes to **Reverse**. Release it to coast or press **Drive** to go forward again. In the other events, Drive uses the full throttle range and Slide applies the handbrake.

On a keyboard use W or ↑ for Drive, A and D or ← and → to steer, S or ↓ for Brake, and hold Shift while accelerating for full power in Karak. The steering assist option adds a small correction towards the next bend in Wadi Sabr. The course shows amber direction cues and worn tracks. Timing, scoring and tea loss still use the vehicle motion. Gamepads and analog controls retain their original response.

Run `python3 scripts/drive-inputs.py` with Chromium and Playwright to test contact, release, cancellation, the two-thumb controls, menu switch, steering and keyboard commands. Use `--render --gpu --dense` for sampled WebGPU frames with a high-density mobile profile or `--desktop` for keyboard only. The script uses actual input events and advances the physics clock between them.

## Karak Rush

### Deliveries

Choose a vehicle and one of three opening orders in Mleiha. Each visit scatters four cafés and six customers across open ground. You start with fresh karak facing your first customer. Deliver inside the gold circle on your wheels, then follow turquoise to the **marked café** for your next cup. Other cafés can repair the car. The default route visits every café and customer before repeating. Tap the next order, press N or use D-pad right to choose another offer. A quick retry changes the starting café and customer while keeping the landscape loaded.

* Your first pedal input starts a single countdown. Reach each ring before zero or the shift ends with your earnings. The countdown resets at each handoff based on your distance to the new destination. The normal allowance is seven seconds plus one second per 16 metres, rounded up. Unused seconds do not carry over.
* Each paid delivery cuts another 10 percentage points from the normal time for both the café and the next customer. A 30-second stop becomes 27 seconds after one delivery, 24 after two and 15 after five. The run ends at ten deliveries at the latest.
* The first replacement after a spill or tow gets the current distance allowance. Further replacements use at most the remaining time until you complete a delivery. Switching offers, driving away or breaking a streak never resets the difficulty.
* Hold speed on the flats and ease off before turns and crests. The glass reacts to acceleration, braking, slope and impacts. The bar beneath the tea level warns of a spill. An empty glass costs you the order and streak. Return for fresh tea to keep the shift going.
* A full cup adds 50% to the base fare. Each remaining second adds 2 AED. Spills reduce your payout. A clean jump can add 30 AED once per order. Deliver on time with at least 75% left twice to earn 1.5× on your next fare, or four times for 2×.
* Hard touchdowns weaken the suspension. A rollover damages the body, and a head-on impact can cost engine power. At 15% damage or more, stop in a café circle for a moment to trade four seconds for repairs. A tow costs your order and streak. Follow turquoise for another cup once repairs finish.
* Earn medals at 160, 460 and 900 AED. Choose **Share** or **Save image** at the end. Enter a code such as **K-460** to race a delivery score. Delivery records are separate from Classic.

### Classic

Every metre scores one permanent point. A fast run builds a bonus. Drive below the speed threshold for a moment on the ground to keep it. Any bonus still in play at 60 seconds is saved automatically if you have tea left.

| Terrain | 2× begins | 3× begins | Bronze / Silver / Gold |
| --- | --- | --- | --- |
| Wadi Sabr | 45 km/h | After 30 fast metres | 500 / 700 / 900 |
| Open deserts | 65 km/h | After 45 fast metres | 750 / 1,100 / 1,450 |

A fast metre earns one extra point, then two extra points for every metre beyond the 3× mark. Slide from Fast back to Drive on a phone or release Shift while holding W to slow down. With analog controls use the speed readout. Slow down before a bend. The spill bar measures speed, steering, slides, slope, bumps, jumps and landings. Smooth driving brings it down. Filling it costs 14 percentage points of tea and all unsaved bonus points. Ease below the threshold to earn again. A rollover empties the glass.

Share your card after either ending. A friend with their own copy can choose **Karak → Enter code**, then enter a code such as **W-850** to take on the same terrain and target. The code also works offline. It is a friendly challenge. The code carries no account information and does not verify the score. Point records and the original distance records are stored separately per terrain.

Run `python3 scripts/drive-inputs.py --rush` for touch tests that enter a code, earn a bonus, bank it, lose a later bonus, share and retry.

### Wadi Sabr

Choose **Karak Rush**, a vehicle and **Classic → Wadi Sabr** or open `?mode=karak&terrain=wadi` for the expert course. Drive as far as possible in 60 seconds. Follow the numbered gates in order through the washboards, side slopes, steps, narrow ridge and cross ruts. The 24 gates form a continuous 1.38 km loop. You can set a record without completing a lap.

Accelerate gently and try 30 km/h over the first bumps. Rapid changes in pitch at speed throw tea over the rim. A barrier strike spills 10–32 percentage points depending on speed. Leaving the corridor costs 10 percentage points of tea. Both put you back on the lane. Distance tracks your furthest progress along the centre line. Backtracking and recovery never add extra metres. Wadi Sabr has its own saved best and share card. The glass tolerates small bumps and normal steering across all five terrains. Hard braking, sharp turns, jumps and sustained slides can still spill tea.

Run `node scripts/test-wadi.mjs` to check the course geometry, gate detection, recovery and spill rates. Run `python3 scripts/karak.py --wadi --long --render` for the full driving test. Add `--gpu` for WebGPU.

### Open desert runs

Choose Karak Rush or use `?mode=karak` to highlight the event. Select a vehicle, terrain and time of day. The first throttle or reverse input starts a 60-second run. The glass responds to banking, acceleration, steering, sideways sliding, airtime and landing impacts. Ease off before the crest to make it farther. Pause, photo mode and the garage stop the clock.

Each horizontal metre along your path earns a base point. A boundary warp or recovery adds no distance. Spilling the last drop or finishing the minute ends the run. Personal bests stay in local storage per desert. Choose Play again to start fresh with the same vehicle.

Share result requests the native share sheet with a 1080 × 1350 PNG when supported. The fallback offers text sharing through WhatsApp or X and a copy action. Save image downloads the PNG separately. The result contains no private URL. Sharing requires a player action and scores stay on the device. Artwork uses the existing Liwa title illustration with the selected region and final score.

Run `node scripts/test-karak.mjs` to check scoring. Run `python3 scripts/karak.py --gpu --render --long` to drive both endings through the local build with sampled WebGPU frames, an intercepted share sheet and a real download. Use `--offline --ar` for a quick standalone Arabic UI check. The short test advances the final timer and tea thresholds directly. The long test uses vehicle inputs throughout.

## Mobile stability

* On a coarse pointer, the game paces frames at up to 60 fps. Auto uses Medium resolution on high-density screens with at least six CPU threads and more than 4 GB of reported device memory. It retains the compact terrain settings and can drop to Low. Constrained devices and tabs restored after a discard start on Low. Phones keep the nearby dune detail and player vehicle. They draw shorter sight lines for small objects, use smaller secondary texture maps and limit the game canvas to 520,000 pixels, or 320,000 on lower memory or lower core count devices. HTML controls keep their original resolution. Medium and High remain selectable. High enables shadow maps on devices with sufficient memory.
* The WebGPU queue permits at most two outstanding frames on desktop and mobile. Terrain tiles recycle meshes and GPU buffers by resolution. Collision and visual geometry share a height grid while a chunk is resident. Static scenery reuses matching vertices and traffic stores simplified render batches without retaining duplicate vehicle models.
* The contact texture visits occupied 8 m blocks. Tyre marks expire after four minutes or when space is needed. The history trims from 24,000 to 23,500 samples. Distant foliage cells leave the cache without clearing those near the vehicle.
* Run `python3 scripts/endurance.py --quality auto --render` from this directory with Python Playwright and Chromium. Add `--gpu` for WebGPU. This advances 3,900 simulation frames over 130 seconds at a fixed 30 Hz, renders three reduced-size frames and reports heap and terrain counts. The automatic driver repositions when stopped for three seconds in the desert. Use `--continuous --seconds 90` instead of `--render` to run the browser frame loop for 90 wall-clock seconds. Both use software rendering. Add `--loss` on WebGPU to inject a recovery event and verify the explicit WebGL restart.
* The default endurance run isolates CPU costs by skipping draws. Use `--profile` to write a Chromium profile alongside the measurements. Treat JavaScript heap samples as distinct from total tab or GPU memory.

## Lighting and materials in 0.12

* Both backends use the equations for the sky, ripples and sand colour in `src/surfaces.js`. The WebGPU path reads WGSL directly. The compatibility build adapts the declarations to GLSL in `scripts/shared-materials.mjs`.
* `src/daylight.js` balances direct sun, reflected sand and skylight across the four time presets. It also projects the terrain horizon into a 256 by 256 texture from the active height meshes. Terrain and field assets sample this texture, including on phones without shadow maps. It approximates terrain occlusion over a moving area of about one square kilometre.
* `src/finishes.js` calibrates the scan colours, darkens the bases of plants and rocks and projects a world-scale material onto large formations. The ground cover and the older streaming cells share materials.
* In clear air a gust can lift up to two short wisps at an exposed crest. Gust attempts are 24 to 43 seconds apart and do not run on clear circuits or with reduced motion. Only storms can animate the widespread surface veil and create distant plumes. Tyre effects still respond to acceleration, sliding and landing.

## Driving in 0.11

Choose Dune Bash, Safari Wagon, Liwa, Sunset and Start driving. Hold the accelerator from the summit to take both jumps and carry your speed into the crescent bowl. Use the handbrake and a short steering input to start a drift. Press B or pick Dune Bash in the pause menu for a fresh run.

* Press Enter to confirm the focused choice. X starts the drive from setup. Pick a starting time in Dune Bash, Free Roam or Derby. The Tour keeps its stage lighting. The day cycle remains adjustable during play.
* The opening shot ends on first driving input. Press V while driving to cycle Chase, Horizon and Low. Pause to select a camera or turn the opening shot off. Reduced motion skips the opening shot and disables the added roll and impact response.
* The pause menu shows jump, drift and grounded top speed records for the current desert in Dune Bash. These are saved in the current browser profile under `shamal.bests.` and are separate from the Tour and Derby times. File and hosted sessions can use separate storage. When storage is blocked, records last only for the session.
* `experience.js` provides the starting relief and runout, daylight and camera motion. `horizon.js` extends the view beyond the simulation terrain with sunlit dune geometry. `sound.js` adds stereo tyre noise, air rush and suspension impact sounds to the effects bus.
* `scripts/events.py` uses Chromium with Playwright to exercise mode selection across 19 viewports and two languages. Pass `--offline` to load the embedded HTML instead. `CHROME` can point to a local Chromium installation.
* `python3 scripts/descent.py` runs the Liwa descent at 60 simulation steps per second with all available bodies. It checks landings, steering stability, record storage, dawn lighting and Web Audio startup with muted output.

## Renderer

The renderer requests a GPU adapter when you enter a drive. Pause and find Quality to check the active API. Append `?graphics=compat` to the play URL to use the shipped WebGL renderer. If WebGPU initialization fails after the canvas has been claimed, the renderer reloads once in compatibility mode. After racing starts, a WebGPU interruption stops the run and offers a WebGL restart. Accepting ends the current run. Phones reporting a discarded tab start on WebGL automatically.

* `renderer.js` connects the WebGPU backend to the existing r180 scene. The legacy runtime and WebGPU build each contain the Three.js core, which can generate a duplicate library warning. Lights are registered with the native renderer using their runtime constructors.
* `sand.js` lights the wind-ripple field and displaces the local terrain with the tyre contact map. The tread direction, compressed sand and upturned edges come from wheel contacts.
* `sky.js` shades the sky, cirrus, horizon and ridges, and loads the original HDR panorama for reflections.
* `spray.js` expands active particles into billboards and computes the motion of individual grains in a WebGPU vertex shader.
* `coachwork.js` implements body paint, the Suhail atlas, rally trim, dusk reflections, transparent glass, brake illumination and accumulating dust.
* `world.js` prepares scanned rock surfaces and instanced wildlife, and converts packed model data to aligned GPU buffers. `visibility.js` packs visible wildlife, traffic and scattered props while retaining simulation indices.
* `lens.js` renders into a half-float target and grades it with a full-screen pass before the output transform. Speed affects the frame edges. Photo mode retains the selectable grades and vignette.

## Vehicles and environment

The builds include four competition packages. The Safari Wagon runs number 27, the Pickup runs 54, the Dune Buggy runs 82 and the Desert Bike runs 11.

* `vehicles.js`, `parts.js` and `graphics.js` build the additional meshes around each existing rig, group them by surface and apply the race graphics. The Safari Wagon and Pickup use the new door designs with the default sport paint. Other selected liveries retain their own colour treatment.
* `field.js` loads the binary scans and places the small foreground rocks, grass and shrubs from terrain coordinates. `geology.js` builds the outcrops and collision hulls for larger rocks in open areas. `paddock.js` builds the starting structure, lights, barrier panels and fencing.
* `assets/field` includes the eight packed meshes, their texture maps and the source credits. Both rendering paths use the same additional geometry. The off-road simulation and collision bounds of the original player vehicles are retained. Small stones and grasses are decorative.
* Run `python3 scripts/garage.py` after the web build to export a GLB for each vehicle. This optional step requires Playwright for Python and its Chromium installation. Alternatively, set `CHROME` to your local Chromium executable. Run `blender -b -t 2 --python-exit-code 1 --python scripts/check-vehicles.py` to validate the result with Blender 4.3. The GLB samples have separate transforms for each wheel. The game supplies the live animation, physics, dust and custom shaders.
* Asset processing is optional. To rebuild the field meshes, put the glTF 1K versions of the models listed in `assets/field/CREDITS.md` in directories named for the original asset IDs. Each directory should contain `main.gltf`, its binary dependencies and `textures/`. Supply each plant's 1K opacity image as `textures/opacity.jpg`. Use `blender -b -t 2 --python scripts/field_export.py -- /path/to/models` and `sh scripts/field_maps.sh /path/to/models` with ImageMagick.

### 0.11 model review

* `detail.js` fits each rig with its own accessories. `occlusion.js` estimates local shading across the vehicle meshes. Keep wheel pivots and moving parts separate when changing those meshes.
* `habitat.js` replaces the original streamed brush, grass, rock and gravel alongside the foreground scans. It constructs the falcon and shades the camel and gazelle. The simulation still owns wildlife and traffic movement. Both renderers compact the visible instance data for each camera view.
* `landmarks.js` handles surface variation on the 14 landmark groups and new details for the watchtower, majlis and tea stall. Small screens and touch devices use a lighter version of the ghaf canopy. `finds.js` builds seven types of discovery at the original eleven coordinates. Their orientation follows each dune.
* The GLB exports include the four selectable vehicles. The heritage livery uses a variant of the wagon in the game. Background traffic keeps its existing instanced models.

## Mobile instruments and moving sand

The phone layout in `src/graphics.css` reserves the top corners for the camera, recovery and menu. Available width controls where the timer, route, speed and pressure appear. On small race screens the route and pressure give way to the clock. `src/framing.js` projects vehicle bounds, keeps clearance for the stick, and updates the compass after rotation. The desktop and photo lenses remain independent.

Both rendering paths run the same grain emitter and dust wake in Free Roam, Dune Bash and timed events. `src/transport.js` handles the first two seconds of loose material after contact, using the local height map also sampled for wheel sinkage. `src/spindrift.js` draws a single dynamic batch of wind and wheel-driven sheets of grit close to the terrain. The surface shaders move a finer layer in the wind direction during storms. The relief is local to the vehicle and does not permanently reshape the landscape. The mode-specific assist and drivetrain settings are unchanged.

`npm test` includes wind displacement, settling, ground sampling, airborne cutoff, relocation and 48 vehicle framing cases. The optional touch suite needs Python Playwright, Pillow and Chromium. Set `CHROME` to a local Chromium executable or use Playwright's installation. Run from the project root after `npm run release`.

* `python3 scripts/mobile.py --mode 2 --capture` checks timed derby controls.
* `python3 scripts/mobile.py --offline --mode 3 --capture` runs the standalone HTML without a network, records stationary sand frames and checks Free Roam. It uses an intercepted origin so Chrome permits the game to start even on machines with file URL restrictions.
* Add `--webgpu` to exercise the software WebGPU path. Modes 0 and 1 are Tour and Dune Bash.

The browser test drives the actual game through touch events. It steps the engine at a fixed time interval and suppresses intermediate GPU draws. It exercises three stick positions across 14 viewport sizes with simulated alerts, then checks throttle, straight steering, the handbrake and the pause menu. This test does not measure real-time frame rate.

## Release checks

Exercise Tour, the two derby circuits, open desert, chase and photo views. Check both screen orientations, assist controls, resets, elapsed time, save data and context recovery on your target hardware. Verify performance on real Android and Windows GPUs before setting minimum specifications. GPU emulation is useful for shader validation, but its frame rate does not represent shipping hardware.

## Assets

The original assets and license notices are retained under `base/` including the audio, surface scans and fonts. See `THREE-LICENSE.txt` for the renderer. Review all original asset, model and audio licenses, credits and commercial rights before distribution.
