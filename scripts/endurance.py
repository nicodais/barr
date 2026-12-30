"""Sustained drive. Use the real scene, audio, physics, material updates and
simulation clock. By default omit rasterization to isolate JavaScript costs.
Pass --render for periodic GPU frames or --continuous for a real-time run."""
import argparse, json, os, time
from pathlib import Path
from urllib.parse import urlparse
from start_menu import choose
from playwright.sync_api import sync_playwright
a=argparse.ArgumentParser()
a.add_argument('--webkit',action='store_true',help='Run WebGL 2 in Playwright WebKit. Heap and profile data require Chromium.')
a.add_argument('--gpu',action='store_true')
a.add_argument('--desktop',action='store_true',help='Use a 1440x900 desktop viewport at DPR 2')
a.add_argument('--safe',action='store_true',help='Check low-memory startup with a saved Ultra preference')
a.add_argument('--textures',action='store_true',help='Estimate explicit texture storage at the graphics API')
a.add_argument('--race',action='store_true',help='Steer through Gate Sprint with medal opponents and retry at the finish')
a.add_argument('--sound',action='store_true',help='Exercise audio playback through the effects bus')
a.add_argument('--rush',action='store_true',help='Repeat Style Rush, including result screens and retry')
a.add_argument('--wadi',action='store_true',help='Drive the Karak Classic obstacle course and retry when the glass empties or time runs out')
a.add_argument('--drifts',action='store_true',help='Repeat throttle, slide and countersteer on alternating sides')
a.add_argument('--root',default='dist',help='Test assets from a frozen local build')
a.add_argument('--loss',action='store_true',help='Check graphics interruption and recovery without a surprise navigation')
a.add_argument('--render',action='store_true')
a.add_argument('--region',choices=['liwa','fossilrock','badayer','lahbab'])
a.add_argument('--rotate',type=int,default=0,metavar='SECONDS',help='Exercise orientation changes during a drive')
a.add_argument('--mode',type=int,default=1)
a.add_argument('--continuous',action='store_true')
a.add_argument('--tow',action='store_true',help='Trigger full damage while driving and check recovery with real animation frames')
a.add_argument('--tap-reset',action='store_true',help='Tap the highlighted recovery button if a continuous mobile drive gets pinned')
a.add_argument('--buffer',type=int,default=290,help='Width cap for software rendering (0 for native)')
a.add_argument('--seconds',type=int,default=130)
a.add_argument('--play-seconds',type=int,default=0,help='Require this much game time during continuous rendering, using --seconds as the observation time limit')
a.add_argument('--hz',type=int,default=30)
a.add_argument('--quality',default='low')
a.add_argument('--output',default='out/perf')
a.add_argument('--profile',action='store_true')
a.add_argument('--interval',type=int,default=0,help='Periodic renders every N seconds, rounded to ten-second blocks')
a.add_argument('--retained',action='store_true',help='Count scene resources. Chromium also records heap and DOM objects after controlled collections.')
a.add_argument('--heap-series',action='store_true',help='Compare collected Chromium heap with active tyre cells at every ten-second checkpoint')
cfg=a.parse_args()
if cfg.wadi:
    if cfg.region or cfg.race or cfg.rush or cfg.tap_reset or cfg.drifts:
        a.error('Use --wadi on its own to select Karak Classic and follow the wash')
    cfg.mode=4
if cfg.heap_series:
    if cfg.webkit or cfg.continuous:a.error('Use --heap-series with scripted Chromium runs only')
    cfg.retained=True
if cfg.seconds<=0:a.error('Use a positive duration')
if cfg.tow and (not cfg.continuous or cfg.mode not in (1,3) or cfg.tap_reset):
    a.error('Use --tow during a continuous Dune Bash or Free Roam drive')
if cfg.tap_reset and (cfg.desktop or not cfg.continuous or cfg.rush or cfg.race):
    a.error('Use --tap-reset on a continuous mobile free drive')
if cfg.play_seconds and (not cfg.continuous or cfg.play_seconds<0):
    a.error('Use a positive --play-seconds value with --continuous')
