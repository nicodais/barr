"""Drive complete laps with the actual browser simulation, controls and recovery.
A test driver follows the survey ahead of the car. Only rasterization is skipped.
This runner never edits records or the physics state. Run from the project root.
"""
import argparse,json,os,time
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser()
parser.add_argument('--tour',type=int,default=-1,help='First stage index, zero based. Omit for Derby.')
parser.add_argument('--count',type=int,default=1)
parser.add_argument('--track',default='sunbowl')
parser.add_argument('--target',type=float,default=23)
parser.add_argument('--hz',type=int,default=30)
parser.add_argument('--limit',type=int,default=220)
parser.add_argument('--output',default='out/circuit')
parser.add_argument('--root',default='dist')
parser.add_argument('--arabic',action='store_true')
parser.add_argument('--replay',action='store_true')
parser.add_argument('--legacy',action='store_true')
parser.add_argument('--reports',action='store_true')
parser.add_argument('--size',default='844x390')
args=parser.parse_args()
dir=Path(args.output)
dir.mkdir(parents=True,exist_ok=True)
def serve(route):
 path=urlparse(route.request.url).path
 route.fulfill(path=Path(args.root)/(path[1:] or 'index.html'))
def log(*text):print(round(time.monotonic()-wall,2),*text,flush=True)
wall=time.monotonic()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),headless=True,
   args=['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage','--disable-background-timer-throttling'])
 w,h=map(int,args.size.split('x'))
 page=browser.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,offline=True)
 page.set_default_timeout(480000)
 errors=[]
 page.on('pageerror',lambda err:errors.append(str(err)[:180]))
 page.on('console',lambda msg:errors.append(msg.text[:180]) if msg.type=='error' else None)
 page.route('https://drive.local/**',serve)
 page.add_init_script("localStorage.setItem('dune.settings.v3',JSON.stringify({muted:true,steeringAssist:true,quality:'low',dayCycle:false}))")
 if args.arabic:page.add_init_script("localStorage.setItem('shamal.options.language','ar')")
 if args.tour>=0:page.add_init_script("localStorage.setItem('shamal.options.route','"+str(args.tour)+"')")
 page.goto('https://drive.local/?graphics=compat',wait_until='domcontentloaded')
 page.locator('.drive-modes button').nth(0 if args.tour>=0 else 2).tap()
 if args.tour<0:page.locator('.mapselect-card[data-value="'+args.track+'"]').tap()
 page.evaluate("""()=>{
   const attach=Desert.attach,raf=requestAnimationFrame
   Desert.attach=async g=>{await attach(g);window.game=g;Desert.draw=()=>{};g.rig.renderer.render=()=>{}}
   window.requestAnimationFrame=cb=>cb.length?1:raf(cb)
 }""")
 page.locator('.showcase .carselect-go').first.tap()
 page.wait_for_function('window.game && !game.choosing',polling=500)
 page.evaluate("""cfg=>{
  const g=game
  g.input.update=()=>{}
  const clip=(n,a,b)=>Math.min(b,Math.max(a,n))
  const recover=g.recoverVehicle.bind(g)
  let history,stopped,reset,peak
  g.recoverVehicle=()=>{reset++;recover()}
  window.newRace=()=>{
    history=[];stopped=0;reset=0;peak=0
    return [g.settings.region,g.lap.course.stageId, Math.round(g.lap.course.length),g.race.gold,g.settings.vehicle.body]
  }
  window.pilot=frames=>{
    const lap=g.lap,route=lap.course
    for(let n=0;n<frames;n++){
      const p=g.curPos, t=g.vehicle.telemetry,s=lap.s,v=Math.max(0,t.forwardSpeed),q=g.curQuat
      const ahead=route.at(s+clip(7+v*.62,9,31))
      const near=route.at(s+5),far=route.at(s+10+v*1.6)
      const curve=Math.acos(clip(near.fx*far.fx+near.fz*far.fz,-1,1))
      const yaw=Math.atan2(2*(q.y*q.w+q.x*q.z),1-2*(q.y*q.y+q.z*q.z))
      const bearing=Math.atan2(ahead.x-p.x,ahead.z-p.z)-yaw
      const steer=clip(2.1*Math.sin(bearing),-1,1)
      const pace=Math.max(12,cfg.target-Math.min(11,curve*11))
      const throttle=clip(.25+(pace-v)*.23,0,1),brake=clip((v-pace-1)*.22,0,.55)
      g.input.vehicle={...g.input.vehicle,throttle,steer,brake,handbrake:0}
      g.frame(g.lastTime+1000/cfg.hz+.0001)
      if(!Number.isFinite(p.y)||!g.running) throw Error('Game stopped')
      peak=Math.max(peak,t.speedKph)
      stopped=v<1?stopped+1:0
      if(stopped>cfg.hz*5){g.recoverVehicle();stopped=0}
      if(n%cfg.hz===0)history.push([lap.lap,lap.gate,Math.round(lap.progress),Math.round(t.speedKph),+steer.toFixed(2),reset])
      if(!g.finish.element.hidden||(cfg.legacy&&lap.lap>1))break
    }
    return {progress:Math.round(lap.progress),gate:lap.gate,lap:lap.lap,elapsed:lap.elapsed,last:lap.last,done:!g.finish.element.hidden,history:history.at(-1),peak:Math.round(peak),reset,replay:g.highlights?.duration}
  }
  window.report=()=>history
 }""",vars(args))
 for i in range(args.count):
    stage=page.evaluate('newRace()')
    log('Starting',stage)
    if args.tour>=0:assert stage[1]==(args.tour+i)%12,stage
    else:assert stage[0]==args.track
    for sec in range(0,args.limit,10):
       result=page.evaluate('pilot('+str(10*args.hz)+')')
       log(sec+10,json.dumps(result))
       assert not errors,errors
       if result['done'] or (args.legacy and result['lap']>1):break
    (dir/f'lap-{i}.json').write_text(json.dumps([stage,result,page.evaluate('report()')]))
    assert result['last']>0,result
    if args.legacy and args.tour<0:break
    assert result['done']
    page.evaluate('pilot(1)')
    page.screenshot(path=dir/f'finish-{i}.jpg',quality=93)
    if args.reports:
       from result_check import check_report
       check_report(page,dir,str(i),download=i==0)
    if args.replay:
       page.locator('.finish .lap-watch').first.click()
       page.evaluate('pilot(2)')
       assert page.evaluate('game.highlights.active')
       page.evaluate('game.highlights.close();pilot(1)')
       assert not page.evaluate('game.highlights.active')
    if i+1<args.count:
       page.locator('.finish .finish-actions button').nth(1).click()
       page.evaluate('pilot(1)')
       assert page.evaluate('game.finish.element.hidden')
 assert not errors,errors
 log('Passed')
 browser.close()
