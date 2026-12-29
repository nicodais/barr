# Car collision tests for Shamal 0.32

## Repeatable physics tests

Run `npm run release` after dependency installation, then `node scripts/test-car-contacts.mjs`. This uses the game’s Rapier vehicle controller over flat sand. It checks three rival shapes, rear contact, head-on contact, a perpendicular approach, passing alongside, clearing the opponent vertically, changing the clock after a penalty, restarting at an overlapping position and removing all opponent bodies. The convoy timing checks advance one, two, three and five physics steps per render frame. The camera test covers whether a car at bumper distance remains visible.

## Gameplay tests

The browser driver uses Chromium with a phone-sized viewport and a fixed physics tick. It moves the car to the test approach, sets an initial speed, and then lets the game handle the impact. WebGL measurements from Liwa during development are rounded to whole kilometres per hour. These are repeatable scenarios rather than calibrated real-world crash data.

| Target | Approach speed | Lowest speed after contact |
| --- | ---: | ---: |
| Bronze pickup | 83 | 6 |
| Silver wagon | 92 | 1 |
| Gold buggy | 85 | 15 |
| Day traffic | 137 | 65 |
| Night convoy | 122 | 60 |

The silver start sits near a crest. A longer initial approach left the player above the wagon, so the contact test uses an approach aligned to the slope. The controller test separately verifies vertical clearance. The ordinary Liwa race cleared all ten gates in 41.15 simulation seconds with zero resets. The solo check verifies the rivals and their bodies are removed. Testing uses an emulated GPU, skips most intermediate draws and cannot measure performance on a physical handset.

Use Python Playwright and a Chromium executable in CHROME. Run from the project directory. Add `--gpu` to use the WebGPU path.

```sh
python3 scripts/rally-study.py --mobile --size 740x360 --quality auto --region liwa --sun day --lite --sprint --medals --script scripts/car-study.js --shots pickup,wagon,buggy,solo,day,night,check --output out/contact
python3 scripts/rally-study.py --mobile --size 812x375 --quality auto --lite --sprint --medals --script scripts/sprint-study.js --shots pack,alone,again,sprint --output out/race
```
