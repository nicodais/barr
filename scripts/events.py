"""Check the selectable area of every menu screen at phone and desktop sizes."""
from pathlib import Path
import argparse
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from start_menu import choose

args=argparse.ArgumentParser()
args.add_argument('--offline',action='store_true')
args.add_argument('--capture',action='store_true')
options=args.parse_args()
out=Path('out/qa')
out.mkdir(exist_ok=True,parents=True)
def serve(route):
    name=urlparse(route.request.url).path
    if options.offline:
        assert name=='/',name
        route.fulfill(path='out/Shamal-Dune-Bash.html',content_type='text/html')
    else:
        route.fulfill(path=Path('dist')/(name[1:] or 'index.html'))

test="""()=>{
 const menu=document.querySelector('.start-menu')
 const issues=[],scrolled=[]
 const mode=menu.dataset.step
 const click=selector=>menu.querySelector(selector).click()
 const check=label=>{
   menu.scrollTop=0
   if(menu.scrollWidth>innerWidth+1)issues.push([label,'page width',menu.scrollWidth])
   if(menu.scrollHeight>innerHeight+3)scrolled.push(label)
   for(const el of menu.querySelectorAll('button:enabled')){
     if(!el.clientWidth)continue
     const fail=(message)=>issues.push([label,el.className,el.innerText.slice(0,25),message])
     const r=el.getBoundingClientRect()
     if(r.bottom>innerHeight||r.top<0)el.scrollIntoView({block:'nearest',behavior:'instant'})
     const box=el.getBoundingClientRect()
     if(box.left<-.25||box.right>innerWidth+.25||box.top<-.5||box.bottom>innerHeight+.5)fail('outside')
     if(!el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)))fail('blocked')
     for(const text of el.querySelectorAll('strong,span:not(.mapselect-art,.mapselect-rating),b,small')){
       if(!text.offsetWidth)continue
       const range=document.createRange()
       range.selectNodeContents(text)
       const c=range.getBoundingClientRect()
       if(c.left<box.left-1||c.right>box.right+1||c.top<box.top-2||c.bottom>box.bottom+2)fail('clipped text')
     }
   }
   menu.scrollTop=0
 }
 if(mode!=='race')click('.race-link')
 check('races')
 const cards=[...menu.querySelectorAll('.race-choice')]
 if(cards.map(b=>b.dataset.race).join(',')!=='karak,roam,free,sport')issues.push('wrong modes')
 for(const b of cards){
   const id=b.dataset.race
   b.click()
   check('vehicles-'+id)
   click('.ride-choice[data-vehicle="pickup"]')
   check(id)
   if(!menu.querySelector('.sun-hours').offsetHeight)issues.push([id,'missing light'])
   if(id==='karak'){
      click('.dispatch-tabs button:last-child')
      check('classic')
      click('.dispatch-tabs button:first-child')
   }
   click('.race-link')
 }
 return {issues,scrolled}
}"""
mobile=[(320,568),(360,650),(393,852),(576,288),(844,373),(720,360),(476,639),(360,483),(320,496),(390,844),(430,932),(844,390),
        (568,320),(520,365),(720,342),(624,295),(386,780),(600,370),(640,320),(768,1024),(932,430),(412,695),(280,370)]
desktop=[(1440,900),(1366,768),(1280,720),(1024,768),(1920,1080)]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME'),headless=True,args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    problems=[]
    n=0
    for touch,sizes in [(True,mobile),(False,desktop)]:
        page=b.new_page(offline=True,is_mobile=touch,has_touch=touch,viewport=dict(width=476,height=639))
        page.set_default_timeout(140000)
        page.route('https://ride.local/**',serve)
        page.on('pageerror',lambda e:problems.append(str(e)[:200]))
        page.on('console',lambda e:problems.append(e.text[:200]) if e.type=='error' else None)
        page.goto('https://ride.local/',wait_until='domcontentloaded')
        for lang in ('en','ar'):
            if lang=='ar':
                page.evaluate("localStorage.setItem('shamal.options.language','ar')")
                page.reload(wait_until='domcontentloaded')
            page.locator('.race-choice').first.wait_for()
            assert page.evaluate('!window.Desert')
            choose(page,1)
            page.evaluate('document.fonts.ready')
            page.locator('.sun-hours [data-value=night]').click()
            assert page.evaluate("JSON.parse(localStorage.getItem('shamal.drive.time'))")=='night'
            page.locator('.sun-hours [data-value=day]').click()
            assert page.evaluate("JSON.parse(localStorage.getItem('shamal.drive.time'))")=='day'
            for w,h in sizes:
                page.set_viewport_size(dict(width=w,height=h))
                page.wait_for_timeout(45)
                result=page.evaluate(test)
                n+=10
                if result['issues']:
                    problems.append((w,h,lang,result['issues'][:4]))
                    print(problems[-1],flush=True)
                if options.capture and w in (390,844,1280):
                    page.screenshot(path=out/f'races-{w}-{lang}.jpg',quality=92)
            print(lang,touch,n,'layouts,',len(problems),'problems',flush=True)
        page.close()
    b.close()
    assert not problems,problems[:3]
