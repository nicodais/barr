"""Capture a reproducible Liwa drive and lighting changes from the actual renderer."""
import base64
import argparse, json, os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
a=argparse.ArgumentParser()
a.add_argument('--gpu',action='store_true')
a.add_argument('--mode',type=int,default=1)
a.add_argument('--brief',action='store_true')
a.add_argument('--water',action='store_true')
a.add_argument('--with-water',action='store_true')
a.add_argument('--offline',action='store_true')
a.add_argument('--wide',action='store_true')
a.add_argument('--quality',default='low')
a.add_argument('--output',default='out/perf')

cfg=a.parse_args()
out=Path(cfg.output);out.mkdir(exist_ok=True,parents=True)
def serve(route):
 if cfg.offline:
    assert urlparse(route.request.url).path=='/'
    return route.fulfill(path='out/Shamal-Dune-Bash.html',content_type='text/html')
 f=Path('dist')/(urlparse(route.request.url).path[1:] or 'index.html')
 route.fulfill(path=f)
with sync_playwright() as pw:
 args=['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage','--enable-precise-memory-info','--disable-background-timer-throttling','--disable-renderer-backgrounding']
 if cfg.gpu:args.extend(['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-angle=swiftshader','--use-vulkan=swiftshader','--disable-vulkan-surface'])
 b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=args,headless=True)
 page=b.new_page(viewport=dict(width=960 if cfg.wide else 440,height=540 if cfg.wide else 800),has_touch=not cfg.wide,is_mobile=not cfg.wide,device_scale_factor=1,offline=True)
 page.set_default_timeout(280000)
 errors=[]
 def capture(event):
    print('ERROR',str(event)[:2600],flush=True)
    errors.append(str(event)[:2600])
 page.on('crash',lambda p:capture('tab crashed'))
 page.on('pageerror',capture)
 page.on('console',lambda e:capture(e.text) if e.type=='error' or 'Switching to the' in e.text else None)
 page.route('https://ride.local/**',serve)
 page.add_init_script('localStorage.setItem("dune.settings.v3",JSON.stringify({muted:true,dayCycle:false,quality:'+json.dumps(cfg.quality)+'}))')
 page.goto('https://ride.local/'+('' if cfg.gpu else '?graphics=compat'),wait_until='domcontentloaded')
 page.locator('.drive-modes button').nth(cfg.mode).click()
 page.evaluate("""()=>{
    const attach=Desert.attach
    Desert.attach=async g=>{
      await attach(g);window.game=g
    }
    {
      const raf=requestAnimationFrame
      window.requestAnimationFrame=cb=>cb.length?1:raf(cb)
    }
 }""")
 page.locator('.showcase .carselect-go').first.click()
 page.wait_for_function('window.game&&!game.choosing',polling=500)
 api=page.evaluate('document.documentElement.dataset.graphics')
 print('Started',api,cfg.quality,flush=True)
 assert api==('webgpu' if cfg.gpu else 'webgl')
 page.evaluate("""()=>{
    const g=game,r=g.rig.renderer,c=g.chase.camera
    const draw=Desert.draw,render=r.render.bind(r)
    Desert.draw=()=>{}; r.render=()=>{}
    g.input.update=()=>{}
    window.drive=(frames,throttle=0,steer=0,brake=0)=>{
      for(let i=0;i<frames;i++){
        g.input.vehicle={...g.input.vehicle,throttle,steer,brake,handbrake:0}
        g.frame(g.lastTime+1000/30+.0001)
      }
    }
    window.shoot=async()=>{
      r.render=render
      r._nodes?.nodeFrame?.update()
      draw()
      const uri=r.domElement.toDataURL('image/jpeg',.96)
      await r.backend?.device?.queue?.onSubmittedWorkDone()
      r.render=()=>{}
      return [uri, [g.tier,Math.round(g.vehicle.telemetry.speedKph),g.visualContacts.filter(w=>w.contact).length,g.timeOfDay.state.night,g.terrain.surface.marks.size]]
    }
    drive(104)
 }""")
 def snap(name):
    uri,stats=page.evaluate('shoot()')
    (out/(name+'.jpg')).write_bytes(base64.b64decode(uri.split(',')[1]))
    print(name,stats,flush=True)
    assert not errors,errors[:1]
 if not cfg.water:
    snap('idle')
    page.evaluate('drive(65,1)')
    snap('rush')
    if not cfg.brief:
       page.evaluate('drive(17,1,-.6)')
       snap('drift')
    page.evaluate("game.timeOfDay.time=.965;game.timeOfDay.evaluate();drive(6)")
    snap('night')
    if not cfg.brief:
       page.evaluate("game.timeOfDay.time=.41;game.timeOfDay.evaluate();drive(4)")
       snap('day')
       page.evaluate("game.timeOfDay.time=.128;game.timeOfDay.evaluate();drive(4)")
       snap('dawn')
 if cfg.water or cfg.with_water:
    page.evaluate('game.timeOfDay.time=.29;game.timeOfDay.evaluate()')
    print(page.evaluate("""()=>{
       const g=game,m=g.rig.scene.getObjectByName('Oasis pool')
       m.geometry.computeBoundingBox()
       const pos=m.geometry.boundingBox.getCenter(g.curPos.clone()), y=m.geometry.boundingBox.max.y
       g.placeOnCourse(pos.x+5,pos.z-8,0,0)
       drive(55)
       const c=g.chase.camera
       c.position.set(pos.x+1.35,y+1.83,pos.z-4.4)
       c.lookAt(pos.x,y,pos.z)
       c.updateMatrixWorld()
       return [pos.toArray(),g.groundAt(pos.x,pos.z),y]
    }"""),flush=True)
    snap('oasis')
    assert page.evaluate("game.rig.scene.getObjectByName('Oasis pool').material.type") in ('ShaderMaterial','MeshBasicNodeMaterial')
 page.wait_for_timeout(250)
 assert not errors,errors[:1]
 print('Passed',flush=True)
 b.close()
