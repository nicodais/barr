"""Inspect actual event overlays and both touch schemes while driving.
Called by rally-study.py --mobile --layouts. Every test uses a live event."""
from pathlib import Path

sizes=[(280,370),(320,496),(360,640),(390,844),(412,695),(430,930),(476,639),
        (480,320),(568,320),(600,370),(667,375),(740,360),(844,390),(932,430),(1024,768)]
geometry="""()=>{
 const at='.touch-chip,.touch-action-hand,.menu-button,.touch-stick-zone,.drive-pad .pedal,.lap-hud button'
 const group='.mini-map,.hud,.lap-hud,.damage-hud,.compass,.manoeuvre,.firstrun,.line-hud,.sprint-status,.sprint-toast,.karak-hud,.karak-hud .k-rush,.karak-hud .k-ready'
 const visible=n=>n.offsetWidth>0&&getComputedStyle(n).visibility!=='hidden'&&n.getBoundingClientRect().width>.1
 const caption=n=>n.className.slice(0,55)
 const targets=[...document.querySelectorAll(at+','+group)].filter(visible)
 const errors=[]
 for(const [i,a] of targets.entries()){
   const r=a.getBoundingClientRect()
   if(r.left<-.6||r.top<-.6||r.right>innerWidth+.6||r.bottom>innerHeight+.6||
      // Karak has two deliberately wider absolute children. Check their
      // screen bounds and content individually, separate from the timer.
      (!a.matches('.compass,.touch-stick-zone,.hud,.lap-hud,.karak-hud')&&a.scrollWidth>a.clientWidth+2))
       errors.push(['bounds',caption(a),...[r.left,r.top,r.width,r.height,a.scrollWidth].map(Math.round)])
   if(a.matches(at)){
     const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
     if(r.width<39||r.height<39||!a.contains(hit))errors.push(['hit',caption(a),Math.round(r.width),Math.round(r.height),hit?.className])
   }
   for(const b of targets.slice(i+1)){
     if(a.contains(b)||b.contains(a))continue
     const q=b.getBoundingClientRect()
     const dx=Math.min(r.right,q.right)-Math.max(r.left,q.left),dy=Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top)
     if(dx>1&&dy>1)errors.push(['overlap',caption(a),caption(b),Math.round(dx),Math.round(dy)])
   }
 }
 const compass=game.compass
 if (compass && visible(compass.element)) {
   const bounds=n=>n.getBoundingClientRect()
   const track=bounds(compass.element.querySelector('.compass-window'))
   const count=bounds(compass.countEl)
   if(track.right>count.left || compass.countEl.scrollWidth>count.width+1 || !compass.countEl.textContent)
     errors.push(['compass counter',track.right,count.left,compass.countEl.textContent])
   for(const heading of [-1.57,0,1.57]) {
     compass.update(0,heading,11,11)
     const marker=bounds(compass.marker)
     if(marker.right>track.right+.5||marker.left<track.left-.5)
       errors.push(['compass edge',heading,marker.x,track.left,track.right])
   }
 }
 return [errors,targets.map(caption)]
}"""
def check_layouts(page,folder,log):
    results=[]
    ev=page.evaluate
    for phase in ('ready','running'):
        if phase=='running':
            ev('drive(65,1,.04)')
        for scheme in ['buttons','joystick']:
            ev("""s=>{
              const g=game
              g.menu.toggle()
              drive(1)
              const b=g.menu.element.querySelector('[data-layout="'+s+'"]')
              if(!b||!b.offsetWidth)throw Error('No setting '+s)
              b.click()
              g.menu.toggle()
              drive(3)
              if(g.paused)throw Error('Cannot resume')
            }""",scheme)
            page.wait_for_timeout(220)
            for w,h in sizes:
                page.set_viewport_size({'width':w,'height':h})
                page.wait_for_timeout(110)
                ev('drive(1)')
                errors,targets=ev(geometry)
                if not any(('pedal-' if scheme=='buttons' else 'touch-stick-zone') in n for n in targets):
                    errors.append(['scheme missing',scheme,targets])
                if errors:
                    results.append((phase,scheme,w,h,errors))
                if (w in [390,568] and phase=='ready') or (errors and len(results)<5):
                    page.screenshot(path=folder/f'{phase}-{scheme}-{w}.jpg',quality=90,animations='disabled')
            log('Checked',phase,scheme,len(sizes),len(results),'problems')
            if results:log('Last problem',results[-1])
    (folder/'geometry.txt').write_text('\n'.join(str(r) for r in results))
    assert not results,results[:2]
