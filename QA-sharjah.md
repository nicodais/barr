# Sharjah landmarks

In Free Roam, select a vehicle and choose Fossil Rock. The following are stylised places on the playable map. Their coordinates and proportions are designed for exploration and do not represent a geographic survey.

| Site | Local x, z in metres | What to check |
| --- | --- | --- |
| Al Madam · Buried Village | −520, 100 | A clear lane between three houses, open grilles and shutters, an exposed roof and drifts across the sills |
| Camel Rock | −140, −220 | The outcrop reads in profile from both sides. Small fragments surround the eight solid spurs. |
| Mleiha Fort | 470, 250 | Four square mudbrick towers, timber doors and a six-metre opening at each end of the yard |
| The Buried Falaj | 620, −430 | Stone inspection shafts, windblown silt and a regional story in both languages |

The two additions follow all ten existing locations in the discovery list. The fort keeps the original watchtower ID. A save in another desert retains discoveries on this map. Regional reference photos in the cards keep the original Commons credits, licence and captions identifying their subjects.

## Local verification

Run `npm run build` before `npm test`. The tests compare the locations to the actual six convoy routes, sprint and trail lanes. They also check the terrain profile, storage, bilingual credits, draw distances and the finite geometry of every site. A Rapier wagon enters the two passages at 34 m/s in the test scene. Parallel runs aimed at the houses, towers and rock must stop.

The previous Fossil Rock watchtower occupied about 1,265 KiB of geometry in a WebKit survey with `scripts/landmark-study.js`. The new fort, village and outcrop together use 956,720 bytes (934 KiB) of attribute and index buffers including both detail levels. Their distant profiles total 1,556 triangles across three draws. These figures exclude textures, programs, collision data and browser memory. All three share the existing finishes.

The following studies use the fixed-step simulation, with rasterisation at the requested views. They exercise the real save path, arrival cards and vehicle contacts. They are not frame-rate benchmarks.

```sh
python3 scripts/rally-study.py --mode 3 --region fossilrock --mobile --size 824x401 --dpr 1.5 --capture --textures --script scripts/sharjah-study.js --quality auto --phone-profile --shots street,stone,fort,profile,approach,ridge,passage,shoulder --output out/sharjah/cr-drive
python3 scripts/rally-study.py --mode 3 --region fossilrock --mobile --size 824x401 --dpr 1.5 --capture --textures --script scripts/sharjah-study.js --webkit --quality low --offline --arabic --hud --shots street,village,stone,fort,approach,ridge,passage --output out/sharjah/ar
python3 scripts/rally-study.py --mode 3 --region fossilrock --mobile --size 824x401 --dpr 1.5 --capture --textures --script scripts/sharjah-study.js --gpu --phone-profile --quality auto --lite --shots street,stone,fort,passage,approach --output out/sharjah/gpu
```

On December 30, the build, offline export and full test suite passed. In Chromium WebGL at Auto medium, the wagon crossed the village lane and fort courtyard at 49 and 51 km/h. On a separate pass the wagon started with the left wheels on the sandbank. A first 85-frame probe ended before the wagon left the slope. The extended probe kept the same 49% throttle, measured a peak roll of 0.325 rad and recorded 354 new terrain marks. The wagon exited with all four wheels on the sand at 22 km/h. The offline Arabic WebKit Low run recorded all three visits, displayed the 12-place counter and cleared both passages. The central lane stayed flat and the bank at local (−6, 8) rose 1.63 m.

The Chromium WebGPU study also passed both passages and rendered all three models at 448 × 218. The first WebGPU capture was very slow on SwiftShader, with about 59 seconds between simulation setup and the first saved view, including the location change and readback. Tests ran under contention on a software-rendering host. These runs verify behaviour and visible output only. Cold starts, frame pacing, memory pressure and thermal behaviour still need measurement on physical phones.
