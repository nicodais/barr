"""Reproducible drive comparisons. Real physics, no network requests.
Render requested poses on the live scene to shorten SwiftShader turnaround."""
import argparse, json, os, base64, time
from pathlib import Path
from urllib.parse import urlparse
from start_menu import choose
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
for flag in ['gpu','offline','mobile','hud','arabic','audio','capture','lite','sprint','touchslide','trial','medals','side','series','hudonly','layouts']:
    parser.add_argument('--'+flag, action='store_true')
parser.add_argument('--textures',action='store_true',help='Expose texture allocation estimates to the study script')
parser.add_argument('--webkit',action='store_true',help='Capture WebGL gameplay with Playwright WebKit')
parser.add_argument('--touchcycles',action='store_true',help='Two-thumb slide plus 400 pedal switches over five mobile layouts')
parser.add_argument('--reverse',action='store_true',help='Check button braking through a stop and back into reverse')
parser.add_argument('--taps',action='store_true',help='Test native taps and held pointer cancellation on rotation in WebKit or Chromium')
parser.add_argument('--restarts',type=int,default=0,help='Test Dune Bash region changes, five-second tows, input and retained resources in one tab')
parser.add_argument('--phone-profile',action='store_true',help='Simulate 8 logical cores and 8 GB device memory to exercise medium Auto and WebGPU on software runners')
parser.add_argument('--quality',default='low')
parser.add_argument('--order',type=int,choices=(0,1,2),help='Select a Karak Rush opening delivery in the live menu')
parser.add_argument('--wild-trail',action='store_true',help='Select a shuffled Trail Hunt with an optional gold flag')
parser.add_argument('--code',default='',help='Load a shared Karak route code')
parser.add_argument('--daily-shift',action='store_true',help='Select the daily delivery board')
parser.add_argument('--cold',action='store_true',help='Measure from the first frame without settling the car')
parser.add_argument('--mode',type=int,default=1)
parser.add_argument('--car',default='wagon')
parser.add_argument('--expedition',choices=['moreeb','quarter','festival','canyon','storm'])
parser.add_argument('--ultra',action='store_true')
parser.add_argument('--daily',action='store_true')
parser.add_argument('--region',default='liwa')
parser.add_argument('--size',default='')
parser.add_argument('--dpr',type=float,default=1)
parser.add_argument('--sun',default='sunset')
parser.add_argument('--shots',default='start,rush,track,bend,side,canopy,lee')
parser.add_argument('--root',default='dist',help='Frozen web build for repeatable multi-route runs')
parser.add_argument('--output',default='out/rally')
parser.add_argument('--script')
parser.add_argument('--render-on',default='',help='Only rasterize selected named stages')
parser.add_argument('--card',action='store_true',help='Verify a local result card and split panel')
parser.add_argument('--probe',action='store_true',help='Instrument the original terrain sampler for atlas comparison')
cfg=parser.parse_args()
trace_drive = Path(cfg.script or '').name in ('mobile-route-study.js', 'cold-drive-study.js')
if cfg.restarts:
    if cfg.restarts<0 or not cfg.mobile or cfg.mode!=1 or cfg.gpu or cfg.region not in ('liwa','fossilrock','badayer','lahbab'):
        parser.error('Restarts require --mobile --mode 1 with a desert region and WebGL')
    cfg.textures=True
if cfg.webkit and (cfg.gpu or cfg.touchslide or cfg.touchcycles):
    parser.error('WebGPU launch flags and CDP multi-touch require Chromium')
out=Path(cfg.output)
out.mkdir(exist_ok=True, parents=True)
def load(route):
    url=urlparse(route.request.url)
    # WebKit also routes the standalone game's in-memory blobs. These
    # resolve inside the current page, including its local fonts and scans.
    if cfg.offline and route.request.url.startswith('blob:https://ride.local/'):
        return route.continue_()
    if url.hostname!='ride.local':return route.abort()
    if cfg.offline:
        assert url.path=='/'
        return route.fulfill(path='out/Shamal-Dune-Bash.html',content_type='text/html')
    if cfg.probe and url.path=='/game.js':
        # Expose the unmodified tyre query only in this instrumented test.
        code=(Path(cfg.root)/'game.js').read_text()
        hook='window.Desert.ground=KA;'
        assert code.count(hook)==1
        return route.fulfill(body=code.replace(hook,hook+'window.terrainProbe=DE;'),content_type='application/javascript')
    route.fulfill(path=Path(cfg.root)/(url.path[1:] or 'index.html'))
def log(*args):
    print(*args,flush=True)

