"""Exercise all ten starts on the actual game. No clock or graphics benchmarks."""
import argparse,os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from start_menu import choose

parser=argparse.ArgumentParser()
parser.add_argument('--offline',action='store_true')
parser.add_argument('--webkit',action='store_true')
parser.add_argument('--races', default='sprint,derby,tour,expedition,bash,roam,karak,daily,sport,free')
args=parser.parse_args()
def serve(route):
    path=urlparse(route.request.url).path
    if args.offline:
        assert path=='/',path
        route.fulfill(path='out/Shamal-Dune-Bash.html',content_type='text/html')
    else:
        route.fulfill(path=Path('dist')/(path[1:] or 'index.html'))

with sync_playwright() as p:
    browser=(p.webkit.launch(executable_path=p.webkit.executable_path) if args.webkit else
             p.chromium.launch(executable_path=os.getenv('CHROME'),args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage']))
    errors=[]
    for index,event in enumerate(args.races.split(',')):
        def capture(e):
            errors.append(str(e)[:240])
            print('ERROR',event,errors[-1],flush=True)
        vehicle='wagon' if event=='daily' else ('pickup','buggy','moto','wagon')[index%4]
        page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        page.set_default_timeout(105000)
        page.route('https://drive.local/**',serve)
        page.on('pageerror',capture)
        page.on('console',lambda m:capture(m.text) if m.type=='error' else None)
        page.add_init_script("""localStorage.setItem('dune.settings.v3', JSON.stringify({muted:true,quality:'low',vehicle:{body:'buggy'}}))""")
        if index%2:page.add_init_script("localStorage.setItem('shamal.options.language','ar')")
        page.goto('https://drive.local/?graphics=compat',wait_until='domcontentloaded')
        choose(page,event,vehicle,series=event in ('sprint','tour','roam','expedition'))
        if event=='karak':page.locator('.wadi-tile').tap()
        if event=='expedition':page.locator('.trip-options button').nth(3).tap()
        page.evaluate("""()=>{
          const attach=Desert.attach,raf=requestAnimationFrame
          Desert.attach=async g=>{await attach(g);window.game=g;Desert.draw=()=>{};g.rig.renderer.render=()=>{}}
          window.requestAnimationFrame=cb=>cb.length?1:raf(cb)
        }""")
        page.locator('.start-drive').tap()
        page.wait_for_function('window.game&&!game.choosing',polling=300)
        state=page.evaluate("""()=>{
          const g=game
          for(let i=0;i<6;i++)g.frame(g.lastTime+33.34)
          const maps=document.querySelectorAll('#ui .mini-map')
          if(maps.length!==1) throw Error('Expected a single minimap')
          const nav=maps[0]
          const center=nav.getContext('2d').getImageData(nav.width/2,nav.height/2,1,1).data
          if(center[0]<230 || !center[3] || getComputedStyle(nav).pointerEvents!=='none')
            throw Error('Missing map marker or blocked controls')
          const event=g.karak?(Desert.daily?'daily':'karak'):
            g.expedition?'expedition':g.challenge?g.challenge.run.kind:
            g.sprint?.active?'sprint':g.lap?(['sunbowl','switchback'].includes(g.settings.region)?'derby':'tour'):
            g.settings.duneBash?'sport':'free'
          return [event,g.settings.vehicle.body,g.settings.region,!!Desert.wadi,
                  !g.director&&!g.subtitles&&!document.querySelector('.radio,.start-menu'),
                  JSON.parse(localStorage.getItem('dune.settings.v3')).vehicle.body]
        }""")
        print(event,vehicle,state,flush=True)
        if state[:2]!=[event,vehicle] or not state[4] or (event=='daily' and state[5]!='buggy') or (event=='karak' and not state[3]):
            errors.append((event,vehicle,state))
        page.close()
    browser.close()
    assert not errors,errors
