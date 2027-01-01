"""Trace a cold game start, including shader compilation and the opening drive.
Use local assets with a real renderer. Software frame times are not phone FPS.
"""
import argparse, base64, json, os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--root', default='dist')
parser.add_argument('--output', default='out/startup/study')
parser.add_argument('--race', default='sport')
parser.add_argument('--gpu', action='store_true')
parser.add_argument('--webkit', action='store_true')
parser.add_argument('--frames', type=int, default=34)
parser.add_argument('--dwell', type=int, default=1300)
parser.add_argument('--fixed-hz', type=int, choices=[12,30], help='Keep real RAF delivery but feed a deterministic interval to the simulation')
parser.add_argument('--buffer', type=int, default=384)
parser.add_argument('--max-new', type=int, help='Limit new programs after the opening frame')
parser.add_argument('--materials', action='store_true', help='Identify meshes that trigger new WebGL programs or WebGPU pipelines')
parser.add_argument('--profile', action='store_true', help='Trace per-frame submission costs and uploads without forcing GPU synchronisation')
parser.add_argument('--warm', action='store_true', help='Measure a second navigation after a complete drive in the same browser process')
parser.add_argument('--region', choices=['liwa','badayer','lahbab','fossilrock'])
parser.add_argument('--hold-css',action='store_true',help='Withhold the full stylesheet through race selection')
parser.add_argument('--raw',action='store_true',help='Exercise browsers without gzip stream support')
args = parser.parse_args()
out = Path(args.output)
out.mkdir(exist_ok=True,parents=True)
errors = []
files = []
held = []
def serve(route):
    u=urlparse(route.request.url)
    if u.hostname!='launch.local':return route.abort()
    f=Path(args.root)/(u.path[1:] or 'index.html')
    files.append([u.path,f.stat().st_size])
    if args.hold_css and u.path=='/game.css':
        held.append((route,f))
        return
    route.fulfill(path=f)

def fault(e):
    errors.append(str(e)[:350])
    print('ERROR',errors[-1],flush=True)

