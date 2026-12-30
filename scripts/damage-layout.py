"""Exercise the compiled game's simultaneous damage and scoring styles."""
import argparse
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--webkit', action='store_true')
parser.add_argument('--css', default='dist/game.css')
args = parser.parse_args()
fixture = """<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/game.css">
<body class="dune-bash"><div id="ui"><div class="drive-overlay">
<div class="instruments">
  <div class="compass"></div>
  <div class="damage-hud">ICON<span class="tow-warning"></span><span>96%</span></div>
  <div class="hud"><div class="hud-speed"><b>114</b><small>KM/H</small></div></div>
</div><div class="manoeuvre" hidden></div>
<div class="line-hud" data-phase="live">
  <strong class="line-lead">1,250</strong><span class="line-label"></span>
  <span class="line-stat">65 m</span><b class="line-badge">×3</b><i class="line-clock"></i>
</div>
<div class="sprint-status challenge-status" dir="ltr" hidden>
  <strong class="sprint-index">3/6</strong><span class="challenge-time">1:23.40</span>
  <i class="hunt-needle">↑</i><b class="challenge-detail">624 m</b><div class="challenge-lower"></div>
</div></div></div>"""

fixture = fixture.replace('ICON', Path('src/damage-icon.js').read_text().split('`')[1])

def serve(route):
    name = urlparse(route.request.url).path.lstrip('/')
    if name == '':
        return route.fulfill(body=fixture, content_type='text/html')
    if name == 'game.css':
        return route.fulfill(path=args.css, content_type='text/css')
    if name.startswith('fonts/'):
        return route.fulfill(path=Path('dist') / name)
    route.abort()

check = """async () => {
  const $ = s=>document.querySelector(s)
  const damage=$('.damage-hud'), line=$('.line-hud'), hunt=$('.challenge-status')
  const results = []
  for (const ar of [false,true]) {
    document.documentElement.lang = ar ? 'ar' : 'en'
    $('.tow-warning').textContent=ar?'سحب عند ١٠٠٪':'Tow at 100%'
    $('.line-label').textContent=ar?'ميل جانبي':'Side slope'
    $('.challenge-lower').textContent=ar?'اتبع العلامة التالية':'Next flag'
    for (const panel of [line,hunt]) {
      document.body.className = panel===line ? 'dune-bash' : 'hunt-on'
      line.hidden=panel!==line
      hunt.hidden=panel!==hunt
      await document.fonts.ready
      const a=damage.getBoundingClientRect(), b=panel.getBoundingClientRect()
      results.push([document.documentElement.lang,panel.className,Math.max(b.top-a.bottom,a.top-b.bottom),
        $('.damage-icon').getBoundingClientRect().width>=20 && damage.scrollWidth<=damage.clientWidth+1 && [a,b].every(r=>r.width>0&&r.height>0&&r.left>=0&&r.top>=0&&r.bottom<=innerHeight&&r.right<=innerWidth)])
    }
  }
  return results
}"""
with sync_playwright() as pw:
    browser = (pw.webkit.launch(executable_path=pw.webkit.executable_path) if args.webkit else
               pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-dev-shm-usage']))
    issues = []
    total = 0
    for touch in [False, True]:
        page = browser.new_page(has_touch=touch, is_mobile=touch)
        page.route('**/*', serve)
        page.goto('https://layout.local/')
        assert page.evaluate('matchMedia("(any-pointer: coarse)").matches') == touch
        for w,h in [(320,568),(390,844),(568,320),(844,390),(1024,768),(1440,900)]:
            page.set_viewport_size(dict(width=w,height=h))
            for lang,mode,gap,visible in page.evaluate(check):
                total += 1
                if not visible or gap < 2:
                    issues.append((touch,w,h,lang,mode,gap,visible))
        page.close()
    browser.close()
    print(total, 'damage/score layouts,', len(issues), 'problems', issues[:4])
    assert not issues
