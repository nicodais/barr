"""Check menu navigation using the game's actual Gamepad API polling and keyboard."""
import argparse
from pathlib import Path
from urllib.parse import urlparse
import os
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser()
parser.add_argument('--root',default='dist')
parser.add_argument('--offline',action='store_true')
parser.add_argument('--output',default='out/series-menu')
args=parser.parse_args()
out=Path(args.output)
out.mkdir(parents=True,exist_ok=True)
def serve(route):
    url=urlparse(route.request.url)
    if url.hostname!='game.local':return route.abort()
    if args.offline:
        assert url.path=='/'
        return route.fulfill(path='out/Shamal-Dune-Bash.html',content_type='text/html')
    route.fulfill(path=Path(args.root)/(url.path[1:] or 'index.html'))

pad="""(()=>{
  const buttons=Array.from({length:17},()=>({value:0,pressed:false}))
  const pad={connected:true,index:0,id:'Standard Gamepad',mapping:'standard',axes:[0,0,0,0],buttons}
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})
  const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
  window.press=async id=>{
    await next()
    buttons[id].pressed=true
    await next()
    buttons[id].pressed=false
    await next()
    return [document.activeElement.className,document.activeElement.dataset?.event]
  }
})()"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    for language in ('en','ar'):
        page=browser.new_page(viewport=dict(width=1280,height=720))
        page.set_default_timeout(160000)
        issues=[]
        page.route('https://game.local/**',serve)
        page.on('pageerror',lambda e:issues.append(str(e)[:200]))
        page.add_init_script(pad)
        page.add_init_script("localStorage.setItem('shamal.options.language','"+language+"')")
        page.add_init_script("localStorage.setItem('dune.settings.v3',JSON.stringify({vehicle:{body:'moto'}}))")
        page.goto('https://game.local/',wait_until='domcontentloaded')
        press=lambda k:page.evaluate('n=>press(n)',k)
        step=lambda:page.locator('.start-menu').get_attribute('data-step')
        def runtime():
            return page.evaluate("!!window.Desert")
        assert step()=='race' and not runtime()
        lineup = ['karak', 'roam', 'free', 'sport']
        assert page.locator('.race-choice').evaluate_all('els=>els.map(b=>b.dataset.race)')==lineup
        assert page.locator('.race-choice strong').all_text_contents()==(
            ['Karak Rush','Trail Hunt','Free Roam','Dune Bash'] if language=='en' else
            ['توصيل الكرك','صيد العلامات','تجوال حر','تطعيس'])
        for retired in ('sprint','derby','tour','expedition','daily','bash','unknown'):
            page.evaluate('id=>ShamalStart.chooseRace(id)',retired)
            assert step()=='race' and not runtime()
        page.keyboard.press('x')
        press(2)
        assert not runtime() and step()=='race'
        press(0)
        assert not runtime() and step()=='vehicle'
        assert page.locator('.ride-choice').count()==4
        press(2)
        page.keyboard.press('x')
        assert not runtime() and step()=='vehicle'
        press(1)
        assert step()=='race'
        assert press(8)[1]=='karak'
        assert page.locator('.series-event').evaluate_all('els=>els.map(b=>b.dataset.event)')==lineup
        press(0)
        assert step()=='vehicle' and not runtime()
        press(13)
        press(0)
        page.locator('.start-drive').wait_for()
        assert page.evaluate("ShamalStart.race==='karak'&&ShamalStart.body==='buggy'")
        assert page.locator('.dispatch-job:visible').count()==3
        press(1)
        page.keyboard.press('Escape')
        assert step()=='race'
        page.keyboard.press('e')
        page.locator('.basecamp[open] .hub-kit').wait_for()
        profile = page.locator('.garage-profile')
        assert profile.locator('details div').count()==3
        profile.locator('img').evaluate('img=>img.decode()')
        profile.locator('button').click()
        assert profile.locator('button').get_attribute('aria-pressed')=='true'
        assert page.evaluate("JSON.parse(localStorage.getItem('shamal.passport.1')).favorite===ShamalStart.passport.favorite")
        page.keyboard.press('Escape')
        page.locator('.basecamp').wait_for(state='hidden')
        for kind in lineup:
            page.keyboard.press('s')
            page.locator(f'.series-event[data-event="{kind}"]').click()
            assert step()=='vehicle'
            page.keyboard.press('x')
            assert step()=='vehicle'
            page.keyboard.press('Escape')
        page.locator('[data-race=karak]').click()
        page.locator('[data-vehicle=moto]').click()
        assert page.locator('.dispatch-job:visible').count()==3
        page.locator('.dispatch-job').nth(1).click()
        assert page.locator('.dispatch-job').nth(1).get_attribute('aria-pressed')=='true'
        page.locator('.dispatch-tabs button').last.click()
        assert page.locator('.wadi-tile').is_visible()
        page.locator('.k-challenge').click()
        page.locator('#k-code').fill('K-765')
        page.locator('#k-code').press('Enter')
        assert page.locator('.dispatch-job:visible').count()==3
        assert '765' in page.locator('.k-challenge').text_content()
        assert not page.locator('.wadi-tile').is_visible()
        page.locator('.k-challenge').click()
        page.locator('#k-code').fill('K-200-7LK-0')
        page.locator('#k-code').press('Enter')
        assert page.locator('.dispatch-job:visible').count()==1
        assert '419' in page.locator('.dispatch-job:visible').text_content()
        page.locator('.k-challenge').click()
        page.locator('#k-code').fill('W-820')
        page.locator('#k-code').press('Enter')
        assert page.locator('.wadi-tile.is-active').is_visible()
        page.locator('.k-challenge').click()
        page.locator('#k-code').fill('D261217-122')
        page.locator('#k-code').press('Enter')
        assert step()=='setup' and page.locator('dialog.k-invite[open] [role=alert]').text_content()
        page.locator('.k-cancel').click()
        assert page.locator('.wadi-tile.is-active').is_visible()
        page.locator('.race-link').click()
        page.locator('[data-race=free]').click()
        page.locator('[data-vehicle=pickup]').click()
        assert not page.locator('.wadi-tile').is_visible()
        assert page.locator('.mapselect-card.is-active').first.get_attribute('data-value')=='liwa'
        assert page.locator('.mapselect-card:visible').count()==4
        assert not page.locator('[data-value=sunbowl],[data-value=switchback]').count()
        assert not issues,issues
        print(language,'Gamepad, keyboard, Series, Workshop, Karak and retired mode checks passed',flush=True)
        page.close()
    browser.close()