def setup(browser):
    wh=cfg.size or ('390x844' if cfg.mobile else '1088x612')
    w,h=map(int,wh.split('x'))
    page=browser.new_page(viewport={'width':w,'height':h},has_touch=cfg.mobile,
                          is_mobile=cfg.mobile,device_scale_factor=cfg.dpr,offline=not cfg.webkit)
    if cfg.textures:page.add_init_script(path='scripts/texture-budget.js')
    if cfg.restarts:page.add_init_script(path='scripts/restart-probe.js')
    if cfg.phone_profile:
        page.add_init_script("Object.defineProperties(navigator,{hardwareConcurrency:{value:8},deviceMemory:{value:8}})")
    page.set_default_timeout(420000)
    page.on('crash',lambda _:failure('tab crashed'))
    page.on('pageerror',failure)
    page.on('requestfailed',lambda r:log('Request failed',r.resource_type,r.url[:100],r.failure))
    page.on('console',lambda e:failure(e.text+' '+e.location.get('url','')[:100]) if e.type=='error' or 'Switching to the' in e.text else None)
    # Desktop WebKit rejects even intercepted navigation with offline=True.
    # Intercept every request, and abort all non-local hosts in load().
    page.route('**/*' if cfg.webkit else 'https://ride.local/**',load)
    page.add_init_script("""localStorage.setItem('dune.settings.v3',JSON.stringify("""+
        json.dumps(dict(muted=not cfg.audio,dayCycle=False,quality=cfg.quality))+"""))
        localStorage.setItem('shamal.drive.time',JSON.stringify('"""+cfg.sun+"""'))""")
    if cfg.ultra:page.add_init_script("localStorage.setItem('shamal.ultra','1')")
    if cfg.trial or (not cfg.medals and (cfg.script or '').endswith(('/race-line.js','/sprint-study.js'))):
        page.add_init_script("localStorage.setItem('shamal.sprint.medalRivals','off')")
    if cfg.medals:page.add_init_script("localStorage.setItem('shamal.sprint.medalRivals','on')")
    if cfg.arabic:page.add_init_script("localStorage.setItem('shamal.options.language','ar')")
    page.goto('https://ride.local/?perf='+str(int(cfg.touchslide or cfg.touchcycles))+('' if cfg.gpu else '&graphics=compat')+('&challenge='+cfg.code if cfg.code else ''),wait_until='domcontentloaded')
    event=('expedition' if cfg.expedition else 'daily' if cfg.daily else 'sprint' if cfg.sprint else
           ('bash' if cfg.mode==1 else 'roam') if (cfg.side or cfg.series and cfg.mode in [1,3]) else cfg.mode)
    choose(page,event,'wagon' if cfg.daily else cfg.car,cfg.series)
    if cfg.wild_trail:
        page.locator('.shuffle-hunt').click()
    if cfg.daily_shift:
        page.locator('.dispatch-tabs button').nth(1).click()
    if cfg.order is not None:
        assert cfg.mode==4 and cfg.region=='delivery' and not cfg.daily
        page.locator('.dispatch-job').nth(cfg.order).click()
    if cfg.mode==4 and cfg.region!='delivery' and not cfg.daily:
        page.locator('.dispatch-tabs button').last.click()
    if cfg.mode==4 and cfg.region=='wadi' and not cfg.daily:
        page.locator('.wadi-tile').click()
    elif cfg.mode in (1,3,4) and not cfg.expedition and not cfg.daily:
        tile=page.locator('.mapselect-card[data-value="'+cfg.region+'"]')
        if tile.count() and tile.first.is_visible():tile.first.click()
    page.evaluate("""()=>{
        const attach=Desert.attach
        Desert.attach=async g=>{await attach(g);window.game=g}
        const raf=requestAnimationFrame
        window.requestAnimationFrame=cb=>cb.length?1:raf(cb)
    }""")
    if trace_drive:
        # This drive has a scripted clock, unlike launch-study.py. Measure
        # the user wait before the first tick rather than timing page setup.
        page.evaluate("""()=>{
            let tap
            window.addEventListener('click', e=>{
                if(e.target.closest('.start-drive')) tap=performance.now()
            },true)
            const attach=Desert.attach
            Desert.attach=async function(g){
                await attach(g)
                const start=g.start
                g.start=function(){
                    window.driveStartMs=performance.now()-tap
                    return start.apply(this,arguments)
                }
            }
        }""")
    if cfg.hud:
        page.screenshot(path=out/'home.jpg',type='jpeg',quality=95,animations='disabled')
    if (cfg.script or '').endswith('/club-study.js'):
        page.locator('.summit-open').click()
        page.locator('.hub-part button').nth(0).click()
        page.locator('.hub-part button').nth(2).click()
        page.locator('.hub-livery button').nth(1).click()
        page.locator('.hub-plate input').fill('13789')
        if cfg.hud:page.screenshot(path=out/'workshop.jpg',type='jpeg',quality=95,animations='disabled')
        page.locator('.basecamp .hub-go').click()
    if cfg.expedition:
        page.locator('.trip-options button').nth(['moreeb','quarter','festival','canyon','storm'].index(cfg.expedition)).click()
        if cfg.hud:page.screenshot(path=out/'trip.jpg',type='jpeg',quality=95,animations='disabled')
    elif cfg.daily and cfg.hud:
        page.screenshot(path=out/'daily.jpg',type='jpeg',quality=95,animations='disabled')
    page.locator('.start-drive').click()
    page.wait_for_function('window.game&&!game.choosing',polling=400)
    assert page.evaluate('game.settings.vehicle.body')==('wagon' if cfg.daily else cfg.car)
    assert page.evaluate("!game.director&&!game.subtitles&&!document.querySelector('.radio,.start-menu')")
    page.wait_for_timeout(240)
    graphics=page.evaluate('document.documentElement.dataset.graphics')
    assert graphics==('webgpu' if cfg.gpu else 'webgl')
    return page

