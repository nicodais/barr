"""Controlled restarts of a single live rally-study.py page, never a timing benchmark."""
import json
from pathlib import Path
from browser_memory import processes

def check_restarts(page, log, cfg, out):
    regions = ['fossilrock', 'lahbab', 'liwa', 'badayer']
    first = regions.index(cfg.region)
    cdp = None if cfg.webkit else page.context.new_cdp_session(page)
    visits = []
    reloads = []
    page.on('framenavigated', lambda f: reloads.append(f.url) if f == page.main_frame else None)
    page.evaluate(Path(__file__).with_name('restart-drive.js').read_text())
    for i in range(cfg.restarts + 1):
        region = regions[(first + i) % len(regions)]
        departed = page.evaluate('region=>restartArea(region)', region if i else None)
        for pedal in ('left', 'brake'):
            page.locator('.drive-pad .pedal-' + pedal).tap(timeout=6000)
        b = page.locator('.drive-pad .pedal-go').bounding_box()
        page.mouse.move(b['x'] + b['width']/2, b['y'] + b['height']/2)
        page.mouse.down()
        page.evaluate('restartPedal(true)')
        page.mouse.up()
        page.evaluate('restartPedal(false)')
        page.wait_for_timeout(120)
        sample = dict(departed=departed)
        if cdp:
            cdp.send('HeapProfiler.collectGarbage')
            sample['heap'] = cdp.send('Runtime.getHeapUsage')
            sample['dom'] = cdp.send('Memory.getDOMCounters')
        sample.update(page.evaluate('restartSnapshot()'))
        sample['processes'] = processes()
        visits.append(sample)
        (out/'cycles.json').write_text(json.dumps(visits, indent=2))
        log(i, region, sample['memory'], sample['gl'], sample.get('heap',{}).get('usedSize'), departed)
        assert sample['region'] == region and not reloads, (sample['region'], region, reloads)
        # Frozen references predate the corrected cleanup. Still record every
        # transition there so the loss can be measured on the identical route.
        if departed and (cfg.root == 'dist' or cfg.offline):
            assert departed['released'] == departed['count'] and not departed['duplicates'], departed
        assert sample['listeners'] == visits[0]['listeners'], (sample['listeners'], visits[0]['listeners'])
