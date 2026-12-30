# Rock formations and sand contacts

Compared a78d638 with 52fdc5c. Both use the same textures, light, 60 angular sections per formation, two shared triangle ranges and terrain resolution. The rock model now uses a flared foot, tilted strata and an asymmetric crown with eroded joints. Width, shelf depth, dip and mineral tint vary between Liwa, Fossil Rock, Al Badayer and Lahbab. Wadi Sabr keeps its channel walls.

## Contact with the dune

The earlier shadow outline used the height of the sand at one fixed radius along each section of the rock. On a steep bank, the ground at a recessed ledge can be several metres higher or lower. The new placement pass follows the radial slope, checks the estimated intersection against game ground and can move the crossing to another shelf. The same positions feed the summit shadow grid and the sampled convex hull. Windblown sand and contact shading use the existing vertex colours.

The independent WebKit check walks the finished meshes from below, finds the first above-ground vertex on each section and bisects the crossing ten times. The error below measures horizontal distance from that crossing to the baked shadow outline. It excludes filtering at the resolution of the shadow map and differences between physics ground and coarser drawing meshes.

| Region | Formations | Crossings | 95th percentile before / after (m) | Worst before / after (m) | Errors over 1 m before / after |
|---|---:|---:|---:|---:|---:|
| Fossil Rock | 21 | 1,260 | 0.729 / 0.026 | 8.309 / 0.194 | 43 / 0 |
| Liwa | 22 | 1,320 | 1.735 / 0.027 | 18.983 / 0.189 | 105 / 0 |
| Al Badayer | 24 | 1,440 | 1.838 / 0.026 | 7.181 / 0.175 | 150 / 0 |
| Lahbab | 21 | 1,260 | 2.304 / 0.039 | 15.464 / 0.912 | 138 / 0 |

Across 88 formations, 218 places where the lower wall turned down through the preceding layer fell to zero. No column had an exposed lower edge or lacked a crossing. The test visits Free Roam in the order shown, with one region change per subsequent row. The full 344-sample vehicle trace matched. A separate automated test exercises 124 seeds on a curved grade, including sites omitted during real placement. It checks both index ranges, roof orientation, seam closure, maximum footprint, colour packing, contact precision and the terrain query budget.

## Lighting and rendering

The coarse relief map now carries the rock contact further into the view. Larger pieces of debris cast a directional imprint between the close contact map and the low-tier draw limit. The projection uses the distant shell on the local dune tangent. It blends by maximum in the ambient channel. Reversing the sun must reverse the imprint without overwriting the sunlight or soil channels. The renderer reuses the existing texture and material. Additional placement queries and work during changes to the light or terrain are the main CPU costs.

WebKit GL Low at 810 × 394 recorded nine matched Lahbab views, including the overlapping silhouettes from the start, a close view along the slope, an overhead shot and the reverse side at dawn. All 211 vehicle samples matched. Across the nine views the main camera submitted 60 cliff draws and 113,520 triangles, down from 61 and 115,020. A single distant draw changed in the zoom view. The numbers exclude rubble and other objects. The four-region survey counted 3.87 MiB of rock vertex attributes in the new build. Fossil Rock saved 105,472 bytes from consistent colour packing. The other regions were unchanged.

The Arabic standalone recovery check used a wagon in Lahbab. It stopped at (−277.14, 756.68) at 0.09 km/h. The recovery hint used the correct Arabic label, Reset placed the car 8.15 m from the reference point, and the drive away reached 37.77 km/h. The final hint closed as expected. This script activates the DOM button directly.

Chromium WebGPU Auto medium at 448 × 218 matched all 211 samples on the same nine views. The main camera submitted 60 cliff draws and 101,760 triangles compared with 61 and 104,940. Explicit texture storage peaked at an estimated 37.61 MiB in both runs. A broken line of bright highlights on the distant dune crests is visible at this low resolution in both launch images. This pass leaves the sand shader unchanged.

