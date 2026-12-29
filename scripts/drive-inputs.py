"""Exercise the live input stack. Keep real DOM events and fixed physics time."""
import argparse,os
from urllib.parse import urlparse
from pathlib import Path
from start_menu import choose
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser()
for flag in ['gpu','offline','ar','desktop','render','dense','rush']:
    parser.add_argument('--'+flag,action='store_true')
parser.add_argument('--out',default='out/controls')
args=parser.parse_args()
out=Path(args.out)
out.mkdir(parents=True,exist_ok=True)
def serve(route):
    path=urlparse(route.request.url).path
    if args.offline:
        assert path=='/',path
        route.fulfill(path='out/Shamal-Dune-Bash.html',content_type='text/html')
    else:
        route.fulfill(path=Path('dist')/(path[1:] or 'index.html'))
with sync_playwright() as pw:
    flags=['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage']
    if args.gpu: flags+=['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-angle=swiftshader','--use-vulkan=swiftshader','--disable-vulkan-surface']
    b=pw.chromium.launch(headless=True,executable_path=os.getenv('CHROME'),args=flags)
    p=b.new_page(viewport=dict(width=1120 if args.desktop else 390,height=710 if args.desktop else 844),has_touch=not args.desktop,is_mobile=not args.desktop,offline=True,device_scale_factor=2 if args.dense else 1)
    p.set_default_timeout(360000)
    errors=[]
    p.on('pageerror',lambda e:(print(str(e)[:360],flush=True),errors.append(str(e)[:360])))
    p.on('console',lambda e:(errors.append(e.text[:260]),print(e.text[:240],flush=True)) if e.type=='error' else None)
    p.route('https://ride.local/**',serve)
    p.add_init_script("""localStorage.setItem('dune.settings.v3',JSON.stringify({muted:true,quality:'auto',dayCycle:false}));
        localStorage.setItem('shamal.options.mode','sport');
        Object.defineProperty(navigator,'canShare',{configurable:true,value:x=>Boolean(x.files?.length)});
        Object.defineProperty(navigator,'share',{configurable:true,value:async x=>window.shared=x})""")
    if args.dense:
        p.add_init_script("""Object.defineProperty(navigator,'hardwareConcurrency',{value:8});Object.defineProperty(navigator,'deviceMemory',{value:8})""")
    if args.ar:p.add_init_script("localStorage.setItem('shamal.options.language','ar')")
    p.goto('https://ride.local/?mode=karak'+'&terrain=wadi'+('' if args.gpu else '&graphics=compat'), wait_until='domcontentloaded')
    def size(w,h):
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(130)
    def snap(name):
        if args.render and name in ('ready','go','intro','earning','saved','risk','spill'):
            info=p.evaluate('capture()')
            print(name,info,flush=True)
        p.screenshot(path=out/(name+'.jpg'),type='jpeg',quality=92,animations='disabled')
    def selected(parent):
        return p.locator(parent+' button[aria-pressed=true]').get_attribute('data-layout',timeout=5000)
    choose(p,4)
    if args.desktop:
        assert not p.locator('.home-layout').count()
    else:
        assert selected('.home-layout')=='buttons'
        size(568,320)
        p.locator('.home-layout [data-layout=joystick]').tap(timeout=5000)
        assert selected('.home-layout')=='joystick'
        size(390,844)
        p.reload(wait_until='domcontentloaded')
        choose(p,4)
        assert selected('.home-layout')=='joystick'
        assert p.locator('.wadi-tile.is-active').count()==1
    if args.rush:
        challenge=p.locator('.k-challenge')
        field=p.locator('#k-code')
        for code in ['X-1','L-750','W-19']:
            if not field.is_visible():challenge.tap(timeout=3000)
            field.fill(code)
            field.press('Enter')
            p.wait_for_timeout(180)
            if code=='X-1':
                assert field.is_visible() and p.locator('.k-invite small').text_content()
                snap('code')
            else:
                assert not field.is_visible() and code.split('-')[1] in challenge.text_content()
                assert p.locator('.wadi-tile.is-active').count()==(1 if code.startswith('W') else 0)
        snap('challenge')
        p.locator('.home-layout [data-layout=buttons]').tap()
    p.evaluate("""()=>{
        const attach=Desert.attach
        Desert.attach=async g=>{await attach(g);window.game=g}
        const raf=requestAnimationFrame
        window.requestAnimationFrame=cb=>cb.length?1:raf(cb)
    }""")
    p.locator('.start-drive').first.click()
    p.wait_for_function('window.game&&!game.choosing',polling=300)
    cdp=p.context.new_cdp_session(p)
    def tip(selector,id=1):
        b=p.locator('.'+selector).bounding_box()
        return dict(x=b['x']+b['width']*.5,y=b['y']+b['height']*.5,id=id)
    def send(when,*points):
        cdp.send('Input.dispatchTouchEvent',{'type':'touch'+when,'touchPoints':list(points)})
    p.evaluate("""()=>{
      const g=game,r=g.rig.renderer
      const paint=r.render.bind(r),draw=Desert.draw
      window.capture=async()=>{
        const canvas=r.domElement
        r.render=paint;Desert.draw=draw
        r._nodes?.nodeFrame?.update()
        draw()
        const uri=canvas.toDataURL("image/jpeg",.96)
        await r.backend?.device?.queue.onSubmittedWorkDone()
        r.render=()=>{};Desert.draw=()=>{}
        canvas.style.backgroundImage='url('+uri+')'
        canvas.style.backgroundSize='100% 100%'
        return [g.tier,canvas.width,canvas.height,uri.length,document.documentElement.dataset.graphics]
      }
      r.render=()=>{}
      Desert.draw=()=>{}
      window.run=(frames)=>{
        const trace=[]
        for(let i=0;i<frames;i++){
          g.frame(g.lastTime+1000/30+.00001)
          const k=g.karak,r=k.run,t=g.vehicle.telemetry,d=g.input.vehicle
          if(i%90===89||i===frames-1||r.status==='empty')trace.push([+r.time.toFixed(1),g.input.activeId,+d.throttle.toFixed(2),+d.steer.toFixed(2),+d.brake.toFixed(2),+t.speedKph.toFixed(1),+k.route?.lateral.toFixed(2),k.route?.next,r.metres,r.percent])
          if(r.status==='empty')break
        }
        return trace
      }
      run(44)
    }""")
    def play(frames):
        v=p.evaluate('run('+str(frames)+')')
        print(v,flush=True)
        return v[-1]

    def restart():
        p.evaluate('game.restartRun(true);run(22)')
        assert p.evaluate("game.karak.run.status==='ready'&&game.karak.run.time===0")
    assert p.evaluate('document.documentElement.dataset.graphics')==('webgpu' if args.gpu else 'webgl')
    if args.rush:
        p.set_default_timeout(8000)
        assert p.evaluate('Desert.rival===19')
        snap('intro')
        go=tip('pedal-go')
        fast=tip('pedal-fast')
        send('Start',fast)
        state='''()=>{const k=game.karak.run;return [k.time,k.risk,k.pending,k.bank,k.lost,k.score,k.percent,k.event]}'''
        def advanceUntil(test):
            for i in range(80):
                if p.evaluate(test):return
                p.evaluate('run(3)')
            raise AssertionError((test,p.evaluate(state)))
        advanceUntil('game.karak.run.pending>=5')
        snap('earning')
        send('Move',go)
        advanceUntil('game.karak.run.bank>0')
        print('Saved',p.evaluate(state),flush=True)
        snap('saved')
        p.evaluate('run(42)')
        send('Move',fast)
        advanceUntil("game.karak.run.risk>.39&&game.karak.run.pending>0")
        snap('risk')
        advanceUntil('game.karak.run.lost>0')
        print('Spill',p.evaluate(state),flush=True)
        snap('spill')
        send('End')
        assert p.evaluate('game.karak.run.bank>0&&game.karak.run.score===game.karak.run.metres+game.karak.run.bank')
        p.evaluate('game.karak.run.time=59.95; run(4)')
        p.locator('.k-art img').wait_for()
        snap('result')
        p.locator('.k-share').tap()
        assert p.evaluate("shared.text.includes('W-'+game.karak.run.score)")
        assert p.evaluate("Number(localStorage.getItem('shamal.karak.rush.v1.wadi'))===game.karak.run.score")
        p.set_default_timeout(45000)
        for w,h in [(320,496),(568,320),(780,375),(390,844)]:
            size(w,h)
            snap('finish'+str(w))
            report=p.evaluate("""()=>{
              const buttons=[...document.querySelectorAll('.k-actions button')].filter(b=>b.offsetWidth)
              if(buttons.length!==6)return ['count',buttons.length]
              return buttons.filter(b=>{
                const r=b.getBoundingClientRect()
                return r.right>innerWidth+.1||r.left<-.1||r.height<40||r.width<42||b.scrollWidth>b.clientWidth+1||r.top<-.1||r.bottom>innerHeight+.1||!b.contains(document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5))
              }).map(b=>[b.className,b.scrollWidth,b.offsetWidth,b.getBoundingClientRect().bottom])
            }""")
            print('Results',w,report,flush=True)
            if report:errors.append([w,report])
        score=p.evaluate('game.karak.run.score')
        p.locator('.k-pass').tap()
        assert p.evaluate('run(3);game.karak.run.status==="ready"&&game.karak.duel.turn===2&&game.karak.duel.target')==score
        snap('guest')
        send('Start',tip('pedal-go'))
        p.evaluate('run(45)')
        send('End')
        p.evaluate('game.karak.run.distance+=2100;game.karak.run.time=59.98;run(4)')
        p.locator('.k-art img').wait_for()
        assert p.evaluate("game.karak.duel.outcome(game.karak.run.score)===2")
        assert p.evaluate("Number(localStorage.getItem('shamal.karak.rush.v1.wadi'))") == score
        snap('winner')
        p.locator('.k-watch').tap()
        assert p.evaluate('run(5);game.highlights.active')
        p.locator('.review-exit').tap()
        assert p.evaluate('run(2);!game.highlights.active&&!game.finish.element.hidden')
        p.locator('.k-pass').tap()
        assert p.evaluate('run(3);game.karak.duel.turn===1&&game.karak.duel.target===null')
        send('Start',tip('pedal-go'))
        p.evaluate('run(42)')
        send('End')
        p.evaluate('game.karak.run.time=59.97;run(5)')
        assert p.evaluate('game.karak.run.status==="timeout"')
        p.locator('.k-retry').tap()
        assert p.evaluate("run(2); game.karak.run.score===0&&game.karak.run.risk===0&&game.karak.run.tea===1&&Desert.rival===19&&game.karak.duel.target===19&&game.karak.duel.turn===0")
        assert not errors,errors
        print('Challenge, bank, spill, saved points, share and rematch passed',flush=True)
        b.close()
        raise SystemExit
    if not args.desktop:
        assert p.locator('.touch-stick-zone').is_visible() and not p.locator('.pedal-go').is_visible()
        stick=tip('touch-stick-base')
        send('Start',stick)
        send('Move',dict(stick,y=stick['y']-38))
        state=play(25)
        assert state[1]=='touch' and state[5]>0 and state[8]>0
        snapshot='[game.karak.run.time,game.karak.run.tea,game.karak.run.distance,game.karak.route.next]'
        before=p.evaluate(snapshot)
        p.evaluate('game.menu.toggle();run(1)')
        p.wait_for_timeout(300)
        snap('paused')
        assert selected('.layout-choice')=='joystick'
        assert p.evaluate('!game.menu.stickRow.parentElement.hidden')
        send('End')
        p.locator('.layout-choice button').first.tap(timeout=5000)
        p.evaluate('run(15)')
        assert selected('.layout-choice')=='buttons'
        assert p.evaluate('game.menu.stickRow.parentElement.hidden')
        snap('buttons')
        assert before==p.evaluate(snapshot)
        assert p.evaluate("localStorage.getItem('shamal.touch.layout')")=='0'
        p.evaluate('game.menu.close();run(1)')
        p.wait_for_timeout(350)
        assert not p.locator('.touch-stick-zone').is_visible() and p.locator('.pedal-go').is_visible()
        assert play(5)[2]==0
        send('Start',tip('pedal-go'))
        assert play(12)[2]>0
        send('End')
        restart()
        print('Touch selection saved and changed during a live run',before,flush=True)
    snap('ready')
    if not args.desktop:
        for w,h in [(360,640),(320,496),(280,370),(412,695),(405,544),(476,639),(844,390),(568,320),(390,844)]:
            size(w,h)
            issues=p.evaluate("""()=>{
               const items=[...document.querySelectorAll('.pedal,.touch-chip,.menu-button,.karak-hud,.k-ready')].filter(el=>el.offsetWidth)
               const boxes=items.map(el=>el.getBoundingClientRect())
               return items.flatMap((el,i)=>{
                 const a=boxes[i]
                 if(el.matches('button')&&(a.width<44||a.height<44||!el.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2))))return ['touch '+el.className]
                 if(a.x<0||a.right>innerWidth+.02||a.y<0||a.bottom>innerHeight+.02)return ['bounds '+el.className]
                 if(boxes.slice(i+1).some(b=>a.x<b.right&&b.x<a.right&&a.y<b.bottom&&b.y<a.bottom))return ['overlap '+el.className]
                 return []
               })
            }""")
            if issues:errors.append((w,h,issues))
            if w in [320,405,844,568]:snap('size'+str(w))
        print('Mobile sizes',errors,flush=True)
        go=tip('pedal-go')
        send('Start',go)
        state=play(128)
        assert state[1]=='touch' and 29<state[5]<39 and state[8]>21 and state[9]>75
        snap('go')
        right=tip('pedal-right',2)
        send('Start',go,right)
        assert -.62<play(8)[3]<-.25
        send('End',right)
        state=play(45)
        assert abs(state[3])<.21 and state[7]==1 and state[9]>60
        send('Move',tip('pedal-fast'))
        state=play(30)
        assert state[2]>.88 and state[5]>45
        send('End')
        brake=tip('pedal-brake')
        send('Start',brake)
        state=play(11)
        assert state[4]>.9 and state[2]==0
        send('Cancel')
        assert play(12)[4]==0
        restart()
        p.evaluate('game.menu.toggle();run(1)')
        p.locator('.layout-choice button').last.tap()
        assert p.evaluate("!game.input.touch.element.classList.contains('split-drive')")
        p.locator('.layout-choice button').first.tap()
        assert p.evaluate("game.input.touch.element.classList.contains('split-drive')")
        p.evaluate('game.menu.close();run(1)')
        p.wait_for_timeout(350)
    p.keyboard.down('w')
    state=play(480)
    assert state[1]=='keyboard' and state[7]>=2 and state[8]>115 and state[9]>40
    p.keyboard.down('a')
    assert play(9)[3]>.25
    p.keyboard.up('a')
    p.keyboard.down('Shift')
    assert play(18)[2]>.9
    p.keyboard.up('Shift')
    p.keyboard.up('w')
    play(15)
    restart()
    if not args.desktop:
        p.reload(wait_until='domcontentloaded')
        choose(p,4)
        assert selected('.home-layout')=='buttons'
    assert not errors,errors
    print('Passed',flush=True)
    b.close()
