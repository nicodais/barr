"""Exercise the two-thumb turn using browser touch events in the normal game."""
def tap_controls(page, log):
    # WebKit has no CDP touch stream. Read the actual pad after the browser
    # dispatches a tap and before its release, without ticking physics.
    power = page.evaluate("""()=>{
        window.taps = []
        window.padResizes = []
        window.padState = () => {
            const v = {}
            const active = game.input.touch.poll(v, game.chase.camera, 1/30)
            return [active, v.steer, v.throttle, v.brake, v.handbrake,
                    document.querySelectorAll('.drive-pad .down').length]
        }
        document.addEventListener('pointerdown', e => {
            if(e.isTrusted && e.pointerType==='touch') taps.push(padState())
        })
        window.addEventListener('resize', () => {
            padResizes.push([innerWidth, innerHeight, padState()])
        })
        return game.karak ? 'fast' : 'drift'
    }""")
    commands = {
        'go': [0, 1, 0, 0], 'brake': [0, 0, 1, 0],
        'left': [-1, 0, 0, 0], 'right': [1, 0, 0, 0],
        power: [0, 0, 0, 1] if power == 'drift' else [0, 1, 0, 0],
    }
    clear = [False, 0, 0, 0, 0, 0]
    for i, (w,h) in enumerate([(390,844),(568,320),(320,568),(844,390),(412,850)]):
        page.evaluate('padResizes.length=0')
        page.set_viewport_size(dict(width=w,height=h))
        if i:
            # WebKit can report the new viewport before dispatching resize.
            # Assert the very first poll inside the event, even under load.
            page.wait_for_function('s=>padResizes.some(([x,y])=>x===s[0] && y===s[1])',
                                   arg=[w,h],polling=40,timeout=8000)
            # A mouse pointer lets Playwright keep the primary button down
            # through the resize. It exercises the same pad capture path.
            observed=page.evaluate('[padResizes[0][2], padState()]')
            assert observed == [clear,clear], (w,h,'stuck after resize',observed)
            page.mouse.up()
        for button, expected in commands.items():
            page.locator('.drive-pad .pedal-'+button).tap(timeout=6000)
            seen, released = page.evaluate('[taps.splice(0),padState()]')
            assert seen == [[True,*expected,1]], (w,h,button,seen)
            assert released == clear, (w,h,button,released)
        log('Tap and release',w,h,list(commands))
        box=page.locator('.drive-pad .pedal-go').bounding_box()
        page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
        page.mouse.down()
        assert page.evaluate('padState()') == [True,0,1,0,0,1]
    page.mouse.up()
    assert page.evaluate('padState()') == clear
    log('Verified 25 taps and four held pointer rotations')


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
            if(!i) window.initialBrake=game.input.vehicle.handbrake
            const t=game.vehicle.telemetry, s=game.vehicle.soil
            sweep=Math.max(sweep,Math.abs(t.slipAngle))
            peak=Math.max(peak,s.bank)
            roll=Math.max(roll,Math.abs(t.rollAngle))
          }
          const c=game.input.vehicle
          return [c.throttle,c.handbrake,c.steer,game.vehicle.telemetry.speedKph,sweep,peak,roll]
        }
        light(.785)
        measure(3)
    }""")
    def run(name,n):
        stats=ev('measure('+str(n)+')')
        # Apply thresholds to the measured values, before display rounding.
        log(name,[round(x,6) for x in stats])
        if name in shots:snap(name,force=True)
        return stats
    # Dune Bash and Free Roam accelerate at different rates. Check the
    # initial launch in each, then enter the turn at a steady driving speed.
    free=ev("""!game.settings.duneBash && !game.lap && !game.karak &&
               !game.sprint?.active && !game.challenge && !game.expedition""")
    touch('Start',go)
    straight=run('accelerate',64)
    if free:
        assert straight[0]>.9 and 45<straight[3]<55 and straight[4]<.03,straight
        straight=run('free-entry',68)
    assert straight[0]>.9 and straight[3]>55 and straight[4]<.03,straight
    # Project travel onto the lateral axis at turn entry. Starts such as
    # Fossil Rock point diagonally across the map, unlike Liwa's +Z start.
    ev('''()=>{
       const f=game.forward.clone().set(0,0,1).applyQuaternion(game.curQuat)
       const lateral=f.clone().set(f.z,0,-f.x).normalize()
       const entry=game.curPos.clone()
       const sign=game.settings.invertSteering?1:-1
       window.turnTravel=()=>game.curPos.clone().sub(entry).dot(lateral)*sign
    }''')
    touch('Start',go,left)
    run('steer',4)
    move(slide,left)
    drift=run('glide',25 if free else 14)
    # The powered slide starts at 0.58. Slide assist then releases up to
    # 55% (68% in the buggy) as slip increases. Test bite and release
    # separately so a faster launch doesn't look like a lost press.
    bite,buggy=ev("[initialBrake,game.settings.vehicle.body==='buggy']")
    log('Powered slide bite',bite)
    assert abs(bite-.58)<.001,bite
    floor=.58*(.32 if buggy else .45) if drift[4]>.1 else .58
    assert floor-.001<=drift[1]<=.581,drift
    assert drift[0]>.55 and abs(drift[2])>.4 and drift[5]>.1,drift
    if free:
        # A small controlled slip here, with both thumbs still active.
        assert .05<drift[4]<.2,drift
    else:
        assert drift[4]>.1,drift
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
    shift=ev('turnTravel()')
    log('Left travel in metres',shift)
    assert shift>.25,shift
    move(go,left)
    catch=run('drive',1)
    assert catch[1]==0,catch
    touch('End')
    touch('Start',go)
    exit=run('exit',25)
    if free and ev("game.settings.region==='lahbab'"):
        # The Lahbab Free Roam start reaches the turn much more slowly
        # than the Liwa run. Check release at the same instant, then
        # sample acceleration over another third of a second.
        assert exit[0]>.9 and exit[1]==0 and exit[2]==0 and exit[3]>catch[3],exit
        exit=run('lahbab-exit',10)
    assert exit[0]>.9 and exit[1]==0 and exit[2]==0 and exit[3]>40,exit
    touch('Cancel')
    coast=run('coast',12)
    assert coast[0]==coast[1]==coast[2]==0,coast
    touch('Start',slide)
    direct=run('brake',3)
    assert direct[0]==0 and direct[1]>.9
    touch('End')
    if cycles:
        # Move two contacts onto the brake and peel one away. The driver
        # must still brake until the second finger is lifted, even with
        # another finger on the throttle. Sample before advancing physics.
        def pedals():
            return ev('''()=>{
                const input={}
                const active=game.input.touch.poll(input,game.chase.camera,1/30)
                return [active,input.brake,input.throttle,document.querySelectorAll('.drive-pad .down').length]
            }''')
        brake=hit('brake')
        hold=hit('brake',2)
        hold['x']+=6
        touch('Start',go)
        touch('Start',go,hold)
        assert pedals()==[True,1,0,2]
        move(brake,hold)
        assert pedals()==[True,1,0,1]
        move(go,hold)
        assert pedals()==[True,1,0,2]
        touch('Cancel')
        assert pedals()==[False,0,0,0]
        log('Two contacts share brake and cancel cleanly')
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


def reverse_button(page, log, webkit, out):
    """Hold the real button through a stop, release and drive forward again."""
    ev = page.evaluate
    cdp = None if webkit else page.context.new_cdp_session(page)
    brake = page.locator('.drive-pad .pedal-brake')
    brake.wait_for(state='visible')
    def hold(pedal):
        b = page.locator('.drive-pad .pedal-' + pedal).bounding_box()
        x, y = b['x'] + b['width']/2, b['y'] + b['height']/2
        if cdp:
            cdp.send('Input.dispatchTouchEvent', dict(type='touchStart',touchPoints=[dict(x=x,y=y,id=1)]))
        else:
            page.mouse.move(x,y)
            page.mouse.down()
    def lift():
        if cdp:
            cdp.send('Input.dispatchTouchEvent', dict(type='touchEnd',touchPoints=[]))
        else:
            page.mouse.up()
    ev("""()=>{
      game.input.update=controlsUpdate
      const pedal=document.querySelector('.pedal-brake')
      window.pedalFrames=frames=>{
        for(let j=0;j<frames;j++){
          drive(1)
          if(game.vehicle.reverseRamp>0 && game.vehicle.telemetry.forwardSpeed>0.55)
            throw Error('Reverse engaged while travelling forward')
        }
        const rect=pedal.querySelector('span').getBoundingClientRect()
        if(rect.width>pedal.clientWidth)throw Error('Pedal caption does not fit')
        return [game.vehicle.telemetry.forwardSpeed, game.vehicle.reverseRamp,
          pedal.classList.contains('reversing'),pedal.textContent]
      }
    }""")
    def run(n):
        return ev('pedalFrames('+str(n)+')')
    hold('brake')
    tap=run(3)
    assert not tap[1] and not tap[2],tap
    lift()
    run(6)
    hold('brake')
    rest=run(19)
    log('Reverse from rest',rest)
    assert rest[0]<-.15 and rest[1]>.9 and rest[2] and rest[3]!=tap[3],rest
    page.screenshot(path=out/'reverse.jpg',type='jpeg')
    lift()
    release=run(1)
    assert not release[1] and not release[2] and release[3]==tap[3],release
    hold('go')
    for _ in range(24):
        moving=run(3)
        if moving[0]>3:break
    assert moving[0]>3,moving
    lift()
    hold('brake')
    slowing=run(2)
    assert slowing[0]>0 and not slowing[1] and not slowing[2],slowing
    for _ in range(40):
        reverse=run(3)
        if reverse[0]<-.45 and reverse[1]>.9:break
    log('Forward, braking, reversing',moving,slowing,reverse)
    assert reverse[0]<-.45 and reverse[1]>.9 and reverse[2],reverse
    lift()
    assert run(1)[1:]==release[1:]
