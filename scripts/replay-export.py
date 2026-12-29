"""Offline browser checks for the optional replay photo & video encoder.
Use a small moving stripe to verify decoded colours and cancellation."""
from pathlib import Path
import os, re
from playwright.sync_api import sync_playwright

source='\n'.join(Path(f'src/{name}.js').read_text() for name in ('frame-copy','karak-glass','sprint','replay-capture'))
source=re.sub(r'^import .+','',source,flags=re.M)
source=source.replace('export ','')
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--disable-dev-shm-usage'])
    page=b.new_page(offline=True)
    page.add_script_tag(content=source)
    result=page.evaluate("""async ()=>{
      const canvas=document.createElement('canvas')
      canvas.width=460;canvas.height=260
      const c=canvas.getContext('2d')
      const data={telemetry:{speedKph:107}}
      const paint=i=>{
        c.fillStyle='#cc6434';c.fillRect(0,0,460,260)
        c.fillStyle='#4088a3';c.fillRect(0,0,460,100)
        c.fillStyle='white';c.fillRect(30+5*i,65,41,51)
      }
      const verify=source=>{
        c.drawImage(source,0,0)
        const [r,g,b]=c.getImageData(411,28,1,1).data
        if(b<110||r>96||g<71)throw Error('Bad image colour '+[r,g,b])
      }
      paint(0)
      const image=await snapshot(canvas,data,'Liwa',1208)
      verify(await createImageBitmap(image))
      const type=recorderType()
      if(!type)throw Error('No recorder support')
      let released=false,failed=false
      const cancel=captureMovie(canvas,type,()=>released=true,()=>failed=true)
      cancel.push(data,'Liwa',1208)
      cancel.stop(true)
      const sleep=ms=>new Promise(r=>setTimeout(r,ms))
      const recording=await Promise.race([
       new Promise(async(resolve,reject)=>{
         const enc=captureMovie(canvas,type,resolve,()=>reject(Error('Encode failed')))
         if(!enc)return
         for(let i=0;i<27;i++){
           paint(i);enc.push(data,'Liwa',1208)
           await sleep(49)
         }
         enc.stop()
       }),
       sleep(10000).then(()=>{throw Error('Recording timed out')})
      ])
      const v=document.createElement('video')
      v.src=URL.createObjectURL(recording)
      v.muted=true
      await v.play()
      await sleep(390)
      verify(v)
      if(v.currentTime<.05||released||failed)throw Error('Playback or cancellation failed')
      const stats=[image.type,image.size,recording.type,recording.size,v.videoWidth,v.currentTime]
      v.pause(); URL.revokeObjectURL(v.src)
      return stats
    }""")
    print('Replays, decoded frame, cancellation',result,flush=True)
    b.close()
