"""Measure track storage alone or with a sloping sand replay in Playwright.
Use --compare with a prior copy of stream.js. Run separately from gameplay
and shader compilation. Both versions use the same current transport model."""
import argparse
import os
from pathlib import Path
from statistics import median

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--compare', type=Path, help='Path to an earlier src/stream.js')
parser.add_argument('--webkit', action='store_true', help='WebKit timings only')
parser.add_argument('--settling', action='store_true',
                    help='Include four wheels, sand transfer and texture writes for 600 frames')
args = parser.parse_args()
sources = [Path('src/stream.js')]
if args.compare:
    sources.insert(0, args.compare)


def serve(route):
    files = {f'https://ride.local/{i}.js': source for i, source in enumerate(sources)}
    if args.settling:
        for module in ['scripts/settling-path.mjs', 'src/transport.js', 'src/slump.js']:
            files['https://ride.local/' + module] = Path(module)
    if route.request.url == 'https://ride.local/':
        route.fulfill(body='<!doctype html><title>Track index</title>',
                      content_type='text/html')
    elif route.request.url in files:
        route.fulfill(path=files[route.request.url], content_type='text/javascript')
    else:
        route.abort()


# 24,000 cells at the production limit. Some receive a second axle while
# filling the trail. Read each one ten times including neighbouring ground,
# then drive over the whole trail three times without adding new cells.
exercise_index = """([index,shift]) => {
  const cells = new indices[index].Tracks()
  const count = 24000, keys = new Float64Array(count)
  for (let p = 0; p < count; p++) {
    const i = (p % 12) + Math.floor(p / 31) - 320 + shift
    const j = Math.floor(p / 12) - 1000 - shift
    keys[p] = (i + 32768) * 65536 + j + 32768
  }
  let hits = 0
  const start = performance.now()
  for (let p = 0; p < count; p++) {
    const key = keys[p]
    const m = cells.take()
    m.depth = (p % 19) * .003 - .041
    m.time = p * .04
    m.packed = p * .00001
    m.dx = p * .000003
    m.dz = 1 - m.dx
    cells.set(key, m)
    if (p % 2 && p >= 12) {
      const k = keys[p - 12]
      const r = cells.get(k)
      r.depth -= .004
      r.time = m.time
      cells.set(k, r)
    }
  }
  const built = performance.now()
  for (let j = 0; j < 10; j++) {
    for (let p = 0; p < count; p++) {
      const c = cells.get(keys[p] + (j % 3 === 0 ? 65536 : 0))
      if (c) hits += c.depth
    }
  }
  const read = performance.now()
  for (let j = 0; j < 3; j++) {
    for (let p = count - 1; p >= 0; p--) {
      const key = keys[p], m = cells.get(key)
      m.time += .1
      m.depth -= .005
      cells.set(key, m)
    }
  }
  const end = performance.now()
  if (cells.size !== count) throw Error('Missing tyre cells')
  window.field = cells
  return [built - start, read - built, end - read, end - start,
          hits, cells.size, cells.bins.size]
}"""

# Follow the same path as settling-lab.mjs --slope. Time the simulation
# without hashing in the hot loop. Check final pixels and cells afterwards.
exercise_sand = """([index]) => {
  const run = wheelPath(indices[index], bedPhysics, true)
  const start = performance.now()
  const { bed, writes, settled, uploaded } = run(600)
  const total = performance.now() - start
  let pixels = 0, depths = 0
  for (const value of bed.pixels) pixels = Math.imul(pixels, 31) + value | 0
  for (const cell of bed.marks.values()) depths += cell.depth
  return [settled, uploaded, total, writes, bed.marks.size, pixels, depths]
}"""

with sync_playwright() as p:
    if args.webkit:
        browser = p.webkit.launch(executable_path=p.webkit.executable_path)
    else:
        browser = p.chromium.launch(executable_path=os.getenv('CHROME'),
                                    args=['--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 390, 'height': 844},
                            has_touch=True, is_mobile=True)
    page.route('**/*', serve)
    page.goto('https://ride.local/')
    page.evaluate("""async paths => {
        window.indices = await Promise.all(paths.map(path => import(path)))
    }""", [f'/{i}.js' for i in range(len(sources))])
    if args.settling:
        page.evaluate("""async () => {
            window.wheelPath = (await import('/scripts/settling-path.mjs')).wheelPath
            window.bedPhysics = (await import('/src/transport.js')).bedPhysics
        }""")
    exercise = exercise_sand if args.settling else exercise_index
    timings = 3 if args.settling else 4
    cdp = None if args.webkit or args.settling else page.context.new_cdp_session(page)

    def retained():
        cdp.send('HeapProfiler.collectGarbage')
        data = cdp.send('Runtime.getHeapUsage')
        return (data['usedSize'] + data['backingStorageSize']) / 1048576

    result = [[] for source in sources]
    order = list(range(len(sources)))
    for k in range(13):
        checks = []
        for n in (order if k % 2 else reversed(order)):
            page.evaluate('window.field = null')
            if cdp:
                before = retained()
            row = page.evaluate(exercise, [n, 230 * ((k % 5) - 2)])
            checks.append(row[timings:])
            sample = row[:timings]
            if cdp:
                sample.append(retained() - before)
            if k >= 3:
                result[n].append(sample)
        assert all(a == checks[0] for a in checks), checks

    print('Median over ten runs after three warmups')
    if args.settling:
        print('Settle, update pixels, total including wheel stamps (ms)')
    else:
        print('Fill, read, restamp, total (ms)' + (', retained (MiB)' if cdp else ''))
    for source, samples in zip(sources, result):
        print(source, [round(median(column), 3) for column in zip(*samples)])
    browser.close()
