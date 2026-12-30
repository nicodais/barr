"""Check local records, route navigation and the offline file action."""
import os, argparse
from threading import Thread
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
from start_menu import choose
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser()
parser.add_argument('--zip',action='store_true')
options=parser.parse_args()
out=Path('out/log')
out.mkdir(parents=True,exist_ok=True)
def serve(route):
    path=urlparse(route.request.url).path[1:]
    return route.fulfill(path=Path('dist')/(path or 'index.html'))
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True,executable_path=os.getenv('CHROME'),args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,offline=True)
    p.set_default_timeout(240000)
    issues=[]
    p.on('pageerror', lambda e:issues.append(str(e)[:200]))
    p.on('console',lambda e:issues.append(e.text[:200]) if e.type=='error' else None)
    p.route('https://ride.local/**',serve)
    p.goto('https://ride.local/guide.html',wait_until='domcontentloaded')
    p.evaluate("""()=>{
       localStorage.setItem('shamal.lines.1.liwa',JSON.stringify({points:5732,drift:28.1,air:53,links:4}))
       localStorage.setItem('shamal.karak.rush.v1.liwa','301')
       localStorage.setItem('shamal.sprints.v1.liwa',JSON.stringify({time:40,splits:[4,8,12,16,20,24,28,32,36,40]}))
       localStorage.setItem('shamal.options.mode','karak')
       localStorage.setItem('shamal.challenges.1.bash.liwa','9253')
       localStorage.setItem('shamal.challenges.1.roam.liwa','47.26')
       localStorage.setItem('shamal.workshop.1',JSON.stringify({stamps:{roam:3,derby:2}}))
    }""")
    p.reload()
    p.evaluate('document.fonts.ready')
    assert p.locator('#total').inner_text()=='4 / 16'
    stats = p.locator('#record .stat b').all_text_contents()
    assert stats==['5,732','28 m','301','—','0:47.26','3 / 12'],stats
    p.evaluate("""async()=>{for(const img of document.images){img.loading='eager'; await img.decode()}}""")
    for lang in ['en','ar']:
        for w,h in [(390,844),(720,342),(320,496),(280,370),(1440,900)]:
            p.set_viewport_size({'width':w,'height':h})
            for i,depth in [(0,39),(2,54),(1,91)]:
                btn=p.locator('.turn button').nth(i)
                btn.click()
                assert btn.get_attribute('aria-pressed')=='true' and btn.bounding_box()['height']>=44
                assert p.locator('.turn figure:visible').count()==1
                assert p.locator('.turn figure:visible b').last.inner_text()==f'{depth} mm'
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert p.locator('.try-liwa').get_attribute('href')=='/?mode=bash&terrain=liwa'
            if w in (390,1440):
                p.locator('#slide').screenshot(path=out/f'lesson-{lang}-{w}.jpg',quality=92)
            for i in range(4):
                p.locator('.tabs button').nth(i).evaluate('(b)=>b.click()')
                assert p.locator('html').get_attribute('lang')==lang
                assert p.locator('#record svg circle').count()==6
                assert p.locator('li').count()==4
                assert p.evaluate('document.documentElement.scrollWidth') <= w,(lang,w,i,p.evaluate('document.documentElement.scrollWidth'))
                if w in (390,1440) and i==0:
                    p.screenshot(path=out/f'{lang}-{w}.jpg',quality=89,full_page=True)
        p.locator('.lang').click()
    print('Verified 40 log layouts, records, four routes and two languages.',flush=True)
    p.locator('.tabs button').nth(1).click()
    assert p.locator('#free').get_attribute('href')=='/?mode=roam&terrain=fossilrock'
    assert p.locator('#hunt').get_attribute('href')=='/?mode=hunt&terrain=fossilrock'
    p.locator('#hunt').click()
    assert p.locator('.race-choice.requested').get_attribute('data-race')=='roam'
    choose(p,'roam')
    assert p.locator('.mapselect-card.is-active[data-value="fossilrock"]').count()==1
    p.goto('https://ride.local/guide.html#fossilrock')
    p.locator('#drive').click()
    assert p.locator('.race-choice.requested').get_attribute('data-race')=='sport'
    choose(p,'sport')
    assert p.locator('.mapselect-card.is-active[data-value="fossilrock"]').count()==1
    assert not issues,issues
    print('Fossil Rock selected over previously saved Karak setting.',flush=True)
    if options.zip:
        # Chromium's download manager bypasses page.route for the direct
        # archive transfer. Serve the same static files over loopback.
        p.close()
        class Handler(SimpleHTTPRequestHandler):
            def log_message(self,*args):pass
        with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler, directory='dist')) as server:
            Thread(target=server.serve_forever,daemon=True).start()
            host='http://127.0.0.1:'+str(server.server_port)
            p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,accept_downloads=True)
            p.route('**/*',lambda r:r.continue_() if r.request.url.startswith((host+'/', 'blob:'+host+'/')) else r.abort())
            p.goto(host+'/download.html')
            assert p.locator('[href="/guide.html"]').is_visible()
            p.set_default_timeout(110000)
            for language in ['en','ar']:
                assert p.locator('html').get_attribute('lang')==language
                for w,h in [(390,844),(280,370),(320,496),(568,320),(844,390),(1200,779)]:
                    p.set_viewport_size(dict(width=w,height=h))
                    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), (w,h,language)
                    assert p.locator('#zip').bounding_box()['height']>=44
                    assert p.locator('#pack').bounding_box()['height']>=44
                    if w in (390,568,1200):
                        p.screenshot(path=out/f'pack-{language}-{w}.jpg',type='jpeg',quality=93,full_page=True)
                p.locator('#lang').click()
            p.set_viewport_size(dict(width=390,height=844))
            assert p.locator('html').get_attribute('lang')=='en'
            # A truncated response must not generate an HTML file. Retry on
            # the same document and verify both successful downloads below.
            p.route('**/*Offline.zip',lambda route:route.fulfill(status=200,body='short'),times=1)
            p.locator('#pack').click()
            p.wait_for_function("document.querySelector('#state').textContent.includes('Retry')")
            assert p.locator('#save').is_hidden() and p.locator('#pack').is_enabled()
            print('Download layouts, language and short transfer recovery passed.',flush=True)
            for name,path in [('#zip','dist/Shamal-0.36-Offline.zip'),('#pack','out/Shamal-Dune-Bash.html')]:
                with p.expect_download(timeout=75000) as download:
                    p.locator(name).click()
                data=download.value
                assert data.suggested_filename==Path(path).name
                assert data.path().read_bytes()==Path(path).read_bytes()
                print('Verified browser download',path,flush=True)
            nojs=b.new_page(viewport={'width':320,'height':560},java_script_enabled=False)
            nojs.route('**/*',lambda r:r.continue_() if r.request.url.startswith(host+'/') else r.abort())
            nojs.goto(host+'/download.html')
            assert nojs.locator('#zip').is_visible() and nojs.locator('#pack').is_hidden()
            assert nojs.locator('#zip').get_attribute('download')=='Shamal-0.36-Offline.zip'
            nojs.close()
            print('Direct ZIP link present without JavaScript.',flush=True)
            server.shutdown()
    b.close()
