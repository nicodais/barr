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
