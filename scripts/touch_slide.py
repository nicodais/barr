"""Exercise the two-thumb turn using browser touch events in the normal game."""
def two_thumbs(page,log,snap,shots,cycles=False):
    ev=page.evaluate
    cdp=page.context.new_cdp_session(page)
    def hit(label,num=1):
        el=page.locator('.drive-pad .pedal-'+label)
        el.wait_for(state='visible',timeout=7000)
        r=el.bounding_box()
        return dict(x=r['x']+.5*r['width'],y=r['y']+.5*r['height'],id=num)
    def touch(kind,*contacts):
        cdp.send('Input.dispatchTouchEvent', dict(type='touch'+kind,touchPoints=list(contacts)))
    # A Chromium touch command can finish before pointermove dispatch. Observe
    # the moving thumb itself, never wait for the desired game state. The next
    # game poll must still reflect the new pedal immediately.
    ev('''()=>{
        window.pedalMoves=0
        let finger
        document.addEventListener('pointerdown',e=>{
          if(e.target.closest('.pedal-go')) finger=e.pointerId
        },true)
        document.addEventListener('pointermove',e=>{
          if(e.pointerId===finger) pedalMoves++
        },true)
    }''')
    def move(pedal,steering):
        before=ev('pedalMoves')
        touch('Move',pedal,steering)
        page.wait_for_function('n=>pedalMoves>n',arg=before,timeout=4000,polling=8)
    go=hit('go')
    left=hit('left',2)
    slide=hit('drift')
    ev("""()=>{
        game.input.update=controlsUpdate
        window.measure=frames=>{
          let sweep=0,peak=0,roll=0
          for(let i=0;i<frames;i++){
            drive(1)
            const t=game.vehicle.telemetry, s=game.vehicle.soil
            sweep=Math.max(sweep,Math.abs(t.slipAngle))
            peak=Math.max(peak,s.bank)
            roll=Math.max(roll,Math.abs(t.rollAngle))
          }
          const c=game.input.vehicle
          return [c.throttle,c.handbrake,c.steer,game.vehicle.telemetry.speedKph,sweep,peak,roll].map(x=>+x.toFixed(3))
        }
        light(.785)
        measure(3)
    }""")
    def run(name,n):
        stats=ev('measure('+str(n)+')')
        log(name,stats)
        if name in shots:snap(name,force=True)
        return stats
    touch('Start',go)
    straight=run('accelerate',64)
    assert straight[0]>.9 and straight[3]>55 and straight[4]<.03,straight
    ev('''()=>{window.entryX=game.curPos.x
       window.turnSign=game.settings.invertSteering?1:-1}''')
    touch('Start',go,left)
    run('steer',4)
    move(slide,left)
    drift=run('glide',14)
    assert drift[0]>.55 and drift[1]>.5 and abs(drift[2])>.4 and drift[4]>.1 and drift[5]>.1,drift
    # The one-time coach message should clear the real instrument cluster,
    # with the car and its tyre wake still visible in the lower half.
    if page.locator('.firstrun').is_visible():
        tip=ev("""()=>{
            const tip=document.querySelector('.firstrun').getBoundingClientRect()
            const meters=document.querySelectorAll('.drive-overlay :is(.hud,.compass,.line-hud,.manoeuvre,.damage-hud)')
            const bottom=Math.max(...Array.from(meters,m=>m.getBoundingClientRect().bottom))
            return [bottom,tip.top,tip.bottom,innerWidth,innerHeight]
        }""")
        log('Instruments and drift tip',tip)
        assert tip[1]>=tip[0] and tip[2]<tip[4]*.51,tip
    # The Liwa launch runs along +Z. Positive X is camera-left.
    shift=ev('(game.curPos.x-entryX)*turnSign')
    log('Left travel in metres',shift)
    assert shift>.25,shift
    move(go,left)
    catch=run('drive',1)
    assert catch[1]==0,catch
    touch('End')
    touch('Start',go)
    exit=run('exit',25)
    assert exit[0]>.9 and exit[1]==0 and exit[2]==0 and exit[3]>40,exit
    touch('Cancel')
    coast=run('coast',12)
    assert coast[0]==coast[1]==coast[2]==0,coast
    touch('Start',slide)
    direct=run('brake',3)
    assert direct[0]==0 and direct[1]>.9
    touch('End')
    if cycles:
        # Hold the current physical pose and forward speed while exercising
        # both live input sources. Recompute targets after each rotation.
        assert ev("game.vehicle.telemetry.forwardSpeed>5")
        ev('''()=>{
          window.readPedal=()=>{
            game.input.update(1/30)
            const {handbrake,steer}=game.input.vehicle
            return [handbrake,steer,document.querySelector('.pedal-drift').classList.contains('down')]
          }
        }''')
        for w,h in [(824,391),(390,844),(568,320),(320,568),(844,390)]:
            page.set_viewport_size(dict(width=w,height=h))
            page.wait_for_timeout(450)
            go,slide,left=hit('go'),hit('drift'),hit('left',2)
            touch('Start',go)
            touch('Start',go,left)
            ev('()=>{for(let i=0;i<5;i++)readPedal()}')
            for i in range(80):
                entering=i%2==0
                move(slide if entering else go,left)
                handbrake,steer,active=ev('readPedal()')
                assert handbrake==(.58 if entering else 0) and active==entering and abs(steer)>0,(w,h,i,handbrake,steer,active)
            touch('Cancel')
            assert not ev("document.querySelector('.pedal.down')!==null")
            # Digital steering centres progressively at 6.1 per second.
            centered=ev('()=>{for(let j=0;j<6;j++)readPedal();return readPedal()}')
            assert centered==[0,0,False],centered
            log('Pedal changes',w,h,80)
    page.locator('.menu-button').tap(timeout=8000)
    ev('measure(1)')
    perf=ev("""()=>{game.menu.syncPerf();return game.menu.perfNote.innerText}""")
    log('Measured intervals on scripted clock',perf)
    assert 'P95' in perf and 'fps' in perf,perf
