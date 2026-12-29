"""Shared result panel and card checks for the browser driving tests."""
def check_report(page,folder,tag,download=True):
    panel=page.locator('.finish .finish-body')
    assert panel.is_visible()
    def inspect():
        return panel.evaluate("""el=>{
          const bad=[]
          const box=el.getBoundingClientRect()
          if(box.left<-.5||box.right>innerWidth+.5||box.top<-.5||box.bottom>innerHeight+.5)bad.push('outside')
          if(el.scrollWidth>el.clientWidth+1)bad.push('horizontal overflow')
          const buttons=[...el.querySelectorAll('button')].filter(b=>b.offsetWidth>0)
          for (let i=0;i<buttons.length;i++){
            const a=buttons[i],r=a.getBoundingClientRect()
            if(a.scrollWidth>a.clientWidth+2||r.left<box.left-1||r.right>box.right+1)bad.push(a.textContent+' clipped')
            for(const b of buttons.slice(i+1)){
              const q=b.getBoundingClientRect()
              if(r.left<q.right-.75&&r.right>q.left+.75&&r.top<q.bottom-.75&&r.bottom>q.top+.75)
                bad.push(a.textContent+' overlaps '+b.textContent)
            }
          }
          if(!buttons.length)bad.push('no actions')
          return {bad,scroll:el.scrollHeight-el.clientHeight,active:document.activeElement.textContent.slice(0,18)}
        }""")
    info=inspect()
    print('Result check',tag,info,flush=True)
    assert not info['bad'],info
    # Rotate a completed run before interacting with it. A short phone
    # may scroll vertically but all actions must remain reachable.
    if tag in ('side','0'):
        before=page.viewport_size
        for w,h in [(280,370),(320,568),(360,640),(390,844),(430,930),
                    (480,320),(568,320),(600,370),(740,360),(844,390),(1280,720)]:
            page.set_viewport_size(dict(width=w,height=h))
            page.wait_for_timeout(135)
            report=inspect()
            clipped=panel.evaluate("""el=>{
              const bad=[]
              const targets=Array.from(el.querySelectorAll('.rally-lead>*,.sprint-time>*,.sprint-result>div, .series-strip>*,.sprint-medals>span'))
              for(const [i,a] of targets.entries()){
                if(!a.offsetWidth)continue
                const r=a.getBoundingClientRect()
                if(a.scrollWidth>a.clientWidth+2 && !a.matches('strong,b'))bad.push(['width',a.className,a.innerText])
                for(const b of targets.slice(i+1)){
                  if(!b.offsetWidth||a.contains(b)||b.contains(a))continue
                  const q=b.getBoundingClientRect()
                  if(Math.min(r.right,q.right)-Math.max(r.left,q.left)>1 && Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top)>1)
                    bad.push(['overlap',a.innerText,b.innerText])
                }
              }
              return bad
            }""")
            if w in (280,390,568,740) or report['bad'] or clipped:
                page.screenshot(path=folder/f'report-{w}.jpg',quality=92,animations='disabled')
            assert not report['bad'] and not clipped,(w,h,report,clipped)
            if report['scroll']:
                el=panel.locator('.finish-actions button').last
                el.scroll_into_view_if_needed()
                assert el.evaluate('el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+.5*r.width,r.y+.5*r.height))}')
                panel.evaluate('el=>el.scrollTop=0')
        page.set_viewport_size(before)
        page.wait_for_timeout(180)
        print('Checked 11 rotated results',flush=True)
    splits=panel.locator('.rally-toggle')
    if splits.count():
        splits.click()
        assert splits.get_attribute('aria-expanded')=='true'
        assert panel.locator('tr').count()>1
        assert not inspect()['bad']
        page.screenshot(path=folder/('splits-'+tag+'.jpg'),quality=90)
        splits.click()
        assert splits.get_attribute('aria-expanded')=='false'
    if download:
        from geometry_audit import snapshot
        snapshot(page,folder,tag)
        with page.expect_download(timeout=120000) as ev:
            panel.locator('.series-share').click()
        f=ev.value
        path=folder/f.suggested_filename
        f.save_as(path)
        assert path.read_bytes().startswith(b'\xff\xd8') and path.stat().st_size>15000
