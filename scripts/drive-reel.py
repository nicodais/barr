"""Build a silent 24 fps H.264 drive reel from local game captures.
Run from the project root. Use --commands to print the four Chromium
captures needed to regenerate the footage with the installed renderer.
"""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

parser = argparse.ArgumentParser()
parser.add_argument('--commands',action='store_true')
parser.add_argument('--output',type=Path,default=Path('out/Shamal-0.22-Drive.mp4'))
opts=parser.parse_args()
out=Path('out')
sources=[
 ('movieRise22','grid-camera','--sprint --medals --sun dawn',[f'rise-{i:03}' for i in range(69)]),
 ('movieTurn22','ride-camera','',[f'{i:03}' for i in range(20,116)]),
 ('movieWheel22','film-study','',['start','279-switch',*[str(i) for i in range(282,489,3)],'279-return','279-switch2','end']),
 ('moonClear22','grid-camera','--sprint --medals --sun night',[f'night-{i:03}' for i in range(69)]),
]
if opts.commands:
    for name,script,flags,shots in sources:
        print(f'python3 scripts/rally-study.py --mobile --size 960x464 --capture --region liwa {flags} --script scripts/{script}.js --shots {",".join(shots)} --output out/{name}')
    raise SystemExit(0)

def take(index,first,last):
    name,_,_,shots=sources[index]
    keys=shots[shots.index(first):shots.index(last)+1]
    if not keys:raise ValueError('Empty camera take')
    paths=[out/name/(key+'.jpg') for key in keys]
    for path in paths:
        if not path.exists():raise FileNotFoundError(path)
    return paths

# Dawn start, a run across the ridge, the loaded wheel from a replay,
# gathering the slide and finally the field under stars.
files=(take(0,'rise-000','rise-068') + take(1,'027','065') +
       take(2,'306','438') + take(1,'089','115') +
       take(3,'night-000','night-068'))

with tempfile.TemporaryDirectory() as temp:
    for i,file in enumerate(files):
        (Path(temp)/f'{i:04}.jpg').symlink_to(file.resolve())
    dest=opts.output
    subprocess.run(['ffmpeg','-nostdin','-loglevel','error','-y','-framerate','24',
        '-i',temp+'/%04d.jpg','-an','-vf','scale=in_range=full:out_range=limited:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,setsar=1',
        '-c:v','libx264','-crf','15','-threads','2','-preset','medium','-pix_fmt','yuv420p',
        '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-g','24',
        '-metadata','title=Shamal 0.22 | Liwa','-movflags','+faststart',dest],check=True)
    report=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',dest]))
    assert len(report['streams'])==1
    stream=report['streams'][0]
    assert stream['codec_name']=='h264' and int(stream['nb_frames'])==len(files)
    assert (stream['width'],stream['height'])==(960,464)
    subprocess.run(['ffmpeg','-v','error','-xerror','-i',dest,'-f','null','-'],check=True)
    print(dest,len(files),'frames',stream['duration'],'seconds',dest.stat().st_size,'bytes')
