"""Cross-compile the offline game for 64-bit Windows with the Go toolchain."""
from pathlib import Path
import os, shutil, subprocess as sp, zipfile, json, hashlib
root=Path(__file__).resolve().parent
os.chdir(root)
exe=root.parent/'out/Shamal.exe'
html=root.parent/'out/Shamal-Dune-Bash.html'
manifest=root.parent/'dist/bundle.json'
if manifest.exists():assert hashlib.sha256(html.read_bytes()).hexdigest()==json.loads(manifest.read_bytes())['hash']
assert not Path('game.html').exists()
shutil.copyfile(html,'game.html')
try:
    sp.run(['go','build','-buildvcs=false','-trimpath','-ldflags=-s -w -H=windowsgui','-o',str(exe),'.'],check=True,env=dict(os.environ,GOOS='windows',GOARCH='amd64',CGO_ENABLED='0'))
finally:Path('game.html').unlink()
cache=Path(sp.check_output(['go','env','GOMODCACHE'],text=True).strip())
dirs={}
for line in Path('go.mod').read_text().splitlines():
    parts=line.split()
    if len(parts)>1 and parts[1].startswith('v'):
        dirs[parts[0]]=cache/(parts[0]+'@'+parts[1])
out=Path('../../Shamal-0.34-Windows.zip')
webview=Path(dirs['github.com/jchv/go-webview2'])
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    z.write(exe,exe.name)
    z.write('README.md','Read me.txt')
    z.write(webview/'LICENSE','Notices/Webview2.txt')
    z.write(webview/'webviewloader/sdk/LICENSE.txt','Notices/Webview2Loader.txt')
    z.write(Path(dirs['github.com/jchv/go-winloader'])/'LICENSE.md','Notices/Winloader.txt')
    z.write(Path(dirs['golang.org/x/sys'])/'LICENSE','Notices/Sys.txt')
    z.write(Path(sp.check_output(['go','env','GOROOT'],text=True).strip())/'LICENSE','Notices/Go.txt')
    z.write('../THREE-LICENSE.txt','Notices/Three.txt')
    z.write('../assets/field/audio-credits.md','Notices/Vehicle-Audio.txt')
    for d in ('assets','base'):
        for f in Path('../'+d).rglob('CREDITS*'):z.write(f,'Notices/'+str(f.relative_to('..')))
with zipfile.ZipFile(out) as z:assert z.testzip() is None and z.read(exe.name)[:2]==b'MZ'
print(out,out.stat().st_size,hashlib.sha256(out.read_bytes()).hexdigest())
