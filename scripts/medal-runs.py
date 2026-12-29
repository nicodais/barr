"""Re-drive all twelve medal lines in an offline local build.

By default compare the packed output against the shipped lines. --update
replaces those four files after every entry has completed all ten gates.
Run from the renderer root after npm run build, with CHROME set.
"""
from pathlib import Path
import argparse
import subprocess
import sys
import tempfile

NAMES = [
    "liwa_0_8.8_59_76_1.41_0.87",
    "liwa_1_-4.9_77_100_1.39",
    "liwa_2_4.4_93_127_1.58",
    "fossilrock_0_8.8_59_76_1.41_0.87",
    "fossilrock_1_-4.9_77_100_1.39",
    "fossilrock_2_4.4_93_127_1.58",
    "lahbab_0_8.8_59_76_1.41_0.87",
    "lahbab_1_-4.9_77_100_1.39",
    "lahbab_2_4.4_93_127_1.58",
    "badayer_0_8.8_53_70_1.4_0.84_0.72_-25_1.66",
    "badayer_1_-4.9_78_96_1.4_1_0.64_-21_1.95",
    "badayer_2_4.4_93_127_1.58_1_1_-14_1.92",
]
parser=argparse.ArgumentParser()
parser.add_argument('--update',action='store_true')
options=parser.parse_args()
with tempfile.TemporaryDirectory() as out:
    subprocess.run([sys.executable,'scripts/rally-study.py','--mobile','--region','liwa',
        '--sprint','--size','590x316','--script','scripts/race-line.js',
        '--shots',','.join(NAMES),'--output',out],check=True)
    paths=[Path(out)/(key+'.json') for key in NAMES]
    missing=[p.name for p in paths if not p.is_file()]
    if missing:
        raise RuntimeError('No clean finish for '+', '.join(missing))
    subprocess.run(['node','scripts/pack-race.mjs',*([] if options.update else ['--check']),*paths],check=True)
