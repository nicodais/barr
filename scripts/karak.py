"""End-to-end Karak checks. Serve only local files, with optional sampled rasterization."""
import argparse,os,base64
from urllib.parse import urlparse
from pathlib import Path
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser()
for flag in ['render','gpu','offline','ar','long','menu','wadi']:
    parser.add_argument('--'+flag,action='store_true')
parser.add_argument('--out',default='out/karak')
parser.add_argument('--root',default='dist')
args=parser.parse_args()
out=Path(args.out)
out.mkdir(parents=True,exist_ok=True)
def serve(route):
    path=urlparse(route.request.url).path
    if args.offline:
        assert path=='/',path
        route.fulfill(path='out/Shamal-Dune-Bash.html',content_type='text/html')
    else:
        route.fulfill(path=Path(args.root)/(path[1:] or 'index.html'))
with sync_playwright() as pw:
    flags=['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage']
    if args.gpu: flags+=['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-angle=swiftshader','--use-vulkan=swiftshader','--disable-vulkan-surface']
    b=pw.chromium.launch(headless=True,executable_path=os.getenv('CHROME'),args=flags)
    p=b.new_page(viewport=dict(width=390,height=844),has_touch=True,is_mobile=True,offline=True,device_scale_factor=1)
    p.set_default_timeout(360000)
    errors=[]
    p.on('pageerror',lambda e:(print(str(e)[:360],flush=True),errors.append(str(e)[:360])))
    p.on('console',lambda e:errors.append(e.text[:260]) if e.type=='error' else None)
    p.route('https://ride.local/**',serve)
    p.add_init_script("""localStorage.setItem('dune.settings.v3',JSON.stringify({muted:true,quality:'auto',dayCycle:false}));
        localStorage.setItem('shamal.options.mode','sport');
        Object.defineProperty(navigator,'canShare',{configurable:true,value:x=>Boolean(x.files?.length)});
        Object.defineProperty(navigator,'share',{configurable:true,value:async x=>window.shared=x})""")
    if args.ar:p.add_init_script("localStorage.setItem('shamal.options.language','ar')")
    p.goto('https://ride.local/?mode=karak'+('&terrain=wadi' if args.wadi else '')+('' if args.gpu else '&graphics=compat'), wait_until='domcontentloaded')
    def size(w,h):
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(130)
    def snap(name):
        p.screenshot(path=out/(name+'.jpg'),type='jpeg',quality=92,animations='disabled')
    assert p.locator('.karak-tab').get_attribute('aria-pressed')=='true'
    if args.wadi:assert p.locator('.wadi-tile.is-active').count()==1
    p.locator('.drive-modes button').nth(2).tap()
    assert not p.locator('.wadi-tile').is_visible()
    p.locator('.karak-tab').tap()
    assert p.locator('.drive-modes [aria-pressed=true]').count()==1
    assert p.locator('.karak-tab').get_attribute('aria-pressed')=='true'
    p.keyboard.press('ArrowDown')
    assert p.locator('.drive-modes button').nth(0).get_attribute('aria-pressed')=='true'
    p.keyboard.press('ArrowUp')
    assert p.locator('.karak-tab').get_attribute('aria-pressed')=='true'
    if args.wadi:
        p.locator('.wadi-tile').tap()
        p.keyboard.press('ArrowRight')
        assert not p.locator('.wadi-tile.is-active').count()
        p.keyboard.press('ArrowLeft')
        assert p.locator('.wadi-tile.is-active').count()==1
    p.evaluate('document.fonts.ready')
    dims=[(390,844),(320,496),(844,390),(568,320),(1440,900),(476,639),(280,370),(360,483),(412,695)]
    for w,h in dims if args.menu else dims[:1]:
        size(w,h)
        data=p.evaluate("""()=>[...document.querySelectorAll('.drive-modes button')].filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>b.textContent)""")
        if data:print('mode overflow',w,h,data,flush=True)
        layout=p.evaluate("""()=>{
            const buttons=[...document.querySelectorAll('.home-layout button')]
            if(buttons.length!==2)return ['Missing control options']
            return buttons.filter(el=>{
               const r=el.getBoundingClientRect()
               return r.height<44||r.width<44||r.x<0||r.right>innerWidth+.01||r.top<0||r.bottom>innerHeight+.01||
                 el.scrollWidth>el.clientWidth+1||!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
            }).map(el=>el.textContent)
        }""")
        if layout:errors.append((w,h,layout))
        snap('home'+str(w))
    if args.menu:
        for w,h in [(390,844),(320,496),(844,390),(568,320),(480,320),(360,483),(1024,768)]:
            size(w,h)
            for i in range(5):
                p.locator('.drive-modes button').nth(i).click(timeout=3500)
                p.wait_for_timeout(60)
                ok=p.evaluate("""()=>{
                     const els=document.querySelectorAll('.home-layout button,.showcase .carselect-go')
                     return els.length>=3&&Array.from(els).every(el=>{
                       const r=el.getBoundingClientRect()
                       return r.top>=0&&r.bottom<=innerHeight+.05&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
                     })
                }""")
                if not ok:
                    errors.append(('layout or start',w,h,i))
                    snap('bad'+str(w)+'-'+str(i))
                elif i==0 and w in [390,568]:snap('tour'+str(w))
        print('Menu checked',errors,flush=True)
        assert not errors,errors
        b.close()
        raise SystemExit
    size(390,844)
    p.evaluate("""()=>{
        const attach=Desert.attach
        Desert.attach=async g=>{await attach(g);window.game=g}
        const raf=requestAnimationFrame
        window.requestAnimationFrame=cb=>cb.length?1:raf(cb)
    }""")
    p.locator('.showcase .carselect-go').first.tap()
    p.wait_for_function('window.game&&!game.choosing',polling=300)
    api=p.evaluate('document.documentElement.dataset.graphics')
    assert api==('webgpu' if args.gpu else 'webgl')
    print('Loaded',api,flush=True)
    assert p.evaluate('!!game.karak.route')==args.wadi
    if args.wadi:
        assert p.evaluate('game.rig.scene.getObjectByName("Wadi Sabr").children.length===12')
    p.evaluate("""()=>{
      const g=game,r=g.rig.renderer,paint=r.render.bind(r)
      r.render=()=>{}
      window.spin=(frames,throttle=0,steer=0,brake=0)=>{
        g.input.update=()=>{g.input.vehicle={...g.input.vehicle,throttle,steer,brake,handbrake:0}}
        for(let i=0;i<frames;i++)g.frame(g.lastTime+1000/30+.00001)
        return g.karak.run
      }
      window.draw=async()=>{
        r.render=paint;r._nodes?.nodeFrame?.update();spin(1);r.render=()=>{}
        // Read the presented frame before SwiftShader discards the surface.
        const jpeg=r.domElement.toDataURL("image/jpeg",.96)
        await r.backend?.device?.queue.onSubmittedWorkDone()
        return jpeg
      }
      spin(15)
    }""")
    def raster(name):
        from PIL import Image, ImageStat
        data=p.evaluate('draw()')
        raw=out/(name+'-scene.jpg')
        raw.write_bytes(base64.b64decode(data.split(',')[1]))
        with Image.open(raw) as image:
            assert max(ImageStat.Stat(image).stddev)>10,'Empty frame'
        # Keep this frame visible beneath the HTML controls during a paused screenshot only.
        p.evaluate("""data=>{game.rig.renderer.domElement.style.backgroundImage='url('+data+')'}""",data)
    if args.render:raster('ready')
    snap('ready')
    assert p.evaluate('game.karak.run.time===0&&game.karak.run.tea===1')
    p.evaluate('spin(80,1)')
    assert p.evaluate('game.karak.run.distance>1')
    if args.render:raster('drive')
    snap('drive')
    p.evaluate('game.menu.toggle();spin(1)')
    before=p.evaluate('game.karak.run.time')
    assert p.evaluate('spin(40).time')==before
    p.evaluate('game.menu.toggle();spin(1)')
    for w,h in dims:
        size(w,h)
        issues=p.evaluate("""()=>{
          const visible=[...document.querySelectorAll('.karak-hud, .touch-chip,.menu-button')].filter(b=>b.offsetWidth>0)
          const rects=visible.map(b=>b.getBoundingClientRect())
          return rects.filter((a,i)=>a.x<0||a.right>innerWidth||rects.slice(i+1).some(b=>a.x<b.right&&b.x<a.right&&b.y<a.bottom&&a.y<b.bottom))
        }""")
        if issues:errors.append(('overlap',w,h))
        if w in [320,844,1440]:snap('dash'+str(w))
    print('Checked dashboard',errors[:2],flush=True)
    size(390,844)
    if args.long:
        p.evaluate('game.restartRun(true)')
        for i in range(12):
            result=p.evaluate('spin(150,1)')
            if result['status']=='empty':break
    else:
        result=p.evaluate('game.karak.run.tea=.00005;spin(85,1,1)')
    print('Spill',result['status'],result['time'],result['distance'],flush=True)
    assert result['status']=='empty'
    p.locator('.k-art img').wait_for()
    snap('empty')
    p.locator('.k-share').tap()
    shared=p.evaluate('''()=>[shared.text,shared.files[0].type,shared.files[0].size]''')
    assert shared[1]=='image/png' and shared[2]>40000 and 'https://' not in shared[0],shared
    if args.wadi:
        assert ('وادي الصبر' if args.ar else 'Wadi Sabr') in shared[0]
        assert p.evaluate('Number(localStorage.getItem("shamal.karak.best.wadi"))===game.karak.run.metres')
    print('Share received',shared,flush=True)
    with p.expect_download() as capture:
        p.locator('.k-save').tap()
    capture.value.save_as(out/'empty.png')
    p.locator('.k-retry').tap()
    assert p.evaluate('spin(3).status==="ready"&&game.karak.run.tea===1&&game.karak.run.distance===0')
    if args.long and args.wadi:
        # Follow the centre using analog controls on the real vehicle.
        # A restart must clear the gate index as well as the glass and clock.
        assert p.evaluate('game.karak.route.next===0&&game.karak.route.high===0')
        result=p.evaluate("""()=>{
          const g=game
          for(let i=0;i<1803;i++){
            const v=g.vehicle.telemetry.speedKph,q=g.curQuat
            const target=Desert.wadi.point(g.karak.route.s+Math.max(8,v*.25))
            const desired=Math.atan2(target.x-g.curPos.x,target.z-g.curPos.z)
            const angle=desired-Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y))
            const steer=Math.max(-.7,Math.min(.7,Math.atan2(Math.sin(angle),Math.cos(angle))*1.3))
            spin(1,v<30?.38:0,steer,v>35?.55:0)
          }
          return g.karak.run
        }""")
        assert p.evaluate('game.karak.route.next>=8')
        assert result['distance']>450 and .65<=result['tea']<=1
    elif args.long:
        result=p.evaluate("""()=>{for(let i=0;i<1803;i++){const v=game.vehicle.telemetry.speedKph;spin(1,v<55?.55:0,0,v>64?.65:0)}return game.karak.run}""")
    else:
        result=p.evaluate('spin(90,1);game.karak.run.time=59.98;spin(3,1)')
    print('Timer',result['status'],result['time'],result['distance'],result['tea'],flush=True)
    assert result['status']=='timeout' and result['time']==60
    p.locator('.k-art img').wait_for()
    p.locator('.k-share').tap()
    assert p.evaluate('shared.files[0].name.includes(Math.floor(game.karak.run.distance)+"m")')
    for w,h in dims:
        size(w,h)
        if w in [390,320,568,844,1440]:snap('end'+str(w))
        if p.evaluate("""()=>[...document.querySelectorAll('.k-actions button')].some(b=>b.getBoundingClientRect().right>innerWidth+.1||!b.offsetWidth)"""):errors.append(('unreachable',w,h))
    p.evaluate('delete navigator.share')
    p.locator('.k-share').tap()
    assert p.locator('.k-networks').is_visible()
    snap('fallback')
    p.locator('.k-retry').tap()
    assert p.evaluate('spin(2).status==="ready"')
    assert not errors,errors
    print('Passed',flush=True)
    b.close()
