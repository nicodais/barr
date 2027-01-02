# Shamal · Four hours of mobile performance work

Shorten the wait after Start and smooth the first 30 seconds of driving while keeping the same graphics and handling.

**240 minutes · Local review only · Production baseline 4f0a1a2**

Use the production build at `4f0a1a2` as the reference. The SHA-256 of its game file begins with `d88a1628041e`. The previous [QA report](../QA-mobile-2027-01-01.md) contains reproduction commands. The report records an earlier hold. The user subsequently authorized that release and it is live.

Compare each change against the saved production build on the same host. Alternate three pairs with the same vehicle, course, input, settings and viewport. Keep cold starts, second visits, CPU-only updates and rendered callbacks separate. The p95 is the time that 95% of measured callbacks finish within. The percentage goals below are proposed targets.

Keep only tested improvements. Set aside any change that repeatedly increases time to control, p95 or counts over 100 ms, changes a recorded route, degrades graphics or breaks gameplay. A reproducible trace is useful when a fix fails. Keep the last 55 minutes for verification even if a previous item runs long.

## Opening 5 minutes · Save the reference

- [x] **01 · P0 · Save the live build** · 5 min
  Copy the deployed web assets from 4f0a1a2 and run the first Chromium and WebKit traces.
  - **Acceptance check** — Match the deployed game hash and verify each reference file. Record the setup and separate one-off traces from medians.

## Pass 1 · Chromium launch · 60 minutes

- [x] **02 · P0 · Find the wait after Start** · 25 min · After 01
  Time loading, scene construction, first draw and control on the same Fossil Rock launch. Keep the normal menu flow.
  - **Acceptance check** — Use three fresh Chromium runs. Identify the slowest repeatable stage and explain any work before scene attachment.

- [x] **03 · P0 · Reduce time to control** · 35 min · After 02
  Test one change to the measured bottleneck. Keep steering and the simulation clock ready together.
  - **Acceptance check** — Target a 5% faster median in three alternating pairs. Check the first two callbacks and 24-frame p95. Keep visual settings unchanged.

[Launch measurements](../QA-mobile-four-hours.md) · The retained build reached control 15.1% sooner at Fossil Rock in six Chromium pairs. Revisit Liwa’s first turn and the gaps between callbacks during 06–07.

## Pass 2 · WebKit and restarts · 60 minutes

- [x] **04 · P0 · Smooth repeat visits** · 30 min · After 01
  Profile the second WebKit navigation. Separate texture uploads, geometry draws, browser gaps and work carried over from the previous run.
  - **Acceptance check** — Try one focused fix. Aim for a 15% lower second-visit p95 with no increase in callbacks above 100 ms or wait for control.

[Second-visit analysis](../QA-mobile-four-hours.md) · Three experiments excluded. Drawing the panorama behind opaque objects reduced work over 24 callbacks. The 15% target held on fixed steps only. Retest normal timing and Chromium gaps in 07 and 10.

- [x] **05 · P1 · Check restart stability** · 30 min · After 04
  Loop restarts, region changes and recovery. Track resource counts and retained memory where available.
  - **Acceptance check** — Run at least five cycles. Check for duplicate input handlers, growth after cleanup, lost controls or reloads. Flag any unmeasured memory.

[Restart results](../QA-mobile-four-hours.md) · All 2,135 tracked assets released once over 20 changes in each engine. Controls and recovery passed. WebKit process memory remains high.

## Pass 3 · Terrain and driving · 60 minutes

- [x] **06 · P0 · Remove terrain hitches** · 40 min · After 01
  Revisit the sandstone in Lahbab and Al Badayer and the distant shale at Fossil Rock. Test preparing the exact materials during idle time.
  - **Acceptance check** — Aim for zero late WebGL programs at the three known locations. Repeat each route. Check Liwa and the 40-draw WebGPU sweep. Reject added launch delay.

[Terrain checks](../QA-mobile-four-hours.md) · Zero late links or first-use lookups across twelve regional drives and no new WebGPU pipelines on the 40-draw run. Lahbab’s WebKit rendering time remains high.

