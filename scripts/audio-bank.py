"""Rebuild the CC0 vehicle recording bank. Run in the project directory.

python3 scripts/audio-bank.py /path/to/recordings
The two original downloads are listed in assets/field/audio-credits.md.
Requires Node, FFmpeg, NumPy and SciPy. The shipped bank has no run-time dependencies.
"""
from pathlib import Path
import hashlib
import struct
import subprocess
import sys
import zipfile

import numpy as np
from scipy import ndimage, signal

SRC = Path(sys.argv[1])
OUT = Path('assets/field/audio-drive.bin')
RATE = 24000
FINAL = 18000


def checked(name, digest):
    path = SRC / name
    assert hashlib.sha256(path.read_bytes()).hexdigest() == digest, name
    return path


take = checked('car1.wav', '85d1ca20f95244c558b57e2be465c8efcf2f7425bb54049e9eddcbec7f1739af')
pack = checked('car_sound_effects_pack.zip', '8c9b3e378fc23bdabb7e417308db88a415bff1eec409529c99b63fd5612cd887')


def recording(data):
    raw = subprocess.check_output(
        ['ffmpeg', '-v', 'error', '-threads', '1', '-i', '-', '-ac', '1',
         '-ar', str(RATE), '-f', 'f32le', '-'], input=data)
    return np.frombuffer(raw, np.float32).astype(np.float64)


def band(y, low, high):
    sos = signal.butter(3, [low, high], 'bandpass', output='sos', fs=RATE)
    return signal.sosfiltfilt(sos, y)


def turn(y, first, last, f, initial, steps, reference):
    # Remove the pass-by pitch sweep before tying playback speed to the motor.
    # Follow the measured firing order through the Doppler change and rising revs.
    n = np.arange(round(first * RATE), round(last * RATE))
    pitch = np.interp(n / RATE, initial + .1 * np.arange(len(steps)), steps)
    phase = np.cumsum(pitch / reference)
    cleaned = band(y[n], f, 6450)
    return np.interp(np.arange(phase[-1]), phase, cleaned)


def join(y):
    # Pick the most phase-coherent 130 ms lap joint by normalized correlation.
    n = round(.13 * RATE)
    w = round(.055 * RATE)
    start = y[:n]
    tail = y[-n - w:]
    energy = np.cumsum(np.r_[0., tail**2])
    score = signal.correlate(tail, start, 'valid') / np.sqrt(energy[n:] - energy[:-n])
    offset = int(score.argmax())
    out = y[:len(y) - n - w + offset].copy()
    shape = np.square(np.sin(np.linspace(0, np.pi / 2, n)))
    out[:n] += (tail[offset:offset+n] - start) * (1 - shape)
    return out


def engine(y, presence):
    # Smooth the passing vehicle's level change and retain cylinder accents.
    y = y + band(y, 260, 1980) * presence
    power = ndimage.uniform_filter1d(y**2, size=round(.245*RATE))
    y = join(y / np.sqrt(np.maximum(power, 1e-6)))
    y = signal.resample(y, round(len(y) * FINAL/RATE))
    y -= y.mean()
    return np.tanh(.211 * y / np.std(y))


def strike(y, first, last, low, high):
    z = band(y, low, high)[round(first*RATE):round(last*RATE)].copy()
    z = signal.resample_poly(z, 3, 4)
    z[:45] *= np.linspace(0, 1, 45)
    z[-320:] *= np.linspace(1, 0, 320)
    return np.tanh(z / np.max(np.abs(z)) * 1.25)


outside = recording(take.read_bytes())
with zipfile.ZipFile(pack) as z:
    def get(part):
        return recording(z.read('Car_' + part + '.ogg'))
    # Measured firing harmonics from the dry recordings in Hz.
    approach = turn(outside, 4.08, 5.57, 64, 4.075,
                    [162, 162, 165, 168, 170, 173, 175, 177, 181, 183, 185, 187,
                     190, 193, 196, 198], 174)
    torque = turn(outside, 7.12, 9.12, 60, 7.075,
                  [77, 79, 79, 80, 81.5, 83, 84.5, 86, 87.5, 89, 90, 91, 92.5,
                   93, 94, 95, 96, 98, 99.5, 99, 102], 87)
    intake = turn(get('Acceleration_2'), .605, 1.84, 55, .575,
                  [155, 169, 168, 160, 153, 143, 137, 128, 123, 118, 110, 101,
                   94, 87], 134)
    rasp = get('Engine_Loop')
    drum = get('Door_Close')
    ratchet = get('Parking_Brake')
    takes = [
        engine(approach, 1.85),
        engine(torque, 2.1),
        engine(intake, .48),
        engine(band(rasp[3600:53300], 92, 4650), .25),
        strike(drum, .046, .338, 35, 825),
        strike(ratchet, .023, .257, 145, 3900),
        strike(get('Trunk_Open'), .115, .323, 85, 1700),
        strike(get('Hood_Open'), 0, .242, 58, 1160),
        strike(get('Door_Open'), .07, .291, 290, 3700),
    ]

# One cacheable transfer. Each PCM16 slice becomes a mono AudioBuffer. Web
# Audio resamples only scheduled voices, leaving all parked assets at 18 kHz.
fx = subprocess.check_output(['node', str(Path(__file__).with_name('audio-fx.mjs'))])
with OUT.open('wb') as dst:
    dst.write(struct.pack('<4sHH', b'DR30', FINAL, len(takes) + 5))
    for x in takes:
        dst.write(struct.pack('<I', len(x)))
        dst.write(np.rint(x*32767).astype('<i2').tobytes())
        print(round(len(x)/FINAL, 3), 's  RMS', round(np.std(x), 3),
              'peak', round(np.max(np.abs(x)), 3))
    dst.write(fx)
print(OUT, OUT.stat().st_size, 'bytes')