with sync_playwright() as pw:
    flags=['--enable-unsafe-swiftshader','--disable-dev-shm-usage']
    if args.gpu:
        flags+=['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-angle=swiftshader','--use-vulkan=swiftshader','--disable-vulkan-surface']
    b=pw.webkit.launch(executable_path=pw.webkit.executable_path) if args.webkit else pw.chromium.launch(executable_path=os.getenv('CHROME'),args=flags)
    p=b.new_page(viewport={'width':800,'height':392},device_scale_factor=1.5,has_touch=True,is_mobile=True)
    p.set_default_timeout(240000)
    p.on('pageerror',fault)
    p.on('console',lambda msg: fault(msg.text) if msg.type=='error' else None)
    p.route('**/*',serve)
    if args.profile:p.add_init_script(path=Path(__file__).with_name('launch-profile.js'))
    if args.raw:p.add_init_script("window.DecompressionStream=undefined")
    p.add_init_script("""(()=>{
        Object.defineProperties(navigator,{hardwareConcurrency:{value:8},deviceMemory:{value:8}})
        localStorage.setItem('dune.settings.v3',JSON.stringify({quality:'auto',muted:true,dayCycle:false}))
        let programs=0
        const groups=[]
        const gl=WebGL2RenderingContext.prototype, create=gl.createProgram
        gl.createProgram=function(...a){
          programs++
          if(window.currentDraw)groups.push(window.currentDraw)
          return create.apply(this,a)
        }
        if(window.GPUDevice){
          for(const key of ['createRenderPipeline','createRenderPipelineAsync']){
            const original=GPUDevice.prototype[key]
            GPUDevice.prototype[key]=function(...a){
              programs++
              groups.push(window.currentDraw ? [a[0].label,...window.currentDraw] : a[0].label)
              return original.apply(this,a)
            }
          }
        }
        window.rows=[]
        window.mark=(phase,extra={})=>rows.push({phase,ms:Math.round(performance.now()),programs,pipelines:groups.splice(0),...extra})
        addEventListener('click',e=>{const b=e.target.closest('button');if(b)mark(b.classList[0])},true)
    })()""")
    def launch():
        p.goto('https://launch.local/'+('' if args.gpu else '?graphics=compat'),wait_until='domcontentloaded')
        p.locator('.race-choice[data-race="'+args.race+'"]').tap()
        assert not p.evaluate('!!window.Desert')
        if args.hold_css:
            assert held and p.locator('#entry-css').count()
            assert p.locator('.ride-choice').first.is_visible()
            for route,f in held:route.fulfill(path=f)
            held.clear()
            p.locator('#entry-css').wait_for(state='detached')
        assert not any(path.startswith(('/launch/','/sand/','/models/','/game.js')) for path,_ in files)
        p.locator('.ride-choice[data-vehicle="wagon"]').tap()
        p.locator('.start-drive').wait_for()
        if args.region:p.locator(f'.mapselect-card[data-value="{args.region}"]').first.tap()
        p.evaluate("""({frames,cap,materials,hz})=>{
      mark('setup')
      const d=Desert
      const close=ShamalStart.close
      ShamalStart.close=function(){mark('close');return close.apply(this,arguments)}
      for(const key of ['prepare','attach']){
        const fn=d[key]
        d[key]=async function(g,...rest){
          mark(key)
          if(key==='attach'){
            window.game=g
            const r=g.rig.renderer,set=r.setDrawingBufferSize.bind(r)
            if(cap){
              r.setDrawingBufferSize=(w,h,q)=>set(w,h,Math.min(q,cap/Math.max(w,h)))
              g.onResize()
              // A resize at unchanged dimensions may be a no-op.
              set(innerWidth,innerHeight,Math.min(r.getPixelRatio(),cap/Math.max(innerWidth,innerHeight)))
            }
            if(materials && r.isWebGPURenderer){
              const create=r.backend.createRenderPipeline
              r.backend.createRenderPipeline=function({object,material}){
                const path=[]
                for(let o=object;o&&o!==g.rig.scene;o=o.parent){
                  const keys=Object.keys(g).filter(k=>g[k]===o)
                  path.push([o.name||o.type,keys,Object.keys(o.userData)])
                }
                window.currentDraw=[path,object.geometry?.attributes?.position?.count,Object.keys(material.userData)]
                try{return create.apply(this,arguments)}
                finally{window.currentDraw=null}
              }
            }
            if(materials && r.isWebGLRenderer){
              const draw=r.renderBufferDirect
              r.renderBufferDirect=function(camera,scene,geo,mat,obj){
                window.currentDraw=[obj.parent?.name,obj.name,mat.type,mat.userData.fieldSurface]
                try{return draw.apply(this,arguments)}
                finally{window.currentDraw=null}
              }
            }
          }
          const value=await fn.call(this,g,...rest)
          mark(key+'-done')
          if(key==='attach'){
            const profile=window.launchProfile?.(g,d)
            const start=g.start
            g.start=function(){
              mark('start',{region:g.settings.region,profile:profile?.end()})
              const raf=g.frame
              let n=0
              const input=g.input.update.bind(g.input)
              g.input.update=dt=>{input(dt);g.input.vehicle={...g.input.vehicle,throttle:1,steer:n>14?-.55:0}}
              g.frame=t=>{
                if(!g.running)return
                const now=performance.now()
                profile?.begin(now)
                raf(hz ? g.lastTime+1000/hz+.0001 : t)
                mark('drive',{work:+(performance.now()-now).toFixed(1),pending:g.terrain.pending.length,level:d.timing.level,kmh:Math.round(g.vehicle.telemetry.speedKph),profile:profile?.end()})
                if(++n===frames){
                  g.running=false
                  window.capture=g.rig.renderer.domElement.toDataURL('image/jpeg',.96)
                  window.done=true
                }
              }
              return start.call(this)
            }
          }
          return value
        }
      }
      const draw=d.draw
      d.draw=function(...a){
        const now=performance.now(),v=draw.apply(this,a)
        mark('render',{work:+(performance.now()-now).toFixed(1),calls:game.rig.renderer.info.render.drawCalls})
        return v
      }
        }""",dict(frames=args.frames,cap=args.buffer,materials=args.materials,hz=args.fixed_hz))
        p.wait_for_timeout(args.dwell)
        p.locator('.start-drive').tap()
        p.wait_for_function('window.done',polling=400)
    if args.warm:
        launch()
        files.clear()
    launch()
    info=p.evaluate("""()=>({rows,api:document.documentElement.dataset.graphics,resources:performance.getEntriesByType('resource').map(r=>[r.name.split('/').pop(),Math.round(r.startTime),Math.round(r.responseEnd)]),tier:game.tier})""")
    info['warm']=args.warm
    info['fixed_hz']=args.fixed_hz
    info['files']=files
    (out/'trace.json').write_text(json.dumps(info,indent=2))
    print(info['api'],info['tier'],len(files),'requests',sum(n for _,n in files),'bytes')
    for row in info['rows']:
        if row['phase']!='render': print({k:v for k,v in row.items() if k!='pipelines'})
    # A paused WebGPU swap chain may clear before page.screenshot. Capture
    # the real last driving frame synchronously for the visual check.
    capture=p.evaluate('window.capture')
    (out/'driving.jpg').write_bytes(base64.b64decode(capture.split(',')[1]))
    assert (out/'driving.jpg').stat().st_size>4500
    assert info['api']==('webgpu' if args.gpu else 'webgl') and not errors,errors
    if args.region:assert next(row['region'] for row in info['rows'] if row['phase']=='start')==args.region
    start=next(row['programs'] for row in info['rows'] if row['phase']=='start')
    new=info['rows'][-1]['programs']-start
    print(f'{start} programs at start, {new} new in {args.frames} frames')
    if args.max_new is not None:assert new<=args.max_new,(new,args.max_new)
    if args.raw:assert not any(f.endswith('.bin') and f.startswith('/launch/') for f,_ in files)
    b.close()
