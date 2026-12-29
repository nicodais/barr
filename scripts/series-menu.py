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
layout="""()=>{
 const pos=s=>document.querySelector(s)?.getBoundingClientRect()
 const hits=(a,b)=>a&&b&&a.width>0&&b.width>0&&a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&a.bottom>b.top+1
 const errors=[]
 for(const key of ['.mapselect-eyebrow','.carselect-title','.drive-modes']){
   if(hits(pos(key),pos('.summit-nav')))errors.push(key)
 }
 const row=pos('.summit-nav')
 if(row.x<0||row.right>innerWidth+1)errors.push('overflows')
 return errors
}"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    issues=[]
    for lang in ['en','ar']:
      page=browser.new_page(viewport={'width':1280,'height':720},offline=True)
      page.set_default_timeout(360000)
      page.route('https://game.local/**',serve)
      page.on('pageerror',lambda e:issues.append(str(e)[:180]))
      page.add_init_script(pad)
      page.add_init_script("localStorage.setItem('shamal.options.language','"+lang+"')")
      page.goto('https://game.local/',wait_until='domcontentloaded')
      page.locator('.showcase.is-open').wait_for()
      page.locator('.showcase .drive-modes button').nth(0).click()
      press=lambda n:page.evaluate('n=>press(n)',n)
      press(5)
      assert page.locator('.side-event').is_visible()
      print(lang,'D-pad',press(13),flush=True)
      assert 'side-event' in press(13)[0]
      assert 'sprint-start' in press(13)[0]
      assert 'side-event' in press(12)[0]
      press(5)
      assert not page.locator('.side-event').is_visible()
      press(5)
      assert page.locator('.side-event').is_visible()
      press(5)
      assert page.locator('.k-challenge').is_visible()
      press(4)
      assert page.locator('.side-event').is_visible()
      assert press(8)[1]=='tour'
      assert page.locator('dialog.basecamp[open] .series-event').count()==7
      for name in ['derby','sprint','expedition','bash','roam','karak']:
          assert press(13)[1]==name,name
      press(1)
      page.keyboard.press('s')
      page.locator('dialog.basecamp[open] .series-event').first.wait_for()
      assert page.evaluate('document.activeElement.dataset.event')=='tour'
      page.keyboard.press('Escape')
      page.locator('.basecamp').wait_for(state='hidden')
      for w,h in [(1280,720),(814,375),(720,392),(650,360),(585,334),(584,310),(568,320),(460,774),(414,896),(410,827),(409,840),(390,844),(370,645),(360,480),(320,568),(280,370)]:
          page.set_viewport_size({'width':w,'height':h})
          page.wait_for_timeout(110)
          for mode in [0,1,2,3,4]:
              page.locator('.drive-modes button').nth(mode).evaluate('b=>b.click()')
              errors=page.evaluate(layout)
              if errors:issues.append((w,h,lang,mode,errors))
          if w in [1280,568,410,390,585]:
              page.screenshot(path=out/f'home-{w}-{lang}.jpg',quality=90,animations='disabled')
              page.keyboard.press('s')
              page.screenshot(path=out/f'series-{w}-{lang}.jpg',quality=90,animations='disabled')
              page.keyboard.press('Escape')
              page.locator('.basecamp').wait_for(state='hidden')
      print(lang,'controls and header checks',len(issues),issues[:6],flush=True)
      page.close()
    browser.close()
    assert not issues,issues[:10]
    print('Passed')
