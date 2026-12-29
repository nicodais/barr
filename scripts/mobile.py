"""Check a built game with Chromium and Playwright. Run from the project root.
Capture the composited page, including touch targets, in addition to mesh tests.
The game file is unmodified. A local harness steps the engine at fixed times.
"""
from pathlib import Path
import argparse
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

viewports=[(476,639),(360,483),(320,496),(390,844),(430,932),(844,390),
           (568,320),(520,365),(600,370),(640,320),(768,1024),(932,430),(412,695),(280,370)]
parser=argparse.ArgumentParser()
parser.add_argument('--offline',action='store_true')
parser.add_argument('--ar',action='store_true')
parser.add_argument('--webgpu',action='store_true')
parser.add_argument('--mode',type=int,choices=range(4),default=2)
parser.add_argument('--output',type=Path,default=Path('out/qa'))
parser.add_argument('--capture',action='store_true')
parser.add_argument('--perf',action='store_true')
options=parser.parse_args()
options.output.mkdir(parents=True,exist_ok=True)
dist=Path('dist')

def serve(route):
    target=urlparse(route.request.url).path
    if options.offline:
        assert target=='/',target
        route.fulfill(path='out/Shamal-Dune-Bash.html',content_type='text/html')
    else:
        route.fulfill(path=dist/(target[1:] or 'index.html'))