- [x] **07 · P0 · Verify the first 30 seconds** · 20 min · After 03, 04, 06
  Drive the same launch, handbrake turn and landing on both engines. Compare the first crossing and the last 15 seconds.
  - **Acceptance check** — Compare 900 CPU updates and sampled renders separately. Log p95, peak, counts over 50 and 100 ms and missing height rows. Match tyre and vehicle telemetry.

[Driving checks](../QA-mobile-four-hours.md) · Vehicle and tyre traces matched throughout the collision and detour routes. Sampled WebGL draws improved. The CPU-only regression puts the combined candidate on hold for 10. Check normal launch timing and isolate the higher CPU costs before choosing the review build.

## Pass 4 · Gameplay and review · 55 minutes

- [x] **08 · P0 · Retest all four modes** · 25 min · After 07
  Exercise the four gameplay checks below on the combined candidate. Test touch input, Arabic, rotation and offline recovery.
  - **Acceptance check** — Pass both control schemes, button Brake to reverse, immediate five-second tow, retained points and clear HUD spacing. Record exceptions by mode.

- [x] **09 · P0 · Compare visual quality** · 15 min · After 07
  Inspect the six matched Fossil Rock views from rest into the slide. Compare sand spray, ruts, tyre contact, shadows and the HUD.
  - **Acceptance check** — Save paired captures with and without HUD. Keep quality thresholds, resolution limits, view distance, terrain, shadows and particle detail intact.

- [x] **10 · P0 · Package the review build** · 15 min · After 08, 09
  Run the build and tests, verify the offline archive against the tested HTML, then summarize timings, limitations and remaining work.
  - **Acceptance check** — Link the verified local package and evidence. Name the exact revision, record any hold and leave shamal.app unchanged.

[Final review](../QA-mobile-four-hours.md) · Completed the ten local checks. Kept the original sky draw order in `6805816` and excluded the earlier combined build. Six normal launch pairs reached control sooner in five Chromium runs and all six WebKit repeats. Timing between Chromium frames, WebKit memory and late wildlife shaders remain concerns. Hold deployment pending physical phone checks. The offline ZIP, standalone HTML, visual comparison, review workbook and QA evidence are under `out/mobile-four-hours/review/`.

## What to test in each mode

- **Karak Rush** — Complete a timed order. Check spill feedback, cancellation of the active order on a tow and retention of earned money.
- **Trail Hunt** — Reach a flag in Arabic. Check the next direction, minimap, progress through a tow and continuing clock.
- **Free Roam** — Cross a region tile edge. Verify traffic contact, solid obstacles, light stakes and steering after a reset.
- **Dune Bash** — Link a slide and a landing. Check damage and score spacing, immediate recovery animation, combo loss and retained points.

## Prior measurements

- **Chromium start** — The deployed build took 9.193 s to hand over control in the short repeat study. The earlier release took 8.660 s. Compare new runs on the same host.
- **WebKit repeat visit** — The deployed build reached 273 ms p95 and 17 callbacks over 100 ms in 24. The previous result was 229 ms and 14.
- **WebGL terrain** — One late program each at Lahbab (−129, −465), Al Badayer (−255, −240) and Fossil Rock (91, 460). Liwa had none.
- **Quality baseline** — The WebGPU route added zero pipelines across 40 draws. Six visual pairs covered 105 matching poses. The first tile crossing had all height rows ready.

## Opening checks

The local reference contains 120 verified files in `out/mobile-four-hours/release`. The manifest is in `out/mobile-four-hours/baseline.json`. These first samples confirm the test setup. They are single observations, so use the paired runs for decisions.

| Fossil Rock · wagon · Auto | Start to control | First callback | p95 over 24 callbacks | Over 100 ms |
| --- | ---: | ---: | ---: | ---: |
| Chromium cold | 7.919 s | 45.8 ms | 55.6 ms | 1 |
| WebKit second visit | 4.053 s | 150 ms | 150 ms | 4 |

Linux browser tests use software graphics. Physical iPhone Safari and Android Chrome still need three cold launches and a ten-minute drive each. Record phone, browser, heat, dropped input, memory warnings and reloads when hardware is available.

Use `npm run build` before `npm test`. Save traces under `out/mobile-four-hours/` outside the reference directory. Keep completed changes in local commits and record each pass in the QA notes.
