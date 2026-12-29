# Shamal 0.35 menu and commentary checks

## Results

- The release build and regression suite passed. The initial web menu contains no renderer. A clean mobile Derby run requested the vehicle images after choosing Derby and loaded the game script once after the buggy was selected.
- Chromium checked 728 layouts. Each of 23 touch and five desktop sizes used English and Arabic, with the race grid, normal and stock-only vehicle screens, and all ten setup screens. Checks cover reachable buttons, hit targets, label overflow and horizontal scrolling. Short screens can scroll vertically.
- Keyboard and simulated Gamepad API input covered Back, Series, Workshop, challenge codes and the block on quick start before choosing a vehicle.
- All ten events started in a touch viewport with a saved buggy and the requested vehicle. Daily Cup used the stock wagon and left the saved buggy intact. Karak Rush started in Wadi Sabr. The launch test runs six simulation frames with drawing suppressed after setup. It checks the actual mode and vehicle, not frame rate.
- A separate rendered Free Roam drive checked for a missing presenter, subtitle display and radio panel. Moving the pickup to Old Falaj increased the discovery count from zero to one.
- The standalone HTML started Karak Rush and Gate Sprint in Linux WebKit. Packaged content was checked against the standalone file. These tests do not cover physical phones, native Safari, hardware controllers or Windows execution.

## Reproduce

Use the repository build dependencies and Python Playwright with Chromium and WebKit. Set CHROME to the installed Chromium path if needed.

```sh
npm run build
npm test
python3 scripts/events.py --capture
python3 scripts/series-menu.py
python3 scripts/series-menu.py --offline
python3 scripts/start-drive.py
python3 scripts/start-drive.py --webkit --offline --races karak,sprint
python3 scripts/rally-study.py --mode 3 --mobile --car pickup --region liwa --lite --script scripts/quiet-study.js --shots discovery --capture --output out/quiet
python3 scripts/guide.py --zip
```

The offline tests serve the complete standalone document to the browser through a local request handler. No game assets are fetched separately. To check deferred loading manually, open a clean browser session with the network panel visible. Pick Derby, verify only the vehicle previews have been added, then choose the buggy and check that exactly one game script loads.
