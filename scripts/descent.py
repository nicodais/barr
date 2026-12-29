"""Exercise the full-throttle Liwa launch for every body with the shipped physics."""
from pathlib import Path
from urllib.parse import urlparse
import os
from playwright.sync_api import sync_playwright

def serve(route):
    name=urlparse(route.request.url).path
    route.fulfill(path=Path('dist')/(name[1:] or 'index.html'))

drive="""car=>{
  const g=game
  g.settings.vehicle.body=car
  g.rebuildVehicleView()
  g.restartRun(true)
  const t=g.vehicle.telemetry
  let launch=null,rolled=false,peak=0
  const jumps=[]
  for(let i=-32;i<764;i++){
    g.input.vehicle={...g.input.vehicle,throttle:i<0?0:1,brake:0,steer:0,handbrake:0}
    g.frame(g.lastTime+1000/60+.001)
    if(!Number.isFinite(t.speedKph))throw Error(car+' invalid speed')
    if(t.airborne&&!launch)launch={x:g.curPos.x,z:g.curPos.z,at:i}
    if(launch&&!t.airborne){
      const metres=Math.hypot(g.curPos.x-launch.x,g.curPos.z-launch.z)
      if(i-launch.at>15)jumps.push(Number(metres.toFixed(1)))
      launch=null
    }
    if(t.rolledOver)rolled=true
    peak=Math.max(peak,t.speedKph)
  }
  return {car,rolled,jumps,peak:Math.round(peak),z:g.curPos.z}
}"""
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME'),headless=True,args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    p=b.new_page(viewport=dict(width=412,height=675),offline=True,has_touch=True,is_mobile=True)
    p.set_default_timeout(360000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)[:200]))
    p.on('console',lambda e:errors.append(e.text[:200]) if e.type=='error' else None)
    p.route('https://ride.local/**',serve)
    p.add_init_script("localStorage.setItem('dune.settings.v3',JSON.stringify({muted:true,dayCycle:false,quality:'low'}))")
    p.goto('https://ride.local/?graphics=compat',wait_until='domcontentloaded')
    p.locator('.drive-modes button').nth(1).tap()
    p.locator('.sun-hours button').first.tap()
    p.evaluate("""()=>{
        const attach=Desert.attach
        Desert.attach=async g=>{await attach(g);window.game=g}
        const raf=requestAnimationFrame
        window.requestAnimationFrame=cb=>cb.length?1:raf(cb)
    }""")
    p.locator('.showcase .carselect-go').first.tap()
    p.wait_for_function('window.game&&!game.choosing',polling=300)
    p.wait_for_timeout(540)
    p.evaluate("""async()=>{
        const g=game
        if(Math.abs(g.timeOfDay.time-.128)>.001)throw Error('Dawn not applied')
        g.rig.renderer.render=()=>{}
        g.input.update=()=>{}
        await g.audio.unlock()
        if(!g.audio.ready)throw Error('Web Audio failed')
    }""")
    for car in ['wagon','pickup','moto','buggy','suhail']:
        result=p.evaluate(drive,car)
        print(result,flush=True)
        assert not result['rolled'] and len(result['jumps'])>=2 and result['z']>-35,result
    p.evaluate('game.menu.toggle()')
    values=p.evaluate("JSON.parse(localStorage.getItem('shamal.bests.liwa'))")
    assert values['jump']>65 and values['speed']>110,values
    print('Local bests',values)
    assert not errors,errors
    b.close()
