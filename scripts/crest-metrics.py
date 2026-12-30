"""Compare identical Lahbab launch captures made with crest-study.js.

Run python3 scripts/crest-metrics.py out/before out/after. Requires Pillow
and NumPy. Values are JPEG luma on a 0–255 scale, not physical radiance.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image


def read(folder, name):
    with Image.open(folder / (name + ".jpg")) as photo:
        return np.asarray(photo.convert("RGB")) @ [0.2126, 0.7152, 0.0722]


def measure(folder):
    frames = np.stack([read(folder, name) for name in
                       ("low", "phase1", "phase2", "phase3")])
    assert frames.shape == (4, 218, 448)
    reference = read(folder, "high").reshape(218, 3, 448, 3).mean(axis=(1, 3))
    print(folder)
    # Follow the brightest point in each column as the camera traverses
    # three quarters of a pixel. Measuring at a fixed row would count the
    # movement of a perfectly stable, resolved edge as flicker.
    for label, y, bottom, x, right in [
        ("Distant crest", 35, 39, 144, 264),
        ("Near crest", 42, 47, 120, 300),
        ("Dune field", 27, 48, 95, 300),
    ]:
        window = frames[:, y:bottom, x:right]
        peak_range = np.ptp(window.max(axis=1), axis=0)
        error = np.abs(window[0] - reference[y:bottom, x:right])
        print(f"{label:15} peak range {peak_range.mean():.2f} "
              f"p95 {np.percentile(peak_range, 95):.2f}  "
              f"mean error vs 3x {error.mean():.2f}")
    return frames[0]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    args = parser.parse_args()
    if ((args.before / "trajectory.json").read_bytes() !=
            (args.after / "trajectory.json").read_bytes()):
        raise ValueError("Drive traces differ")
    before, after = measure(args.before), measure(args.after)
    # Away from the horizon, quantify collateral changes on the approaching
    # slope and around the tyre tracks separately.
    for label, area in [("Bank", np.s_[52:104, 48:405]),
                        ("Tracks", np.s_[165:214, 172:247])]:
        delta = np.abs(after[area] - before[area])
        print(f"{label:15} mean absolute change {delta.mean():.2f} "
              f"p95 {np.percentile(delta, 95):.2f}")