A separate timing probe after the Chromium captures used the live Lahbab ground function and all 31 candidate sites on the original arcs, including candidates ordinarily moved or skipped for road clearance. It built each formation, solved its rim, packed attributes and built the summit grid. The number of terrain queries went from 1,891 to 4,952. Precomputing the radial directions and bed parameters reduced repeated per-vertex work. Median wall time over ten alternating samples after four warmups fell from 564.7 to 417.45 ms. Times varied widely on the shared software renderer, with the slowest new sample at 944.4 ms versus 878.6 ms before. This probe excludes collision construction, texture loading, shadow updates and rendering. It cannot predict whole-game launch time.

WebKit timings for the same generation probe were inconclusive. Ten samples after four warmups gave 210.5 to 220.5 ms. A repeat with twenty samples after eight warmups gave 217.5 to 187 ms. Both comparisons included actual terrain queries and omitted graphics work inside the timed loop. The additional sampling is worth tracking during phone startup.

## Continuous drive

The separate WebKit GL Low drive ran for 66.08 game seconds, including 59.75 seconds above 3.6 km/h. It recorded 792 frame callbacks, eight slide inputs, 18 buffer orientation changes and one browser tap on the highlighted recovery button. The car was pinned at (−181, −668) when the test tapped Reset at 29.83 seconds. The highest sampled speed was 126 km/h. The drive ended at 83 km/h without a crash or reload.

All 114 samples retained 176 materials. Scene attribute storage ranged from 22.79 to 23.33 MiB. The estimate for explicit graphics textures peaked at 14.76 MiB. These values exclude other browser and driver allocations. The run used a 208-pixel buffer cap and took 1,330.63 wall seconds on a shared Linux software renderer. Frame rate, thermals and memory on physical iPhones and Android devices remain unverified. The test covers one drive through the rock field and cannot establish stability over a long session.

In a separate scripted Chromium GL Low Gate Sprint with sound, all six ten-second checkpoints matched the first minute of the previous build in rounded position, speed, gates and tyre mark count. The car passed all ten gates, restarted and passed two more with no stalls or recoveries. All three opponent audio channels were active. This test rendered three sampled frames. At 40 seconds with 23,794 marks the collected JavaScript heap was 27.39 MiB, compared with 27.16 MiB previously. After restarting with 69 marks it was 24.03 MiB versus 23.78 MiB. These small differences need longer measurements to interpret.

## Reproduction

Run the following from the repository root. Set `CHROME` to a local Chromium binary if required and install the Playwright WebKit browser. For web comparisons add `--root` followed by a frozen static build and change the output directory. The standalone check reads the generated HTML. Both scripts use the real game scene and camera. The orbit views move the camera for inspection.

```sh
npm run build
npm test
python3 scripts/rally-study.py --mode 3 --region fossilrock --mobile --size 824x401 --webkit --quality low --dpr 1 --capture --textures --script scripts/rim-study.js --shots fossilrock,liwa,badayer,lahbab --output out/rock-rims
python3 scripts/rally-study.py --mode 1 --region lahbab --mobile --size 824x401 --webkit --quality low --dpr 1 --capture --textures --script scripts/bedrock-study.js --shots run,pair,approach,base,cut,above,second,flank,dawn --output out/rock-slopes
python3 scripts/rally-study.py --mode 1 --region lahbab --mobile --size 824x401 --gpu --phone-profile --quality auto --dpr 1.5 --lite --capture --textures --script scripts/bedrock-study.js --shots run,pair,approach,base,cut,above,second,flank,dawn --output out/rock-gpu
python3 scripts/rally-study.py --mode 3 --region lahbab --mobile --size 824x401 --webkit --offline --arabic --quality low --dpr 1 --capture --textures --script scripts/rock-recovery-study.js --shots impact,reset,away,last,closed --output out/rock-retry
python3 scripts/endurance.py --webkit --mode 1 --region lahbab --quality low --continuous --drifts --tap-reset --buffer 208 --textures --retained --seconds 1630 --play-seconds 66 --rotate 60 --output out/rock-drive
python3 scripts/endurance.py --mode 1 --race --region lahbab --quality low --render --interval 30 --buffer 288 --textures --heap-series --seconds 60 --sound --output out/rock-sprint
```
