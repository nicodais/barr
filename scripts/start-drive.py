"""Exercise all four modes and both Karak variants on the actual game. No clock or graphics benchmarks."""
import argparse,os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from start_menu import choose

parser=argparse.ArgumentParser()
parser.add_argument('--tow',action='store_true')
source=parser.add_mutually_exclusive_group()
source.add_argument('--offline',action='store_true',help='Open the standalone HTML directly from disk')
source.add_argument('--embedded',action='store_true',help='Test the same HTML at an offline origin when file navigation is unavailable')
parser.add_argument('--webkit',action='store_true')
parser.add_argument('--races', default='karak,roam,free,sport,wadi,classic')
args=parser.parse_args()
def serve(route):
    path=urlparse(route.request.url).path
    route.fulfill(path=Path('dist')/(path[1:] or 'index.html'))

with sync_playwright() as p:
    browser=(p.webkit.launch(executable_path=p.webkit.executable_path) if args.webkit else
             p.chromium.launch(executable_path=os.getenv('CHROME'),args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage']))
    errors=[]
    for index,kind in enumerate(args.races.split(',')):
        event='karak' if kind in ('wadi','classic') else kind
        def capture(e):
            errors.append(str(e)[:240])
            print('ERROR',event,errors[-1],flush=True)
        vehicle=('pickup','buggy','moto','wagon')[index%4]
        page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        page.set_default_timeout(160000)
        # Load the standalone file directly. Passing the embedded game through
        # Playwright's request pipe repeatedly serializes the entire archive.
        if args.embedded:
            # Use the same offline origin technique as drive-inputs.py.
            # No server, extra assets or fallback to the regular web build.
            page.context.set_offline(True)
            address = 'https://drive.local/'
            def standalone(route):
                if route.request.url == address+'?graphics=compat':
                    route.fulfill(path='out/Shamal-Dune-Bash.html',content_type='text/html')
                else:
                    capture('Unexpected request for '+route.request.url)
                    route.abort()
            page.route('**/*', standalone)
        elif args.offline:
            address = Path('out/Shamal-Dune-Bash.html').resolve().as_uri()
            page.route('http://**/*',lambda r:r.abort())
            page.route('https://**/*',lambda r:r.abort())
        else:
            address = 'https://drive.local/'
            page.route('https://drive.local/**',serve)
        page.on('pageerror',capture)
        page.on('console',lambda m:capture(m.text) if m.type=='error' else None)
        page.add_init_script("""localStorage.setItem('dune.settings.v3', JSON.stringify({muted:true,quality:'low',region:'sunbowl',vehicle:{body:'buggy'}}))""")
        if index%2:page.add_init_script("localStorage.setItem('shamal.options.language','ar')")
        page.goto(address+'?graphics=compat',wait_until='domcontentloaded')
        choose(page,event,vehicle,series=event in ('roam','sport'))
        if kind in ('wadi','classic'):
            page.locator('.dispatch-tabs button').last.tap()
            if kind=='wadi':page.locator('.wadi-tile').tap()
            else:page.locator('.mapselect-card[data-value="liwa"]').first.tap()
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
          if ((g.desertField?.peaks.length ?? 0) !== (Desert.delivery || Desert.wadi ? 0 : 8))
            throw Error('Wrong map for active event')
          const maps=document.querySelectorAll('#ui .mini-map')
          if(maps.length!==1) throw Error('Expected a single minimap')
          const nav=maps[0]
          const center=nav.getContext('2d').getImageData(nav.width/2,nav.height/2,1,1).data
          if(center[0]<230 || !center[3] || getComputedStyle(nav).pointerEvents!=='none')
            throw Error('Missing map marker or blocked controls')
          g.menu.sync()
          if (g.sprint || g.lap || g.expedition || Desert.daily || document.querySelector('.sprint-button'))
            throw Error('Retired mode initialized')
          if (g.menu.regionRow.children.length!==4 || !['liwa','badayer','lahbab','fossilrock'].includes(g.settings.region))
            throw Error('Invalid desert selector or saved circuit')
          const event=g.karak?'karak':g.challenge?g.challenge.run.kind:g.settings.duneBash?'sport':'free'
          if (event==='karak' && Desert.delivery && Desert.wadi) throw Error('Ambiguous Karak setup')
          return [event,g.settings.vehicle.body,g.settings.region,!!Desert.wadi,
                  !g.director&&!g.subtitles&&!document.querySelector('.radio,.start-menu'),
                  JSON.parse(localStorage.getItem('dune.settings.v3')).vehicle.body,!!Desert.delivery]
        }""")
        print(kind,vehicle,state,flush=True)
        if state[:2]!=[event,vehicle] or not state[4] or state[3]!=(kind=='wadi') or state[6]!=(kind=='karak'):
            errors.append((event,vehicle,state))
        if args.tow: print(kind,page.evaluate(Path('scripts/tow-study.js').read_text()),flush=True)
        page.close()
    browser.close()
    assert not errors,errors
