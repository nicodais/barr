# Shamal 0.30 testing notes

The tests used Chromium on Linux with SwiftShader, automated physics inputs, touch-sized viewports and networking disabled. Several browser cases ran on successive builds while tuning the release. Scripted runs skip most 3D draws between screenshots. The time column uses the simulation clock and excludes loading. It measures whether a route can be completed. It does not measure frame rate, battery drain, or actual phone stability.

## Expedition tests

The automated driver followed the route from each start. After a finish the test restarted, moved the vehicle outside the boundary and checked that recovery put the vehicle inside the road with a three-second penalty.

| Route | Gates | Time | Notes |
| --- | ---: | ---: | --- |
| Moreeb Dune | 7 | 22.1 s | Climbed the full 219 m rise. |
| Desert Festival | 9 | 39.4 s | Ran at night with WebGPU. Time shown before the style discount. |
| Empty Quarter | 12 | 76.8 s | The initial drive had 67% fuel left. Increased full-throttle consumption after that run. |
| The Canyon | 13 | 69.2 s | The first test hit an unrelated rock near 488 m. Removed free-roam rock collisions from expeditions. Rerun cleared the route. |
| Storm Chaser | 11 | 54.6 s | Kept ahead of the moving front. Wing opacity and mapping subsequently adjusted. |

`node scripts/test-expedition.mjs` checks all ten route variants, gate order, out-of-bounds recovery, fuel exhaustion, storm failure, credits, persistence, weekly stock tuning and the replay selection window. `node scripts/expedition-art-test.mjs` covers both device tiers, normal and Pro, load and disposal, road clearance, triangle and draw-call counts. Timed browser drives use the standard variants.

## Controls, sand and audio

`node scripts/test-dig.mjs` runs the real Rapier vehicle controller on level loose sand for all four body types at 15 and 35 psi. It checks the initial resistance of a deep pocket, straight-line deviation, subsequent steering, reset state and landings. All elevations and forces refer to game units. Earlier test scripts check drift reversals, scoring, slopes, wheel flex, print continuity, conservation of slumped material and replay state.

`node scripts/audio-test.mjs` checks the new sample bank, mix profiles, voice limits, mute and loading failures. The source of the recordings is documented in `assets/field/audio-credits.md`. This is a mix of field recordings and synthesis.

## Reproducing the browser checks

The Explore checks passed for all three tabs in English and Arabic at 320 × 640, 667 × 320, 390 × 844, 812 × 375 and 1280 × 720. They check visible controls for overlap, horizontal bounds and text overflow. The guide checks covered 40 layouts and verified both download formats. The offline Daily Cup run produced a 540 × 960 MP4 that Chromium decoded successfully. Closing playback returned to the result screen.

Install Python Playwright and point CHROME at a compatible Chromium executable. Run from the game directory after `npm run release`. Use a different output directory per test. These scripts exercise only a local copy.

```sh
python3 scripts/menus30.py
python3 scripts/guide.py --zip
python3 scripts/rally-study.py --mobile --size 640x360 --quality auto --script scripts/expedition-study.js --shots finish,retry,rescue --expedition canyon --output out/canyon
python3 scripts/rally-study.py --offline --mode 4 --daily --mobile --size 390x844 --quality auto --script scripts/story-study.js --shots ready,drive,result,story --capture --hud --output out/story
python3 scripts/rally-study.py --mobile --size 812x375 --quality auto --sun day --script scripts/club-study.js --shots start,cab,drag,side,menu --capture --hud --gpu --output out/cabin
```

The Daily Cup browser case accelerates the timer to the final fraction of a second after the first few seconds of driving. The video check waits for the recorder, loads the resulting local video into a browser decoder, checks 9:16 dimensions and confirms that closing replay restores the result. The browser share sheet and actual posting to social media are outside this test.

## Before commercial release

Test repeated 20-minute sessions on Android Chrome and iOS Safari, including portrait and landscape, switching apps during export, pressure changes, loss of graphics context and returning from sleep. Log frame times and resident memory on the actual phones. Check the unsigned Windows preview on a clean machine, including WebView2 runtime availability, controller hot-plug, offline storage and recovery. Run Steamworks testing only with a licensed SDK and a developer App ID. Verify the commercial rights to all materials in the supplied base game. No online multiplayer or global leaderboards were added.
