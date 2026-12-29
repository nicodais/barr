"""Create the phone ZIP and update the browser's verified offline download."""
from pathlib import Path
import hashlib, json, zipfile, zlib
dest=Path('dist')
manifest=json.loads((dest/'bundle.json').read_bytes())
filename=manifest['offlineName']
html=(Path('out')/filename).read_bytes()
archive=dest/'Shamal-0.36-Offline.zip'
with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=7) as target:
    target.writestr(filename,html)
with zipfile.ZipFile(archive) as target:
    info=target.getinfo(filename)
    assert target.testzip() is None and target.read(filename)==html
    assert not info.extra and info.compress_type==zipfile.ZIP_DEFLATED
    start=info.header_offset+30+len(filename.encode())
    end=start+info.compress_size
raw=archive.read_bytes()
assert hashlib.sha256(zlib.decompress(raw[start:end],-15)).hexdigest()==manifest['hash']
page=Path('src/download.html').read_text()
script=Path('src/download.js').read_text()
script=script.replace('ZIP_START',str(start)).replace('ZIP_END',str(end))
page=page.replace('/* DOWNLOAD LOGIC */',script)
for token,value in dict(VERSION=archive.name.split('-')[1],ARCHIVE=archive.name,GAME=filename,
        BYTES=len(raw),SMALL=f'{len(raw)/1e6:.1f}',FULL=f'{len(html)/1e6:.1f}',
        HASH=manifest['hash']).items():
    marker='@@'+token+'@@'
    assert marker in page
    page=page.replace(marker,str(value))
assert '@@' not in page
(dest/'download.html').write_text(page)
print(archive,len(raw),'verified')
