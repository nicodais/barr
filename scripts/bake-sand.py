"""Bake two material textures from the original scans. Requires numpy, Pillow
and the Basis Universal CLI (basisu npm package 1.16.3, encoder 1.15).
Re-run only when the source scans or the material packing change.
"""

import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image


def scan(name, layer):
    with Image.open(Path('base/textures') / f'{name}-{layer}.jpg') as image:
        return np.array(image.convert('RGB'))


def bake(name, pixels, flags):
    # Compressed WebGL and WebGPU textures cannot flip on upload.
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / f'{name}.png'
        Image.fromarray(pixels[::-1]).save(src)
        subprocess.run(
            [
                os.environ.get('BASISU', 'basisu'),
                '-ktx2', '-uastc', '-uastc_level', '2',
                '-mipmap', '-mip_filter', 'kaiser', '-no_multithreading',
                '-file', str(src), '-output_file', f'assets/sand/{name}.ktx2',
                *flags,
            ],
            check=True,
        )


def linear(p):
    v = p.astype(np.float32) / 255
    return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)


if __name__ == '__main__':
    Path('assets/sand').mkdir(exist_ok=True)
    bed = scan('aerial_beach_01', 'color')
    rough = scan('aerial_beach_01', 'roughness')[:, :, :1]
    bake('bed', np.concatenate((bed, rough), axis=2), ['-mip_srgb'])
    grain = scan('dense_sand', 'normal')
    grit = linear(scan('dense_sand', 'color')) @ np.array([.29, .58, .13])
    grain[:, :, 2] = np.rint(255 * grit).astype(np.uint8)
    rough = scan('dense_sand', 'roughness')[:, :, :1]
    bake('grain', np.concatenate((grain, rough), axis=2), ['-linear', '-mip_linear'])