SIMULATION="""async cfg=>{
  const g=game,r=g.rig.renderer,c=g.chase.camera
  const draw=Desert.draw,render=r.render.bind(r)
  Desert.draw=()=>{};r.render=()=>{}
  if(cfg.audio) await g.audio.unlock()
  if(cfg.lite)r.setDrawingBufferSize(innerWidth,innerHeight,448/Math.max(innerWidth,innerHeight))
  window.controlsUpdate=g.input.update.bind(g.input)
  if(cfg.order!=null && g.karak?.run?.target!==Desert.delivery?.offers[cfg.order])throw Error('Wrong opening delivery')
  g.input.update=()=>{}
  window.logbook=[]
  window.drive=(frames,throttle=0,steer=0,brake=0,handbrake=0,hz=30)=>{
    for(let i=0;i<frames;i++){
      g.input.vehicle={...g.input.vehicle,throttle,steer,brake,handbrake}
      g.frame(g.lastTime+1000/hz+.0001)
      const t=g.vehicle.telemetry,p=g.curPos,d=g.terrain.surface
      if(!g.running||!Number.isFinite(p.y))throw Error('Game stopped')
      logbook.push([p.x,p.y,p.z,t.speedKph,t.slipAngle,t.wheelsOnGround,t.rollAngle,t.pitchAngle,t.verticalSpeed, t.surfaceSoftness, d.marks.size,g.stats.jumpBest,g.stats.driftBest].map(v=>Math.round(v*1000)/1000))
    }
  }
  window.light=(n)=>{g.timeOfDay.time=n;g.timeOfDay.evaluate()}
  window.orbit=(x,y,z,tx=0,ty=0,tz=0,angle=58)=>{
    const p=g.renderPos, f=g.forward.clone().setY(0).normalize()
    const vec=(u,v,w)=>p.clone().set(p.x+f.z*u+f.x*w,p.y+v,p.z-f.x*u+f.z*w)
    c.position.copy(vec(x,y,z))
    c.position.y=Math.max(c.position.y,g.groundAt(c.position.x,c.position.z)+.23)
    c.lookAt(vec(tx,ty,tz));c.fov=angle;c.updateProjectionMatrix();c.updateMatrixWorld()
  }
  let saved
  window.pose=(...args)=>{saved=[c.position.clone(),c.quaternion.clone(),c.fov];orbit(...args)}
  window.restoreCamera=()=>{if(saved){c.position.copy(saved[0]);c.quaternion.copy(saved[1]);c.fov=saved[2];c.updateProjectionMatrix();c.updateMatrixWorld();saved=null}}
  window.inspectFrame=(report)=>{
    r.render=report
    try{ draw() }finally{ r.render=()=>{} }
  }
  window.liveFrame=async fn=>{
    const noop=Desert.draw
    try{
      r.render=render
      r._nodes?.nodeFrame?.update()
      Desert.draw=draw
      fn()
      await r.backend?.device?.queue?.onSubmittedWorkDone()
    }finally{r.render=()=>{};Desert.draw=noop}
  }
  window.shoot=async()=>{
    try{
      r.render=render
      r._nodes?.nodeFrame?.update()
      draw()
      const uri=r.domElement.toDataURL('image/jpeg',.97)
      await r.backend?.device?.queue?.onSubmittedWorkDone()
      return [uri,logbook.at(-1)]
    }finally{r.render=()=>{}}
  }
  if(!cfg.cold) drive(108)
  logbook.length=0
  return [g.tier,g.settings.region,g.settings.vehicle.body,g.settings.duneBash,!!g.karak,[r.domElement.width,r.domElement.height]]
}"""

start=time.monotonic()
errors=[]
def failure(e):
    if len(errors)<2:log('ERROR',str(e)[:1500])
    errors.append(str(e)[:200])
