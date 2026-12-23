# Generates the video's music bed from scratch (no samples, no third-party audio).
# Soft pad + plucked arpeggio over C-G-Am-F at 96 bpm. Deterministic: same file every run.
# Usage: python brag-output/music-synth.py [seconds]
import os, sys
import numpy as np, soundfile as sf

SR = 44100
BPM = 96
BEAT = 60 / BPM
OUT = os.path.join(os.path.dirname(__file__), "composition", "assets", "audio", "music.wav")
CHORDS = [[48, 55, 60, 64], [43, 50, 59, 62], [45, 52, 57, 60], [41, 48, 57, 60]]  # C G Am F (MIDI)
ARP = [0, 2, 3, 2, 1, 2, 3, 2]


def hz(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def pad(notes, n):
    t = np.arange(n) / SR
    env = np.minimum(1, t / 0.8) * np.minimum(1, (n / SR - t) / 0.8)
    x = sum(np.sin(2 * np.pi * hz(m) * d * t) for m in notes for d in (0.998, 1.002))
    return 0.05 * env * x


def pluck(note, n):
    t = np.arange(n) / SR
    f = hz(note + 12)
    return 0.12 * np.exp(-t * 6) * (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t))


def main(seconds):
    n = int(seconds * SR)
    mix = np.zeros(n)
    bar = int(4 * BEAT * SR)
    step = int(BEAT / 2 * SR)
    for i, start in enumerate(range(0, n, bar)):
        chord = CHORDS[i % 4]
        seg = min(bar + int(0.8 * SR), n - start)
        mix[start:start + seg] += pad(chord, seg)
        for j, k in enumerate(ARP):
            s = start + j * step
            if s >= n:
                break
            m = min(int(1.2 * SR), n - s)
            mix[s:s + m] += pluck(chord[k], m)
    fade = int(4 * SR)
    mix[-fade:] *= np.linspace(1, 0, fade)
    mix /= np.max(np.abs(mix)) / 0.8
    sf.write(OUT, np.stack([mix, mix], axis=1), SR, subtype="PCM_16")
    print(OUT, round(n / SR, 2))


if __name__ == "__main__":
    main(float(sys.argv[1]) if len(sys.argv) > 1 else 155)
