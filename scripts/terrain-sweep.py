"""Read a frozen game build. Reproduce the fixed input schedule on all four open areas."""
import subprocess,sys,ast
from pathlib import Path

root=Path(sys.argv[1])
output=Path(sys.argv[2])
output.mkdir(parents=True,exist_ok=True)
for region in ['liwa','badayer','fossilrock','lahbab']:
    print(region,flush=True)
    log=output/(region+'.log')
    with log.open('w') as f:
        subprocess.run([sys.executable,'scripts/rally-study.py','--root',str(root),'--region',region,
                        '--mobile','--size','824x391','--dpr','2.5','--quality','auto','--gpu',
                        '--script','scripts/soil-study.js','--shots','hz24,hz30,hz60,hz90,hz120',
                        '--output',str(output/region)],stdout=f,stderr=subprocess.STDOUT,check=True)
    results=[ast.literal_eval(x.split(' ',1)[1]) for x in log.read_text().splitlines() if x.startswith('hz')]
    assert len(results)==5
    print('Tick counts',[r['steps'] for r in results],'landings',[r['landing'] for r in results],
          'peak depth',max(r['depth'] for r in results),flush=True)
    print('Finish speed range', min(r['finish'][2] for r in results), max(r['finish'][2] for r in results),flush=True)
