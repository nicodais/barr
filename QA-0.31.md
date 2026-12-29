# Scenery collision checks for Shamal 0.31

## Reproducible physics test

Run `npm run release` and `node scripts/test-scenery.mjs` after installing the dependencies. The test uses the released vehicle controller, Rapier and a level surface. It sends a wagon, pickup, buggy and bike through a clear stretch, a track stake, a bush, a watchtower foundation and a parked truck at 18 and 51 m/s. The tests also cover object height, repeated contact, a dense line of drums, resets, crawling, heading retention, a real scanned stone, route clearance and removal of collision bodies. An audio check covers rustling, a knock on rapid deceleration and limiting repeated knocks.

The wagon comparison at 51 m/s entry gave the following signed speeds at the same elapsed time. A negative value indicates a short rebound from an obstacle.

| Object | Longitudinal speed |
| --- | ---: |
| Clear ground | 177.1 km/h |
| Brush | 173.1 km/h |
| Fence stake | 172.4 km/h |
| Watchtower base | −5.7 km/h |
| Parked truck | −11.1 km/h |

## Browser tests

Use Python Playwright with Chromium, the local build, and the CHROME environment variable pointing to the browser executable. The automated driver uses the actual 60 Hz simulation. It skips most graphics work so these tests cannot establish frame rates or stability on a physical phone.

```sh
python3 scripts/rally-study.py --mobile --size 740x360 --quality auto --region liwa --sun day --script scripts/scenery-study.js --shots cameltrack,watchtower --output out/field --lite
for track in moreeb quarter festival canyon storm
do
  python3 scripts/rally-study.py --mobile --size 640x360 --quality auto --script scripts/expedition-study.js --shots finish,retry,rescue --expedition "$track" --output "out/drive-$track" --lite
done
```

The expedition checks exercise the standard courses on an intermediate collision build. Subsequent changes added sound feedback and handled the open-desert scatter layer and bird meshes. The expeditions do not use that layer. The course checks cover route completion, retry and automatic recovery. Pro variants have separate gate and geometry tests. Small props stay visible after contact. The game does not simulate object destruction.
