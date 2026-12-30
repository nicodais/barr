# Sand material sources

These UASTC masters derive from [Aerial Beach 01](https://polyhaven.com/a/aerial_beach_01) and [Dense Sand](https://polyhaven.com/a/dense_sand) from Poly Haven, licensed [CC0](https://polyhaven.com/license). See [the original credits](../../base/textures/CREDITS.md).

The normal build reads these masters directly. After changing channel packing, regenerate both from the repository root with `python3 scripts/bake-sand.py`. Use Pillow, NumPy and the Basis Universal CLI from the basisu 1.16.3 npm package (encoder 1.15). Set BASISU to the binary path when it is outside PATH.

The bed texture uses sRGB colour and linear roughness. The grain texture stores linear normal XY, linear pigment luminance and roughness. Both use the WebGL texture orientation. The separate bedforms tile supplies the macroscopic slopes and height.