check="""()=>{
 const targets=[...document.querySelectorAll('.touch-chip,.touch-action-hand,.menu-button,.touch-stick-zone,.hud,.damage-hud,.compass,.lap-hud,.manoeuvre,.firstrun,.line-hud,.radio')].filter(o=>o.offsetWidth&&getComputedStyle(o).visibility!=='hidden')
 const box=o=>o.getBoundingClientRect(),err=[]
 for(let o of targets){
   let a=box(o)
   if(a.left<-.1||a.top<-.1||a.right>innerWidth+.1||a.bottom>innerHeight+.1||
        (!o.matches('.compass')&&o.scrollWidth>o.clientWidth+1))err.push(['bounds',o.className,a.toJSON()])
   for(let other of targets.slice(targets.indexOf(o)+1)){
     const b=box(other)
     if(a.right>b.left+.1&&a.left<b.right-.1&&a.bottom>b.top+.1&&a.top<b.bottom-.1)
       err.push(['overlap',o.className,other.className])
   }
 }
 for(let el of document.querySelectorAll('.menu-button,.touch-chip,.touch-action-hand,.touch-stick-zone,.lap-hud button')){
   const a=box(el)
   if(!a.width)continue
   if(a.width<40||a.height<40||!el.contains(document.elementFromPoint(a.left+a.width/2,a.top+a.height/2)))
     err.push(['unreachable',el.outerHTML.slice(0,70)])
 }
 return err
}"""
with sync_playwright() as pw:
    args=['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage']
    if options.webgpu:
        args.extend(['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-angle=swiftshader',
                     '--use-vulkan=swiftshader','--disable-vulkan-surface'])
    b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=args,headless=True)
    ctx=b.new_context(viewport=dict(width=476,height=639),offline=True,is_mobile=True,has_touch=True)
    page=ctx.new_page()
    page.set_default_timeout(480000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)[:200]))
    page.on('console',lambda e:errors.append(e.text[:200]) if e.type=='error' else None)
    page.route('https://ride.local/**',serve)
    page.add_init_script("""localStorage.setItem('shamal.touch.layout','1');localStorage.setItem('dune.settings.v3',JSON.stringify({muted:true,dayCycle:false,quality:'low'}))""")
    if options.ar:
        page.add_init_script("""localStorage.setItem('shamal.options.language','ar')""")
    query='?perf='+str(int(options.perf))+('' if options.webgpu else '&graphics=compat')
    page.goto('https://ride.local/'+query,wait_until='domcontentloaded')
    page.wait_for_selector('.tour-stages button',state='attached')
    page.wait_for_timeout(700)
    page.locator('.drive-modes button').nth(options.mode).tap()
    page.evaluate("""()=>{
        const attach=Desert.attach
        Desert.attach=async g=>{await attach(g);window.game=g}
        const raf=requestAnimationFrame
        window.requestAnimationFrame=cb=>cb.length?1:raf(cb)
    }""")
    page.locator('.home-layout [data-layout=joystick]').tap(timeout=8000)
    page.locator('.showcase .carselect-go').first.click(timeout=8000)
    page.wait_for_function('window.game&&!game.choosing',polling=300)
    page.wait_for_timeout(600)
    api=page.evaluate('document.documentElement.dataset.graphics')
    assert api==('webgpu' if options.webgpu else 'webgl'),(api,errors)
    page.evaluate("""()=>{
      let g=game,r=g.rig.renderer
      const paint=r.render.bind(r)
      r.render=()=>{}
      window.tick=(frames)=>{for(let i=0;i<frames;i++) g.frame(g.lastTime+1000/60+.001)}
      window.capture=async()=>{
        r.render=paint;tick(1);r.render=()=>{}
        await r.backend?.device?.queue.onSubmittedWorkDone()
      }
      const before=g.lastTime
      g.frame(before-2500)
      if(g.accumulator<0 || g.lastTime<before)throw Error('Time moved backwards across a delayed frame')
      tick(32)
    }""")
    print('Loaded',api,options.mode,flush=True)
    if options.mode==1:
        page.set_viewport_size(dict(width=568,height=320))
        page.evaluate("tick(2)")
        # Confirm the title cannot conflict with instruments even if
        # damage is already enabled while the car is stationary.
        page.evaluate("game.damageHud.update(true,83,null,performance.now())")
        assert page.evaluate("""()=>!document.body.classList.contains('fly-in') ||
          getComputedStyle(document.querySelector('.drive-overlay')).visibility==='hidden'""")
        page.screenshot(path=options.output/'arrival.jpg',quality=95)
        page.evaluate('tick(234)')
        assert page.evaluate("!document.body.classList.contains('fly-in')")
    for w,h in viewports:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(70)
        page.evaluate("""()=>{
          document.querySelector('.hud-speed b').textContent='177'
          const lap=document.querySelector('.lap-hud span')
          if(lap)lap.textContent='Lap 12 · Gate 12/18 JUMP'
          game.damageHud.update(true,83,null,performance.now())
          document.querySelector('.hud-flags').textContent=Desert.driveFlags(['BANK 43°','DRIFT'])
        }""")
        if options.mode==1:
            page.evaluate("""()=>{
              document.querySelector('.radio').hidden=true
              const tip=document.querySelector('.firstrun')
              tip.textContent=Desert.driverTip({id:'welcome',text:'Ease off the throttle to catch a slide.'})
              if(document.documentElement.lang==='ar'&&/[a-z]/i.test(tip.textContent+document.querySelector('.hud-flags').textContent))throw Error('English messages in Arabic instrumentation')
              tip.hidden=false
              tip.classList.add('is-open')
            }""")
            if options.ar and w in (320,390,568,844):
                page.screenshot(path=options.output/f'warning-{w}.jpg',quality=93,animations='disabled')
            # A radio line can arrive on top of a tip with a live objective
            # and damage already shown. Include a long line that wraps.
            page.evaluate("""()=>{
              const radio=document.querySelector('.radio')
              radio.hidden=false
              radio.classList.remove('radio-out')
              radio.querySelector('.radio-line').textContent="Nobody's called this in yet, so either you're fine or you're upside down."
              const goal=document.querySelector('.line-hud')
              goal.dataset.phase='tip'
              goal.querySelector('.line-lead').textContent='0/4'
              goal.querySelector('.line-label').textContent='Jump 35 m'
              goal.hidden=false
              if(!radio.offsetWidth||!goal.offsetWidth||document.querySelector('.firstrun').offsetWidth)throw Error('Subtitle priority')
            }""")
            for issue in page.evaluate(check):
                errors.append((w,h,'radio',issue))
            if w in (280,390,568,844):
                page.screenshot(path=options.output/f'radio-{w}.jpg',quality=93,animations='disabled')
            page.evaluate("""()=>{
              document.querySelector('.radio').hidden=true
              if(!document.querySelector('.firstrun').offsetWidth)throw Error('Tip did not resume')
            }""")
        for hand in ('left','middle','right'):
            page.evaluate("hand=>game.input.touch.setJoystickPosition(hand)",hand)
            for issue in page.evaluate(check):
                errors.append((w,h,hand,issue))
    if options.mode==1:page.evaluate("game.firstRun.setVisible(false);document.querySelector('.line-hud').hidden=true")
    print('Geometry',len(viewports)*3,errors[:5],flush=True)
    # Full throttle, two independent touch points, release and reacquire.
    cdp=ctx.new_cdp_session(page)
    def point(target,idx):
        a=page.locator(target).bounding_box()
        return dict(x=a['x']+a['width']/2,y=a['y']+a['height']/2,id=idx)
    def touch(event,*args):
        cdp.send('Input.dispatchTouchEvent',dict(type='touch'+event,touchPoints=list(args)))
    for w,h in [(476,639),(844,390)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(100)
        page.evaluate('tick(2)')
        if options.capture and options.mode==3 and w==476:
            # Keep the truck stationary and sample the same area of terrain.
            # Detect motion in actual pixels, independent of the sky and HUD.
            # On WebGL the first draw requests the terrain textures. Never
            # mistake their arrival for moving particles in the pixel test.
            if not options.webgpu:
                page.evaluate("""async()=>{
                  const ground=game.terrain.material
                  const setup=ground.onBeforeCompile
                  ground.onBeforeCompile=function(program,...args){
                    setup.call(this,program,...args)
                    window.maps=program.uniforms
                  }
                  await capture()
                }""")
                page.wait_for_function("""window.maps && ['uSandColor','uSandNormal',
                   'uGrainColor','uGrainNormal','uSandRough'].every(n=>maps[n].value.image?.naturalWidth>0)""",
                   polling=150,timeout=75000)
            # Let the opening camera sweep and suspension settle, then
            # hold the view matrix fixed while sand and weather keep ticking.
            page.evaluate('''()=>{
              tick(300)
              const cam=game.chase.camera
              const fixed=cam.clone()
              const update=Desert.frameCamera
              window.resumeChase=()=>{Desert.frameCamera=update}
              Desert.frameCamera=(...args)=>{
                update(...args)
                cam.position.copy(fixed.position)
                cam.quaternion.copy(fixed.quaternion)
                cam.projectionMatrix.copy(fixed.projectionMatrix)
                cam.projectionMatrixInverse.copy(fixed.projectionMatrixInverse)
                cam.updateMatrixWorld(true)
              }
            }''')
            for i in range(2):
                page.evaluate('async()=>{tick(38);await capture()}')
                assert page.evaluate('''()=>!game.rig.scene.getObjectByName('Wind and tyre transport').visible &&
                      !game.plumes.alphas.some(x=>x>0) && !game.terrain.sand.uStormLift.value''')
                page.screenshot(path=options.output/f'park-{i}.png')
            from PIL import Image, ImageChops, ImageStat
            frames=[Image.open(options.output/f'park-{i}.png').convert('RGB').crop((10,350,122,540)) for i in range(2)]
            diff=ImageChops.difference(*frames).convert('L')
            changed=sum(diff.histogram()[3:])
            print('Stationary terrain motion',changed,'of',diff.width*diff.height,ImageStat.Stat(diff).mean,flush=True)
            page.evaluate('resumeChase()')
            # Tiny suspension movements can still shift the vehicle shadow.
            assert ImageStat.Stat(diff).mean[0]<4.0
        stick=point('.touch-stick-zone',1)
        brake=point('.touch-action-hand',2)
        touch('Start',stick)
        stick['y']-=56
        touch('Move',stick)
        page.evaluate('tick(88)')
        state=page.evaluate('[game.input.touch.throttle,game.input.touch.steer,game.vehicle.telemetry.speedKph,game.grains.geometry.instanceCount]')
        assert state[0]>.95 and abs(state[1])<.01 and state[2]>2 and state[3]>0,(state,errors)
        if options.capture:
            page.evaluate('capture()')
            page.screenshot(path=options.output/f'{options.mode}-{w}.jpg',quality=95)
        touch('Start',stick,brake)
        assert page.evaluate('game.input.touch.handbrake')==1
        touch('End')
        assert page.evaluate('game.input.touch.handbrake===0&&game.input.touch.throttle===0')
        print('Thumb test',w,h,state,flush=True)
    page.locator('.menu-button').tap()
    page.evaluate('tick(1)')
    assert not page.locator('.touch-stick-zone').is_visible()
    assert not page.locator('.hud').is_visible()
    if options.perf:
        for w,h in [(320,490),(844,390)]:
            page.set_viewport_size(dict(width=w,height=h))
            page.wait_for_timeout(280)
            info=page.evaluate('''()=>{
              const g=game, m=g.menu,n=m.perfNote
              m.syncPerf()
              n.scrollIntoView({block:'center'})
              return [n.innerText,n.scrollWidth,n.clientWidth,n.parentElement.scrollWidth,n.parentElement.clientWidth]
            }''')
            print('Pause diagnostic',info,flush=True)
            assert 'P95' in info[0] and 'fps' in info[0] and info[3]<=info[4]+1,info
            if options.capture:page.screenshot(path=options.output/f'perf-{w}.jpg',quality=95)
    b.close()
    assert not errors,errors[:6]
    print('Passed',flush=True)
