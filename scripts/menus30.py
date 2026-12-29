"""Inspect English and Arabic Explore menus before loading the 3D world."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
out=Path("out/menu30")
out.mkdir(parents=True,exist_ok=True)
def handle(route):
    file=Path('dist')/(urlparse(route.request.url).path[1:] or 'index.html')
    route.fulfill(path=file)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROME"),args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    for lang in ('en','ar'):
        for size in [(320,640),(1280,720)]:
            mobile=size[0]<1000
            p=b.new_page(viewport={'width':size[0],'height':size[1]},has_touch=mobile,is_mobile=mobile,offline=True)
            p.set_default_timeout(115000)
            p.route('https://ride.local/**',handle)
            errors=[]
            p.on("pageerror",lambda err:errors.append(str(err)[:300]))
            p.add_init_script("localStorage.setItem('shamal.options.language','"+lang+"'); localStorage.setItem('shamal.workshop.1',JSON.stringify({cash:1500,xp:400}))")
            p.goto('https://ride.local/?expedition=moreeb',wait_until='domcontentloaded')
            p.locator('.basecamp[open]').wait_for()
            p.keyboard.press('Escape')
            p.locator('.basecamp').wait_for(state='hidden')
            p.keyboard.press('e')
            p.locator('.basecamp[open]').wait_for()
            for page in [0,1,2]:
                p.locator('.basecamp header button').nth(page).click()
                if page==0:
                    p.locator('.hub-option').click()
                    assert p.locator('.hub-option').get_attribute('aria-pressed')=='true'
                    p.locator('.hub-trips button').last.click()
                    assert p.locator('.hub-option').count()==0
                if page==1:
                    p.locator('.hub-part button').nth(0).click()
                    p.locator('.hub-plate input').fill('47R01')
                    assert p.locator('.hub-plate input').input_value()=='4701'
                    p.locator('.hub-plate input').blur()
                for size in ([(320,640),(667,320),(390,844),(812,375)] if mobile else [(1280,720)]):
                    p.set_viewport_size(dict(width=size[0],height=size[1]))
                    p.evaluate("document.querySelector('.hub-content').scrollTop=0")
                    bad=p.evaluate("""() => {
                  let all=[...document.querySelectorAll('.basecamp button,.basecamp input')].filter(x=>x.getClientRects().length)
                  const overlaps=(a,b)=>a.top+1<b.bottom && a.bottom>b.top+1 && a.left+1<b.right && a.right>b.left+1
                  const frame=document.querySelector('.hub-content').getBoundingClientRect()
                  all=all.filter(a=>!a.closest('.hub-content')||(a.getBoundingClientRect().bottom>frame.top&&a.getBoundingClientRect().top<frame.bottom))
                  const issue=all.filter((a,i)=>all.slice(i+1).some(b=>!!a.closest('.hub-content')===!!b.closest('.hub-content') && overlaps(a.getBoundingClientRect(),b.getBoundingClientRect()))||a.scrollWidth>a.offsetWidth+2||a.getBoundingClientRect().left<0||a.getBoundingClientRect().right>innerWidth+.5)
                  return issue.map(x=>[x.textContent,x.scrollWidth,x.offsetWidth])
                }""")
                    print(lang,size,page,bad,flush=True)
                    if bad or (page==1 and size[0] in (320,667,812)):
                        p.screenshot(path=out/f'{lang}{size[0]}-{page}.jpg',quality=82,animations='disabled')
                    assert not errors,errors
                    assert not bad,(lang,size,page,bad)
            p.close()
    b.close()
