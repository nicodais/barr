"""Check event selection on the web build and embedded HTML, including touch."""
from pathlib import Path
import argparse
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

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

test="""mode=>{
 const card=document.querySelector('.showcase')
 card.querySelectorAll('.drive-modes button')[mode].click()
 const issues=[]
 for(const el of card.querySelectorAll('button:not([hidden]),.mapselect-name')){
   const r=el.getBoundingClientRect()
   if(!r.width)continue
   if(r.left<-.25||r.right>innerWidth+.25||r.top<-.25||r.bottom>innerHeight+.25)
     issues.push(['bounds',el.className,el.innerText.slice(0,28),Math.round(r.bottom)])
   else if(el.tagName==='BUTTON'&&!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
     issues.push(['blocked',el.className,el.innerText.slice(0,28)])
 }
 for (const el of card.querySelectorAll('.mapselect-card .mapselect-name')){
   if(!el.offsetWidth)continue
   const range=document.createRange()
   range.selectNodeContents(el)
   const content=range.getBoundingClientRect(),box=el.closest('button').getBoundingClientRect()
   if(content.left<box.left+1||content.right>box.right-1||content.top<box.top||content.bottom>box.bottom)
       issues.push(['map',el.innerText,...[content.left-box.left,box.right-content.right,box.bottom-content.bottom].map(Math.round)])
 }
 if (mode===1) for (const el of card.querySelectorAll('.mapselect-bottom button:not([hidden])')){
   if(!el.offsetWidth)continue
   const range=document.createRange()
   range.selectNodeContents(el)
   const content=range.getBoundingClientRect(),box=el.getBoundingClientRect()
   if(content.width>box.width-7||content.left<box.left+2||content.right>box.right-2) {
      issues.push(['label',el.innerText,Math.round(content.width),box.width])
   }
 }
 if(mode!==0){
    const section=card.querySelector('.sun-hours')
    const row=Array.from(section.querySelectorAll('button'))
    if(row.length!==5)issues.push('lights')
    for(const button of row){
       const bounds=button.getBoundingClientRect()
       const r=document.createRange()
       r.selectNodeContents(button)
       const ink=r.getBoundingClientRect()
       if(ink.left<bounds.left+.5||ink.right>bounds.right-.5||ink.height>bounds.height)
          issues.push(['time',button.innerText,Math.round(ink.width),Math.round(bounds.width)])
       if(Math.abs(bounds.top-row[0].getBoundingClientRect().top)>1)issues.push('wrap')
    }
 }
 if(!!card.querySelector('.sun-hours').offsetWidth===(mode===0))issues.push('hours')
 return issues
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
            page.wait_for_selector('.showcase .drive-modes')
            page.evaluate('document.fonts.ready')
            page.wait_for_timeout(750)
            assert page.evaluate("""async()=>{const el=document.querySelector('.showcase')
                const url=getComputedStyle(el,'::before').backgroundImage
                const img=new Image();img.src=url.slice(5,-2);await img.decode();return img.naturalWidth>1000}""")
            for w,h in sizes:
                page.set_viewport_size(dict(width=w,height=h))
                page.wait_for_timeout(32)
                for mode in (0,1,2,3,4):
                    errors=page.evaluate(test,mode)
                    n+=1
                    if errors:
                        problems.append((w,h,lang,mode,errors[:3]))
                        print(problems[-1],flush=True)
                    if options.capture and (w,h,mode) in ((720,342,4),(720,342,1),(568,320,1),(386,780,1),(280,370,1),(280,370,0),(280,370,2),(280,370,4),(360,483,0),(476,639,1),(1366,768,0),(568,320,2),(844,390,3)):
                        page.wait_for_timeout(225)
                        page.screenshot(path=out/f'events-{lang}-{w}-{mode}.jpg',quality=93)
            page.locator('.drive-modes button').nth(1).click()
            page.locator('.sun-hours [data-value=night]').click()
            assert page.locator('.sun-hours [aria-pressed=true]').get_attribute('data-value')=='night'
            assert page.evaluate("JSON.parse(localStorage.getItem('shamal.drive.time'))")=='night'
            if options.capture:
                for x,y in ([(320,568),(393,852),(720,360),(844,373)] if touch else [(1366,768)]):
                    page.set_viewport_size(dict(width=x,height=y))
                    page.wait_for_timeout(680)
                    page.screenshot(path=out/f'night-{lang}-{x}.jpg',quality=93)
            page.locator('.sun-hours button').nth(1).click()
            assert page.evaluate("JSON.parse(localStorage.getItem('shamal.drive.time'))")== 'day'
            print(lang,touch,n,'layouts,',len(problems),'problems',flush=True)
        page.close()
    b.close()
    for problem in problems: print(problem)
    assert not problems
