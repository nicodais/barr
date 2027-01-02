# Shamal mobile driving · 2 January 2027

[Four-hour backlog](docs/backlog-mobile-four-hours.md) · Local builds only. The comparison is against production `4f0a1a2`. The 120 files and SHA-256 values are in `out/mobile-four-hours/baseline.json`, with the web copy under `out/mobile-four-hours/release`. Its game hash starts with `d88a1628041e`. No site changes.

Linux Playwright uses software graphics, intercepted local requests and a touch viewport. These timings include host scheduling. They cannot establish phone frame rates, thermal stability or memory pressure. Physical Safari and Chrome checks remain open. All output paths below are relative to `out/mobile-four-hours/`.

## 02 · Where the start time went

Three fresh Chromium launches used Dune Bash at Fossil Rock, wagon, Auto medium, 800 × 392, DPR 1.5 and a 288 px test buffer cap. The normal race and vehicle menu stayed in the path. With `--startup` the probe records nested setup work, WebGL submission and blocking calls without forcing a GPU flush. Results in `launch/stages{a,b,c}` are diagnostic only.

| Stage | Median ms |
| --- | ---: |
| Start tap to attachment | 2,437 |
| Scene attachment | 427 |
| Preparation to first draw | 385 |
| Opening draw | 2,841 |
| End of draw to control | 2,426 |
| Total tap to control | 8,493 |

Each row is an independent median. The longest repeatable stage was the draw. Program log queries accounted for 2,277–2,764 ms inside the draw path, including driver waits on earlier work. The subsequent wait includes a GPU fence. These are software-driver measurements.

The physics core was ready within 2 ms of its request after Start. Building four traffic rigs before map setup accounted for much of the initial wait. Map setup began a median 1,288 ms after the tap. The player vehicle took another 137 ms to build and 547 ms to customise. These costs offered a way to remove CPU work without changing the scene or the time at which the driving clock starts.

## 03 · Start to control

The day and night convoys reuse the same body shapes. Each rig shares tyre and rim geometry across four wheels with independent transforms. The player shading pass writes directly to its final colour buffer. Ground cover reuses one dune sample per candidate and skips slope tests for rejected gravel. Asset requests, graphics settings, simulation and control timing stay unchanged.

- Vehicle changes alone (`launch/crew*`) cut the median from 6.921 to 6.455 s but raised p95 from 41.5 to 51.6 ms. Callback six hit 55–85 ms. In `launch/gc*` the spike moved and collections varied. Allocation sampling (`alloc*`) showed repeated dune queries. The new scatter code matched 13,122 fixture cells while reducing dune queries from 95,542 to 40,486.
- A separate probe compiling all visible materials up front (`driverTry*`) raised the program count from 43 to 53. Neither it nor the uniform lookup experiment shipped in this build.

### Chromium · paired cold launches

Run `CHROME=/usr/bin/chromium python3 scripts/launch-study.py --race sport --region fossilrock --buffer 288 --frames 24 --materials --profile --max-new 0 --output <path>`. Add `--root out/mobile-four-hours/release` for reference. In `launch/cover{0,1}{a,b,c}` and `launch/verify{0,1}{d,e,f}` 0 is reference and 1 is candidate. Pair order went AB, BA, AB then BA, AB, BA. Each entry is a median. P95 uses the second slowest of 24 callbacks per run.

| Set | Control, s | Before attach, s | First, ms | Second, ms | p95, ms | Over 50 ms | Over 100 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Release A–C | 7.327 | 2.145 | 35.1 | 50.9 | 41.9 | 1 | 0 |
| Local A–C | 6.513 | 1.664 | 29.4 | 39.6 | 42.4 | 0 | 0 |
| Release D–F | 9.405 | 2.899 | 38.1 | 51.7 | 59.5 | 4 | 0 |
| Local D–F | 6.665 | 1.851 | 26.7 | 44.7 | 46.9 | 1 | 0 |
| Release all six | 7.839 | 2.175 | 37.3 | 51.3 | 46.4 | 1.5 | 0 |
| Local all six | 6.656 | 1.697 | 29.1 | 43.8 | 44.7 | 1 | 0 |

Start to control improved in every pair, with a 15.1% lower median. The first block's 0.5 ms p95 increase did not repeat. Host load varied, especially in pair E. All runs opened with 43 programs, added zero and had no missing terrain rows. One inter-callback gap reached 1.382 s on the candidate. The longest callback itself took 78.9 ms.

### Regression checks

- In-game ground cover matched at 12,580 placements across 28,125 cell visits around spawn and landmarks. Chromium covered Liwa and Lahbab. WebKit covered Al Badayer and Fossil Rock (`cells-*`).
- All 72 convoy batches matched. Unique vertex and index arrays fell from 3,210,744 to 2,235,648 bytes on mobile and from 6,315,888 to 3,897,552 on desktop. These counts exclude GPU memory. All four player models retained their geometry and vertex colours (`vehicle*`, `desk*`, `ride-*`, `webkit-*`). Mean absolute RGB differences were 0.63 and 0.56 out of 255 for day and night (`look*`).
- Both traffic collisions passed. Across 40,320 Liwa wheel checks, collision bodies stayed aligned. Penetration peaked at 1.51 cm. Clearance over uneven ground reached 33.3 cm. The weak shadow under traffic remains visible on mobile (`car.log`, `seats.log`).
- All 105 poses in a Fossil Rock slide matched between the WebKit release and standalone WebKit and Chromium (`grip*`). Rapid start with delayed CSS and raw assets passed. A Chromium WebGPU smoke test opened with 64 pipelines and added none in five callbacks (`newraw`, `newgpu`).

**Further check pending.** Build and tests passed in order (`launch/cover.build`, `launch/cover.tests`, game hash prefix `2e9df40b27d9`). Three extra pairs with an immediate Start at Liwa, 30 Hz simulation, gave 7.585 → 7.512 s to control but 30.5 → 37.7 ms p95 (`quick*`). The first distant object waited for a program log despite successful precompilation. Investigate before closing 03.