with sync_playwright() as pw:
    flags=['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage',
           '--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-precise-memory-info']
    if cfg.gpu: flags+=['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-angle=swiftshader','--use-vulkan=swiftshader','--disable-vulkan-surface']
    if cfg.webkit:
        b=pw.webkit.launch(executable_path=pw.webkit.executable_path,headless=True)
    else:
        b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=flags,headless=True)
    p=setup(b)
    ev=p.evaluate
    log('Started', ev(SIMULATION,vars(cfg)),round(time.monotonic()-start,1))
    def snap(name,pose=None,force=False):
        if not force and name not in cfg.shots.split(','):return
        if pose:ev('pose('+','.join(map(str,pose))+')')
        uri,stats=ev('shoot()')
        (out/(name+'.jpg')).write_bytes(base64.b64decode(uri.split(',')[1]))
        if cfg.hud:
            # A paused WebKit canvas can present the previous WebGL frame,
            # and WebGPU can clear it. Layer the exact frame we just saved
            # between the canvas and the live HUD without advancing physics.
            if cfg.webkit or cfg.gpu:
                ev("""async src=>{
                    const frame=new Image()
                    frame.id='study-frame'
                    frame.style.cssText='position:fixed;inset:0;width:100%;height:100dvh;pointer-events:none'
                    frame.src=src
                    await frame.decode()
                    game.rig.renderer.domElement.after(frame)
                }""",uri)
            try:
                p.screenshot(path=out/(name+'-hud.jpg'),type='jpeg',quality=95,animations='disabled')
            finally:
                if cfg.webkit or cfg.gpu:ev("document.getElementById('study-frame').remove()")
        if pose:ev('restoreCamera()')
        log(name,stats,round(time.monotonic()-start,1))
        assert not errors,errors[:1]
    if cfg.restarts:
        from restart_check import check_restarts
        check_restarts(p,log,cfg,out)
    elif cfg.layouts:
        from event_layout import check_layouts
        check_layouts(p,out,log)
    elif cfg.reverse:
        from touch_slide import reverse_button
        reverse_button(p,log,cfg.webkit,out)
    elif cfg.taps:
        from touch_slide import tap_controls
        tap_controls(p,log)
    elif cfg.touchslide or cfg.touchcycles:
        import sys
        sys.dont_write_bytecode=True
        from touch_slide import two_thumbs
        two_thumbs(p,log,snap,cfg.shots.split(',') if cfg.capture else [],cfg.touchcycles)
    elif cfg.script:
        if trace_drive:
            ev(Path(__file__).with_name('route-programs.js').read_text())
        ev(Path(cfg.script).read_text())
        for name in cfg.shots.split(','):
            if not name:continue
            if cfg.script.endswith('/grid-frame-study.js'):
                width,height=map(int,name.split('-')[0].split('x'))
                p.set_viewport_size(dict(width=width,height=height))
                p.wait_for_timeout(180)
            detail=ev('name=>window.stage(name)',name)
            if trace_drive:
                wait=ev('window.driveStartMs')
                assert wait and wait>0, 'Start was not observed'
                (out/'drive-summary.json').write_text(json.dumps(dict(startMs=wait,route=name,report=detail),indent=2))
            if detail:log(name,detail)
            if cfg.script.endswith("/race-line.js") or (cfg.script.endswith("/haze-study.js") and name==cfg.shots.split(",")[0]):
                data=ev("window.raceData")
                if data:(out/(name+".json")).write_text(json.dumps(data))
            if cfg.capture or name in cfg.render_on.split(','):snap(name,force=True)
            elif cfg.hudonly:p.screenshot(path=out/(name+'-hud.jpg'),type='jpeg',quality=93,animations='disabled')
            if cfg.card and name in ['finish','sprint']:
                from result_check import check_report
                check_report(p,out,'side')
    else:
        snap('start')
        ev('drive(65,1)')
        snap('rush')
        snap('track',[-.38,-.35,-4.74,.81,-.68,-2.38,49])
        ev('drive(14,.95,-.63,0,.55)')
        snap('bend')
        snap('side',[-6.1,.38,-4.75,0,0,-1.1,53])
        snap('canopy',[5.73,2.1,3.7,0,.22,-1.16,56])
        ev('drive(9,.89,.22)')
        snap('lee')
        ev('drive(85,1)')
        snap('air')
        ev('drive(138,1)')
        snap('bowl')
    (out/'trajectory.json').write_text(json.dumps(ev('logbook')))
    if trace_drive:
        wheels=ev('window.wheelLog')
        if wheels:
            (out/'wheels.json').write_text(wheels)
    p.wait_for_timeout(450)
    assert not errors, errors[:1]
    log('Passed',round(time.monotonic()-start,1))
    b.close()
