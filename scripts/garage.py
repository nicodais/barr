"""Offline developer export, with Playwright and esbuild installed."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
import os, tempfile,subprocess,base64
import zipfile, struct, json
out=Path('out/vehicles')
out.mkdir(parents=True,exist_ok=True)
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 js=Path(tmp)/'export.js'
 subprocess.run(['node_modules/.bin/esbuild','scripts/export-vehicles.js','--bundle',f'--outfile={js}','--minify'],check=True)
 b=pw.chromium.launch(headless=True,executable_path=os.getenv('CHROME'))
 ctx=b.new_context(offline=True)
 p=ctx.new_page()
 p.set_default_timeout(120000)
 p.on('pageerror',lambda error:print(str(error)[:200]))
 def serve(route):
  path=urlsplit(route.request.url).path
  if path=='/game.js':
   s=Path('dist/game.js').read_text()
   assert s.count('pm(ok,sk);')==1
   route.fulfill(body=s.replace('pm(ok,sk);','ek();window.workshop={ro};'),content_type='text/javascript')
  elif path=='/':
   route.fulfill(body='<script>window.shamalAsset=p=>p</script><script src="/game.js"></script>',content_type='text/html')
  else:route.abort()
 p.route('https://garage.local/**',serve)
 p.goto('https://garage.local/',wait_until='load')
 p.add_script_tag(path=js)
 with zipfile.ZipFile('out/Shamal-0.22-Vehicles.zip','w',compression=zipfile.ZIP_DEFLATED,compresslevel=7) as z:
  for k,name in [('wagon','27-Safari-Wagon'),('pickup','54-Pickup'),('buggy','82-Dune-Buggy'),('moto','11-Desert-Bike')]:
   raw=base64.b64decode(p.evaluate('(key)=>exportShamal(key)',k))
   assert struct.unpack('<4sII',raw[:12])==(b'glTF',2,len(raw))
   doc=json.loads(raw[20:20+int.from_bytes(raw[12:16],'little')])
   assert len(doc['meshes'])>8 and all('uri' not in im for im in doc['images'])
   assert len([n for n in doc['nodes'] if n.get('name','').endswith(' spin')])==(2 if k=='moto' else 4)
   f=out/(name+'.glb')
   f.write_bytes(raw)
   z.write(f,f.name)
   print(name,len(doc['meshes']),len(doc['images']),len(raw),flush=True)
  z.writestr('README.txt','Shamal Desert Tour 0.22 | Vehicle models\n\nSamples in metres, Y up, +Z front. Wheels have separate steering and spin transforms. Body materials, decals and the default race graphics are embedded. These are static exports at rest. Dynamic suspension, dust, lights, physics, driver lean and the in-game shaders remain in the game code.\n')
 b.close()
