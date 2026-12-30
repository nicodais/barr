# Karak Rush delivery and vehicle checks

The default Karak event varies the Mleiha service sites on the Fossil Rock terrain for each visit. Its K codes and AED records are independent of Classic. No saved game or account is required.

## Reproduce

Run `npm run build` before `npm test`. The suite includes `scripts/test-delivery.mjs` for cup response, tilt and impact thresholds, time, streaks, fares, cup loss, rollover deduplication, repairs, five-second towing, model restoration and challenge codes. The grade test compares two landings with identical incoming velocity on different surface normals. The path test checks the four kiosks against all 24 routes across 256 seeded layouts. The same runs test off-centre handoffs, frozen distances, the shift reserve, offer switching, wrong cafés, late pickups and the rotation through all ten sites.

After the build, run the following from the project root with Python Playwright installed. Set `CHROME` to a local Chromium executable if needed.

```sh
python3 scripts/damage-layout.py
python3 scripts/damage-layout.py --webkit
python3 scripts/start-drive.py --tow
python3 scripts/start-drive.py --webkit --offline --tow
python3 scripts/series-menu.py
python3 scripts/karak.py --menu
python3 scripts/karak.py --menu --ar
python3 scripts/rally-study.py --mode 4 --region delivery --mobile --size 824x401 --hud --phone-profile --quality auto --script scripts/rush-study.js --shots start,climb,arrival,paid,pickup,landing,roll,refill,repair,report,again --render-on arrival,paid,landing,roll,report --output out/rush/gl
python3 scripts/rally-study.py --mode 4 --region delivery --mobile --size 824x401 --hud --phone-profile --quality auto --gpu --lite --script scripts/rush-study.js --shots start,climb,arrival,paid,pickup,landing,roll,refill,repair,report,again --render-on arrival,paid,roll,report --output out/rush/gpu
python3 scripts/rally-study.py --mode 4 --region delivery --mobile --size 360x720 --hud --webkit --quality low --arabic --offline --script scripts/rush-study.js --shots start,climb,arrival,paid,pickup,landing,roll,refill,repair,report,again,climb,wreck,again,shift --render-on arrival,paid,shift,wreck --output out/rush/check
python3 scripts/rally-study.py --mode 3 --region fossilrock --mobile --size 824x401 --hud --webkit --quality low --script scripts/wear-study.js --shots wall,reset,fall,recover,extreme --render-on wall,fall --output out/rush/wear
```

## Reading the results

These studies drive the live simulation with a controlled frame clock and rasterise the named frames. The opening test checks the live slope and site coordinates, presses the real throttle button with synthetic touch events, then positions the car 44 m from the chosen customer for a repeatable final approach. The pickup check visits an unassigned café before the marked one. The short impact sequence places the wagon at specific test points and forces a fall and inversion. It verifies the actual panel buffers and engine power before and after repairs. The share check intercepts the browser API locally and inspects the PNG and challenge caption. It sends nothing. The wreck check injects damage, measures the tow and repair, then runs out the shift clock.

The separate shift uses continuous steering, throttle and brake inputs for up to 150 simulation seconds without repositioning the wagon. It records status, elapsed shift time, deliveries, lost orders, spills, AED, metres, average delivered tea percentage, vehicle health and longest time under 3 km/h. The driver follows the target bearing without pathfinding. If pinned for a second it holds reverse briefly and logs the car position, target and health in the final array. The checks still require two completed deliveries and less than four consecutive seconds below 3 km/h.

## Randomized route checks, December 30

* The 256 seeded layouts covered all 24 pairings as first orders and as active deliveries. Each test used the off-centre car position for both countdowns, held prices to their menu quotes, and cycled the offered orders without extending the clock.
* Chromium at 824 × 401 offered the camel trainers 303 m away with 26 seconds. After the staged delivery, the 714 m return leg showed 52 seconds. Arabic WebKit at 360 × 720 offered the trainers 753 m away with 55 seconds, followed by a 337 m return leg. Both ignored the wrong café, accepted the marked one and passed the impact, repair, timeout, local share mock and retry checks.
* The Chromium offline HTML check covered the Arabic order board at four sizes from 320 × 568 to 844 × 390, switching to Free Roam and back, and Classic controls at seven viewport sizes. It served the local bundle through the browser fixture with networking disabled.
* One continuous-drive test timed out after a single order. The bearing-only driver kept pressing forward when stopped. Separate replays from the west café to the majlis and onward to the north and east kept moving over 797 m and 897 m respectively. Those replays approximated the original coordinates. The exact obstruction was not reproduced.
* A fresh continuous Chromium shift with brake and reverse covered 2,136 m in 117 seconds and completed two deliveries for 396 AED. The driver reversed three times around (−445, 228) and wrecked the wagon. Retry restored a full cup and vehicle. The tests check the service rings and direct grades, but normal collisions on the way can still require steering around obstacles.

## Earlier fixed-layout observations, December 30

* English and Arabic race-first navigation passed in Chromium, including mandatory vehicle selection, keyboard and simulated controller input, switching to Classic, reopening deliveries with a K code, and switching to Wadi and Daily Cup codes. Classic controls were reachable in seven viewport layouts.
* Before moving the stalls, Chromium WebGL and WebGPU and the standalone Arabic WebKit build completed the first order with a full cup, 127 AED and 18 seconds added. A scripted hard landing left 70% tea and 81% vehicle health. Inversion emptied the cup and reduced health to 53%. A café stop restored full health. The report, local best and retry worked.
* In WebKit Free Roam the wagon hit the far gatepost from inside Mleiha Fort. Health fell to 72% and available engine power to 84.2%. Restart restored full power. A nine-metre drop left 77% health. Recovery retained the damage, and entering Extreme cleared the standard damage modifier.
* The initial continuous-drive test covered 608 m in 66 seconds. The wagon completed two orders but then blocked against a tea stall. The revised layout moves the counters outside the refill circles and leaves a clear lane along the straight routes.
* With the revised map, the same scripted WebKit shift covered 1,200 m in 66 seconds, completed four full-cup deliveries and earned 997 AED. Vehicle health was 86%. The longest continuous interval below 3 km/h was 0.93 s. Forced terminal damage kept the earned 997 AED and retry restored the wagon.
* On the revised map, the first touch-controlled delivery paid 125 AED plus 18 seconds in both the 320 × 568 Chromium WebGL and 360 × 720 standalone Arabic WebKit checks. The route adjustments changed the approach time and the tip. The hard drop left 69% of the tea and 81% vehicle health. The browser share mock received a PNG and a K code on both paths. WebGPU was exercised before the stall repositioning.

* The final spacing adjustment keeps the Start action inside the viewport in English and Arabic at 320 × 568, 360 × 640, 390 × 844 and 844 × 390. The standalone file changed by a single 723-byte CSS insertion after the driving checks. The final build, test suite and archive read-back passed.

The browser runs use Linux software rendering. The low-resolution WebGPU check uses a 448 × 218 drawing buffer. The measurements describe simulation and layout behaviour. They cannot establish real-time frame rate, heat, memory headroom, iOS download behaviour or crash resistance on a physical phone.