if cfg.safe and (cfg.gpu or cfg.loss):a.error('Use --safe separately from --gpu or --loss')
if cfg.webkit and (cfg.gpu or cfg.profile):a.error('WebGPU and CPU profiles require Chromium')
out=Path(cfg.output);out.mkdir(exist_ok=True,parents=True)
def serve(route):
 url=urlparse(route.request.url)
 if url.hostname!='ride.local':return route.abort()
 f=Path(cfg.root)/(url.path[1:] or 'index.html')
 route.fulfill(path=f)
with sync_playwright() as pw:
 args=['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage','--enable-precise-memory-info','--disable-background-timer-throttling','--disable-renderer-backgrounding']
 if cfg.gpu:args.extend(['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-angle=swiftshader','--use-vulkan=swiftshader','--disable-vulkan-surface'])
 b=(pw.webkit.launch(executable_path=pw.webkit.executable_path) if cfg.webkit else
    pw.chromium.launch(executable_path=os.getenv('CHROME'),args=args,headless=True))
 viewport=dict(width=1440,height=900) if cfg.desktop else dict(width=714,height=374)
 # WebKit rejects even intercepted navigations in offline mode. Intercept
 # every request and abort all origins outside the local test fixture.
 page=b.new_page(viewport=viewport,has_touch=not cfg.desktop,is_mobile=not cfg.desktop,device_scale_factor=2 if cfg.desktop else 2.5,offline=not cfg.webkit)
 if cfg.textures:page.add_init_script(path='scripts/texture-budget.js')
 if cfg.safe:page.add_init_script("localStorage.setItem('shamal.ultra','1')")
 page.set_default_timeout(540000)
 errors=[]
 def capture(event):
    print('ERROR',str(event)[:580],flush=True)
    errors.append(str(event)[:580])
 page.on('crash',lambda p:capture('tab crashed'))
 page.on('pageerror',capture)
 page.on('console',lambda e:capture(e.text) if e.type=='error' or 'Switching to the' in e.text else None)
 page.route('**/*' if cfg.webkit else 'https://ride.local/**',serve)
 page.add_init_script('localStorage.setItem("dune.settings.v3",JSON.stringify({muted:true,dayCycle:false,quality:'+json.dumps(cfg.quality)+'}))')
 page.goto('https://ride.local/'+('' if cfg.gpu else '?graphics=safe' if cfg.safe else '?graphics=compat'),wait_until='domcontentloaded')
 def press(button):
    if cfg.desktop:button.click()
    else:button.tap()
 choose(page,'bash' if cfg.rush else 'sprint' if cfg.race else cfg.mode)
 if cfg.wadi:
    press(page.locator('.dispatch-tabs button').last)
    press(page.locator('.wadi-tile'))
 if cfg.region:
    press(page.locator('.mapselect-card[data-value="'+cfg.region+'"]').first)
 page.evaluate("""([real,width])=>{
    const attach=Desert.attach
    Desert.attach=async g=>{
      await attach(g);window.game=g
      const canvas=g.rig.renderer.domElement
      window.nativeSize=[canvas.width, canvas.height]
      if(width){
        const r=g.rig.renderer,apply=r.setDrawingBufferSize.bind(r)
        // Keep the software-rendered soak at the requested test resolution,
        // including after an Auto budget change or an orientation event.
        r.setDrawingBufferSize=(w,h,q)=>apply(w,h,Math.min(q,width/Math.max(w,h)))
        r.setDrawingBufferSize(canvas.clientWidth,canvas.clientHeight,r.getPixelRatio())
        g.onResize()
      }
    }
    if(!real){
      const raf=requestAnimationFrame
      window.requestAnimationFrame=cb=>cb.length?1:raf(cb)
    }
 }""",[cfg.continuous,cfg.buffer if cfg.continuous or cfg.render else 0])
 press(page.locator('.start-drive'))
 page.wait_for_function('window.game&&!game.choosing',polling=500)
 if cfg.race:page.wait_for_function('game.sprint?.pack?.racing',polling=500)
 if cfg.sound:
    page.evaluate('async()=>{game.settings.muted=false;await game.audio.unlock();game.audio.setMuted(false);await game.audio.driving.ready}')
 api=page.evaluate('document.documentElement.dataset.graphics')
 if cfg.region:assert page.evaluate('game.settings.region')==cfg.region
 native=page.evaluate('nativeSize')
 print('Started',api,cfg.quality,native,flush=True)
 if cfg.safe:
    assert page.evaluate("Desert.safeGraphics && !Desert.ultra && !game.rig.renderer.shadowMap.enabled && game.tier==='low'")
    assert native[0]*native[1]<=(921600 if cfg.desktop else 320000)
    assert page.evaluate("localStorage.getItem('shamal.ultra')==='1'")
 assert api==('webgpu' if cfg.gpu else 'webgl')
 cdp=None if cfg.webkit else page.context.new_cdp_session(page)
 page.evaluate("""async cfg=>{
 const g=game,r=g.rig.renderer
 const paint=r.render.bind(r)
 // This engine schedules requestAnimationFrame directly. Automatic WebGPU
 // counter resets are part of the Three animation loop, which is bypassed.
 r.info.autoReset=false
 const submit=Desert.draw
 let submitted=0
 Desert.draw=(...args)=>{if(render){r.info.reset();submitted++}return submit(...args)}
 const bed=g.terrain.surface
 window.stats={counter:0,ms:{},max:{},history:[],drawn:0}
 const watch=(obj,key,label=key)=>{
   const fn=obj[key].bind(obj)
   obj[key]=(...args)=>{let t=performance.now();const v=fn(...args)
     let cost=performance.now()-t;stats.ms[label]=(stats.ms[label]||0)+cost;stats.max[label]=Math.max(stats.max[label]||0,cost);return v}
 }
 for(const [o,k,n] of [[bed,'update','sand'],[bed,'stamp'],[bed,'upload'],[bed,'recenter'],[g.terrain,'update','terrain'],[g.rig,'update','light'],[Desert,'field'],[Desert,'draw'],[Desert,'settle'],[Desert,'ruts'],[Desert,'drift'],[g.sandSpray,'update','fans'],[g.dust,'update','dust'],[g.vehicle.soil,'solve','soil'],[g.grains,'update','grains'],[g.scatter,'update','scatter'],[g.vehicle,'update','vehicle'],[g.world,'step','physics']])if(o?.[k])watch(o,k,n)
 if(g.minimap)watch(g.minimap,'update','minimap')
 let render=cfg.continuous, lastTris=0
 if(!render) r.render=(...args)=>{if(render)return paint(...args)}

 let slipSamples=0,slideInputs=0,wasSliding=false,operating=0,timeNear=0,deep=0
 let finishes=0,gates=0,elapsed=0,peakChannels=0,stalled=0,losses=0
 const monitor=()=>{
   if(cfg.wadi){
     const k=g.karak, run=k?.run
     if(!k?.route || !Desert.wadi)throw Error('Lost obstacle course')
     if(run.status!=='running'&&run.status!=='ready'){
       gates+=k.route.next
       elapsed+=run.time
       finishes++
       g.restartRun(true)
       if(k.run===run||k.route.next||k.run.time)throw Error('Bad Wadi retry')
     }
     return
   }
   if(cfg.rush){
     const r=g.challenge?.run
     if(!r||r.kind!=='bash')throw Error('Lost Style Rush')
     if(r.done){
       if(g.finish.element.hidden)throw Error('Missing Style Rush result')
       finishes++
       elapsed+=r.elapsed
       g.finish.element.querySelector('.lap-retry').click()
       if(g.challenge.run===r||g.challenge.run.elapsed||g.challenge.run.result)throw Error('Bad restart')
     }
     return
   }
   if(!cfg.race)return
   const s=g.sprint.run
   if(!s)throw Error('Lost sprint')
   if(s.done||s.clock-(s.split||0)>22){
     if(s.done)finishes++
     else stalled++
     gates+=s.index
     losses+=s.recoveries
     elapsed+=s.clock
     g.restartRun(true)
   }
 }
 function pilot(){
    const s=g.sprint.run
    if(!s||!g.sprint.pack.racing||s.done)return
    const p=g.curPos,t=g.vehicle.telemetry
    peakChannels=Math.max(peakChannels,g.sprint.pack.audio.count)
    const q=s.target,n=s.course.gates[s.index+1]
    const d=Math.hypot(q.x-p.x,q.z-p.z)
    const lead=n?Math.max(0,Math.min(42,t.speed*1.26)-d):0
    const angle=Math.atan2(q.x-p.x+(n?.dx||0)*lead,q.z-p.z+(n?.dz||0)*lead)-Math.atan2(g.forward.x,g.forward.z)
    const error=Math.atan2(Math.sin(angle),Math.cos(angle))
    const steer=Math.max(-1,Math.min(1,1.8*error-(t.yawRate||0)*.22))
    const max=(s.index<3?(s.course.id==='liwa'?146:117):86)-Math.min(41,Math.abs(error)*38)
    g.input.vehicle={...g.input.vehicle,throttle:t.speedKph>max?0:1,steer,brake:Math.min(.81,Math.max(0,(t.speedKph-max-6)/30)),handbrake:0}
 }
 g.input.update=()=>{
   if(cfg.wadi){
     const route=g.karak.route,p=g.curPos,t=g.vehicle.telemetry
     const q=Desert.wadi.point(route.s+Math.min(18,9+Math.max(0,t.speed)*.45))
     const turn=Math.atan2(q.x-p.x,q.z-p.z)-Math.atan2(g.forward.x,g.forward.z)
     const error=Math.atan2(Math.sin(turn),Math.cos(turn))
     const steer=Math.max(-1,Math.min(1,2.25*error-.19*(t.yawRate||0)))
     const target=58-Math.min(24,Math.abs(error)*45)
     g.input.vehicle={...g.input.vehicle,steer,throttle:t.speedKph < target ? .82 : 0,brake:Math.max(0,Math.min(.6,(t.speedKph-target-5)/20)),handbrake:0}
     return
   }
   if(cfg.race)return pilot()
   const sec=bed.time-start,phase=sec%8,dir=(Math.floor(sec/8)%2)*2-1
   const slide=cfg.drifts&&phase>2.6&&phase<3.21
   const release=cfg.drifts&&phase>=3.21&&phase<3.63
   if(slide&&!wasSliding)slideInputs++
   wasSliding=slide
   const s=g.vehicle.soil
   if(s&&(!Number.isFinite(s.drag+s.heave+s.bank)||s.work<0))throw Error('Invalid sand state')
   if(s?.bank>.32)operating++
   if(s?.heave>.06)deep++
   if(g.vehicle.telemetry.wheelsOnGround>0)timeNear++
   if(Math.abs(g.vehicle.telemetry.slipAngle)>.21)slipSamples++
   g.input.vehicle={...g.input.vehicle,throttle:release?.66:1,steer:slide?.62*dir:release?-.39*dir:0,handbrake:slide?.38:0,brake:0}
 }
 let start=bed.time,orig=g.frame, slow=0, recoveries=0
 let moving=0, pinned=0, resets=0
 const tow={requested:false,start:null,elapsed:null,frames:0,repair:false,drive:false}
 function checkTow(t,start,painted){
   if(g.extreme.destroyed){
     if(tow.start===null){
       tow.start=t
       tow.impactMs=performance.now()-start
       tow.impactDraw=painted
       // A rendering opportunity, not a measurement of display latency.
       requestAnimationFrame(()=>{tow.nextFrameMs=performance.now()-start})
     }else if(!painted||!lastTris)throw Error('Scene did not resume')
     if(!g.view.root.visible || g.damageHud.respawn.hidden)throw Error('No visible recovery')
     if(t>=g.extreme.respawnAt)throw Error('Wrecked past the deadline')
     if(painted)tow.frames++
     if(g.damageHud.respawn.classList.contains('repair'))tow.repair=true
   }else if(tow.start!==null){
     if(tow.elapsed===null){
       tow.elapsed=Math.round(t-tow.start)
       if(g.wear.health!==100||g.audio.wrecked||!g.vehicle.body.isEnabled()||
          !g.damageHud.respawn.hidden||!g.view.root.visible)throw Error('Incomplete tow')
     }
     if(g.vehicle.telemetry.speedKph>10)tow.drive=true
   }
 }
 if(cfg.tap_reset){
   const recover=g.recoverVehicle.bind(g)
   window.snapshotResetCount=()=>resets
   g.recoverVehicle=(...args)=>{resets++;return recover(...args)}
 }
 const terrain=g.terrain.group, slots=new Set(terrain.children.map(o=>o.id)),add=terrain.add.bind(terrain)
 terrain.add=(...items)=>{for(const o of items)slots.add(o.id);return add(...items)}
 window.advance=async (frames,sample)=>{
  const run=()=>{monitor();let t=performance.now();g.frame(g.lastTime+1000/cfg.hz+.00001);stats.history.push(performance.now()-t)}
  for(let i=0;i<frames;i++){
    render=sample && i===frames-1
    run()
    if(!cfg.race&&!cfg.wadi&&!g.lap&&!g.extreme?.destroyed&&Math.abs(g.vehicle.telemetry.speedKph)<3){
      if(++slow>=cfg.hz*3){
        g.placeOnCourse(g.curPos.x,g.curPos.z,Math.PI*(.5+recoveries*.4),0)
        recoveries++
        slow=0
      }
    }else slow=0
    if(!Number.isFinite(g.curPos.y)||!g.running)throw Error('Game stopped')
  }
  if(sample){stats.drawn++;await r.backend?.device?.queue.onSubmittedWorkDone()}
  return snapshot()
 }
 window.snapshot=()=>{
   let count=stats.history.length, total=stats.history.reduce((a,v)=>a+v,0)
   let times=stats.history.sort((a,b)=>a-b)
   if(g.tracks.indices!==g.tracks.geometry.index.array||g.sandSpray.indices!==g.sandSpray.geometry.index.array)throw Error('Detached animated indices')
   let result={accumulator:+g.accumulator.toFixed(4),time:+(bed.time-start).toFixed(2),frames:count,drawn:stats.drawn,marks:bed.marks.size,chunk:g.terrain.chunks.size,
    heap:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null,speed:Math.round(g.vehicle.telemetry.speedKph),
    pos:[Math.round(g.curPos.x),Math.round(g.curPos.z)],p95:+(times[Math.floor(.95*count)]||0).toFixed(2),max:+(times.at(-1)||0).toFixed(2),
    avg:+(total/(count||1)).toFixed(3),ms:Object.fromEntries(Object.entries(stats.ms).map(([k,v])=>[k,+(v/(count||1)).toFixed(3)])),peak:Object.fromEntries(Object.entries(stats.max).map(([k,v])=>[k,+v.toFixed(2)])),
    textures:r.info.memory.textures,buffer:[r.domElement.width,r.domElement.height],budget:Desert.timing?.level,
    trackIndex:g.tracks.geometry.index.version,fanIndex:g.sandSpray.geometry.index.version,
    geo:r.info.memory.geometries,calls:r.info.render.drawCalls??r.info.render.calls,tris:cfg.continuous?lastTris:r.info.render.triangles, tier:g.tier,slots:slots.size,recoveries,
    // Keep the historical cycles field for comparisons with older captures.
    cycles:slipSamples,slipSamples,slideInputs,operating,deep,timeNear}
   if(cfg.retained){
     // Distinguish newly visible meshes being uploaded from new geometry
     // created on each retry. Never retain a mesh outside this snapshot.
     const geo=new Set(),drawable=new Set(),buffers=new Set(),materials=new Set()
     let objects=0,bytes=0
     function add(attr){
       const buffer=attr?.array?.buffer
       if(buffer&&!buffers.has(buffer)){bytes+=buffer.byteLength;buffers.add(buffer)}
     }
     g.rig.scene.traverse(o=>{
       objects++
       if(o.material){
         if(Array.isArray(o.material))o.material.forEach(m=>materials.add(m))
         else materials.add(o.material)
       }
       if(o.isInstancedMesh){add(o.instanceMatrix);add(o.instanceColor)}
       const b=o.geometry
       if(!b||geo.has(b))return
       geo.add(b);add(b.index)
       for(const attr of Object.values(b.attributes))add(attr)
     })
     g.rig.scene.traverseVisible(o=>{if(o.geometry)drawable.add(o.geometry)})
     Object.assign(result,{sceneObjects:objects,sceneGeometry:geo.size,drawableGeometry:drawable.size,
        attributeMiB:+(bytes/1048576).toFixed(2),materials:materials.size})
   }
   if(cfg.rush)Object.assign(result,{finishes,seconds:Math.round(elapsed+g.challenge.run.elapsed),score:g.challenge.run.result})
   if(cfg.wadi)Object.assign(result,{finishes,gates:gates+g.karak.route.next,seconds:Math.round(elapsed+g.karak.run.time),cup:g.karak.run.percent})
   if(cfg.race)Object.assign(result,{finishes,stalled,peakChannels,gates:gates+g.sprint.run.index,losses:losses+g.sprint.run.recoveries,courseTime:Math.round(elapsed+g.sprint.run.clock)})
   if(cfg.continuous)Object.assign(result,{
     moving:+moving.toFixed(2), pinned:+pinned.toFixed(2), resets,
     pullFree:!!document.querySelector('.touch-chip.pull-free'),
     wrecked:!!g.extreme?.destroyed, rolled:!!g.vehicle.telemetry.rolledOver
   })
   if(cfg.tow)result.tow={...tow}
   stats.history=[];stats.ms={};stats.max={}
   return result
 }
 if(cfg.continuous){
  g.frame=t=>{
    monitor()
    if(cfg.tow && !tow.requested && moving>=2 && g.vehicle.telemetry.speedKph>20){
      tow.requested=true
      g.wear.hitPart('shell',100)
    }
    const before=bed.time,start=performance.now(),draws=submitted
    orig(t)
    const painted=submitted!==draws
    if(painted)lastTris=r.info.render.triangles
    if(cfg.tow && tow.requested && !tow.drive)checkTow(t,start,painted)
    stats.history.push(performance.now()-start)
    if(painted)stats.drawn++
    // A live animation loop can be stationary against a rock. Report time
    // in motion independently from the total time the scene was rendered.
    const dt=Math.max(0,bed.time-before)
    if(Math.abs(g.vehicle.telemetry.speedKph)>3.6){moving+=dt;pinned=0}
    else pinned+=dt
  }
 }
 }""",vars(cfg))
 if cfg.profile:
    cdp.send('Profiler.enable')
    cdp.send('Profiler.start')
 if cfg.continuous:
    # Exclude initial pipeline compilation. Three resets frame statistics
    # on every animation tick including ticks with no game frame.
    page.wait_for_function('stats.drawn>=2',polling=500)
    print('Warmup',page.evaluate('snapshot()'),flush=True)
 wall=time.monotonic()
 rows=[]
 for sec in range(0,cfg.seconds,10):
    if cfg.play_seconds and time.monotonic()-wall>=cfg.seconds:break
    if cfg.rotate and sec>0 and sec%cfg.rotate==0:
       prev=page.viewport_size
       page.set_viewport_size(dict(width=prev['height'],height=prev['width']))
       page.wait_for_function('game.chase.camera.aspect>1' if prev['height']>prev['width'] else 'game.chase.camera.aspect<1',polling=400)
    if cfg.continuous:
       page.wait_for_timeout(10000)
       data=page.evaluate('snapshot()')
    else:
       chosen=sec%max(10,round(cfg.interval/10)*10)==0 if cfg.interval>0 else sec in (0,60)
       data=page.evaluate('args=>advance(...args)',[min(10,cfg.seconds-sec)*cfg.hz,cfg.render and (chosen or sec+10>=cfg.seconds)])
       # The five-second tow pauses the sand clock in any region. Wadi
       # rejoins can also interrupt it. Require the full driving duration.
       if sec+10>=cfg.seconds:
          for _ in range(4):
             remaining=cfg.seconds-data['time']
             if remaining<=.05:break
             data=page.evaluate('args=>advance(...args)',[int(remaining*cfg.hz)+1,cfg.render])
    # The game's frame clamp can advance the simulation much more slowly
    # than wall time on software GPUs. Verify the actual sand clock.
    target=bool(cfg.play_seconds and data['time']>=cfg.play_seconds)
    if cfg.tap_reset and not target and data['pullFree'] and data['pinned']>=3:
       # Use the same mobile action as a driver. Never warp or reset a
       # vehicle for which the game has no available exit route.
       # Software WebKit can take several seconds per frame under load.
       # Let Playwright finish the visibility checks and real touch event.
       # The recovery still has to be observed by the game's input handler.
       page.locator('.touch-chip.pull-free').tap(timeout=60000)
       page.wait_for_function('n=>snapshotResetCount()>n',arg=data['resets'],timeout=60000)
       data['tappedReset']=True
    if cdp and cfg.retained and (cfg.heap_series or sec==0 or (sec+10)%60==0 or sec+10>=cfg.seconds or target):
       cdp.send('HeapProfiler.collectGarbage')
       raw=cdp.send('Runtime.getHeapUsage')
       data['retainedMiB']={k:round(v/1048576,2) for k,v in raw.items()}
       data['dom']=cdp.send('Memory.getDOMCounters')
    if cfg.textures:
       data['textureBudget']=page.evaluate('textureBudget()')
       assert data['textureBudget']['multisampled']==0
    data["elapsed"]=round(time.monotonic()-wall,2)
    print(json.dumps(data),flush=True)
    rows.append(data)
    (out/'drive.json').write_text(json.dumps(rows))
    if cfg.render and data['drawn']>1:page.wait_for_timeout(40)
    assert data["accumulator"]>=-.02 and not errors,(data,errors)
    if target:break
 if cfg.profile:
    (out/'profile.json').write_text(json.dumps(cdp.send('Profiler.stop')['profile']))
 page.wait_for_timeout(200)
 assert not errors and page.evaluate('Boolean(window.game?.running)')
 if cfg.render or cfg.continuous:
    assert rows[-1]['drawn']>0 and rows[-1]['tris']>0
 if cfg.continuous:
    if cfg.play_seconds:
       assert rows[-1]['time']>=cfg.play_seconds,('Game time target missed',rows[-1]['time'],cfg.play_seconds)
    if not cfg.play_seconds or len(rows)>1:
       assert rows[-1]['time']>rows[0]['time'] and rows[-1]['drawn']>rows[0]['drawn']
 if cfg.tow:
    tow=rows[-1]['tow']
    assert tow['nextFrameMs']>=tow['impactMs'] and not tow['impactDraw'],tow
    assert tow['drive'] and tow['repair'] and tow['frames']>1 and tow['elapsed']>=5000,tow
 if cfg.rush and not cfg.continuous and cfg.seconds>=80:
    assert rows[-1]['finishes']>=cfg.seconds//80
    assert rows[-1]['seconds']>cfg.seconds-6
 if cfg.wadi and rows[-1]['time']>=10:
    assert rows[-1]['gates']>0 and rows[-1]['seconds']>=5
 if cfg.race:
    assert rows[-1]['courseTime']>0 and rows[-1]['gates']>0
    if cfg.sound:assert rows[-1]['peakChannels']==3
 if cfg.drifts and not cfg.continuous and cfg.seconds>=20:
    assert rows[-1]['slideInputs']>0 and rows[-1]['slipSamples']>0
    assert rows[-1]['operating']>0 and rows[-1]['marks']>0
 if cfg.rotate and (len(rows)-1)*10>=cfg.rotate and (cfg.render or cfg.continuous):
    assert any(v['buffer'][0]>v['buffer'][1] for v in rows)
    assert any(v['buffer'][0]<v['buffer'][1] for v in rows)
 if cfg.loss:
    if cfg.gpu:
       page.evaluate("Desert.recover(Error('interruption test'))")
    else:
       page.evaluate('''async()=>{
         const r=game.rig.renderer, c=r.domElement, gl=r.getContext()
         const ext=gl.getExtension('WEBGL_lose_context')
         const wait=name=>new Promise(ok=>c.addEventListener(name,ok,{once:true}))
         const lost=wait('webglcontextlost')
         ext.loseContext()
         await lost
         if(!Desert.contextLost)throw Error('No suspension')
         const restored=wait('webglcontextrestored')
         setTimeout(()=>ext.restoreContext(),150)
         await restored
         if(Desert.contextLost || !game.running)throw Error('No restoration')
         setTimeout(()=>ext.loseContext(),150)
       }''')
    page.locator('.graphics-recovery button').wait_for()
    assert 'graphics=safe' not in page.url and not page.evaluate('game.running')
    page.locator('.graphics-recovery button').click()
    page.wait_for_url('**/?graphics=safe')
    choose(page,1)
    assert page.evaluate('Desert.safeGraphics')
    print('Verified explicit low-memory restart after interruption',flush=True)
 b.close()
 assert rows[-1]['time']>=cfg.seconds-.1 or cfg.continuous
