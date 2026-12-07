"""Render the original Forest score from the note and instrument definitions below.
Run with Python, NumPy, SciPy and FFmpeg. No external samples or soundfonts.
"""
from pathlib import Path
import subprocess

import numpy as np
from scipy.signal import butter, sosfilt

RATE = 32000
OUT = Path(__file__).resolve().parents[1] / "assets/audio"
TAU = 2 * np.pi


class Score:
    def __init__(self, bpm, beats):
        self.beat = 60 / bpm
        self.samples = round(beats * self.beat * RATE)
        self.mix = np.zeros(self.samples + 4 * RATE)
        self.rng = np.random.default_rng(710)

    def note(self, beat, pitch, length, instrument, gain):
        start = round(beat * self.beat * RATE)
        sustain = length * self.beat
        release = {"reed": .24, "bow": .43, "harp": .65, "drum": .16, "bell": .9}[instrument]
        t = np.arange(round((sustain + release) * RATE)) / RATE
        f = 440 * 2 ** ((pitch - 69) / 12)
        phase = TAU * f * t
        tremolo = 1 + .045 * np.sin(TAU * 4.8 * t)
        if instrument == "reed":
            phase += .07 * np.sin(TAU * 4.9 * t)
            voice = np.sin(phase) + .26 * np.sin(2 * phase) + .13 * np.sin(3 * phase)
            attack = .065
            voice *= tremolo
        elif instrument == "bow":
            # A pair of bowed strings drift apart by four cents.
            voice = sum((np.sin(h * phase) + np.sin(h * phase * 1.0023)) / (2 * h**1.45)
                        for h in range(1, 7)) * tremolo
            attack = .14
        elif instrument == "harp":
            voice = (np.sin(phase) + .44 * np.exp(-7*t) * np.sin(2*phase)
                     + .24 * np.exp(-11*t) * np.sin(4.01*phase)) * np.exp(-2.3*t)
            attack = .009
        elif instrument == "bell":
            voice = (np.sin(phase) + .3 * np.sin(2.72*phase) * np.exp(-3*t)) * np.exp(-1.4*t)
            attack = .012
        else:
            skin = np.sin(phase + 5 * (1 - np.exp(-23*t))) * np.exp(-6*t)
            grain = sosfilt(butter(2, 1150, fs=RATE, output='sos'), self.rng.normal(size=len(t)))
            voice = skin + .24 * grain * np.exp(-32*t)
            attack = .005
        env = np.minimum(1, t / attack) * np.maximum(0, 1 - np.maximum(0, t-sustain)/release)**2
        self.mix[start:start+len(t)] += gain * env * voice

    def write(self, name, loop):
        # Short room reflections give the instruments a common acoustic space.
        room = self.mix.copy()
        for delay, gain in [(.047, .13), (.081, .09), (.143, .075), (.239, .04)]:
            n = round(delay * RATE)
            room[n:] += self.mix[:-n] * gain
        wave = room[:self.samples]
        if loop:
            tail = room[self.samples:]
            wave[:len(tail)] += tail
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE),
                        "-ac", "1", "-i", "-", "-c:a", "libvorbis", "-q:a", "3",
                        str(OUT / (name + ".ogg"))], input=wave.astype('<f4').tobytes(), check=True)


# The calling figure D–A–G–F returns in a lower register over the Guardian's drums.
call = [(0, 74, 1.35), (1.5, 81, .65), (2.25, 79, .42)]
answer = [(0, 77, 1.85), (2.25, 76, .55)]
phrases = [
    call, answer, [(0, 74, 1), (1.5, 72, .8)], [(0, 69, 2.4)],
    [(0, 72, .8), (1, 77, 1.3)], [(0, 76, 1.4), (2, 72, .7)],
    [(0, 71, .7), (.75, 74, 1.55)], [(0, 69, 1.9)],
]
chords = [(50, 57, 65), (46, 53, 62), (48, 55, 64), (45, 52, 60),
          (53, 60, 69), (48, 55, 64), (43, 50, 62), (45, 52, 64)]
forest = Score(78, 72)
for bar in range(24):
    part, phrase = divmod(bar, 8)
    at = bar * 3
    root, fifth, color = chords[phrase]
    forest.note(at, root, 2.56, "bow", .108)
    pattern = [(0, fifth), (.75, color), (1.5, fifth+12), (2.5, color)]
    for pos, pitch in pattern[:3 if part == 0 else 4]:
        forest.note(at+pos, pitch, .62, "harp", .092 if pos == 0 else .073)
    if part == 1:
        forest.note(at+.5, color-5, 1.85, "bow", .074)
    if part == 2 and phrase in (2, 5, 7):
        forest.note(at+1.5, color+12, .6, "bell", .064)
    melody = phrases[phrase]
    if part == 1 and phrase < 4:
        melody = [[(.5, 69, .85), (1.5, 74, .9)], [(0, 77, 2.3)],
                  [(0, 79, .9), (1, 76, .6), (2, 72, .6)], [(0, 73, 2.1)]][phrase]
    for pos, pitch, duration in melody:
        forest.note(at+pos, pitch, duration, "reed", .125)
forest.write("forest-walk", True)

guardian = Score(100, 32)
for bar in range(8):
    at = 4 * bar
    root, fifth, color = chords[bar]
    for pos in (0, 1.5, 2, 3.5):
        guardian.note(at+pos, root-5 if pos == 0 else root, .45, "drum", .19 if pos == 0 else .105)
        guardian.note(at+pos, root, .62 if pos == 0 else .34, "bow", .17)
    guardian.note(at, fifth, 2.6, "bow", .079)
    guardian.note(at+2.75, color, .65, "harp", .105)
    for pos, pitch, duration in phrases[bar]:
        guardian.note(at+pos*1.25, pitch-12, duration*1.15, "reed", .18)
        if bar >= 4:
            guardian.note(at+pos*1.25, pitch, duration, "bow", .079)
guardian.write("forest-guardian", True)

victory = Score(80, 7)
for pos, pitch, length in [(0, 62, .65), (.65, 69, .65), (1.3, 67, .5), (2, 66, 2.6)]:
    victory.note(pos, pitch, length, "reed", .15)
    victory.note(pos+.06, pitch+12, length, "bell", .075)
for pos, pitch in [(0, 50), (.5, 57), (1, 62), (2, 54), (2.5, 57), (3, 62)]:
    victory.note(pos, pitch, 1.4, "harp", .135)
victory.write("forest-victory", False)

# The Foothills carry the same call across a four-beat climbing pulse.
# Plucked octaves trade the melody with bells. Low strings take it up in pursuit.
for pursuit in (False, True):
    score = Score(116 if pursuit else 92, 64)
    for bar in range(16):
        phrase = bar % 8
        root, fifth, color = chords[phrase]
        at = bar * 4
        score.note(at, root - (12 if pursuit else 0), 3.5, "bow", .13)
        for pos, pitch in [(0, root), (.75, fifth), (1.5, color), (2.5, fifth+12), (3.5, color)]:
            score.note(at+pos, pitch, .44, "harp", .095)
        for pos in ((0, 1, 1.5, 2.75, 3.5) if pursuit else (0, 2.75)):
            score.note(at+pos, root-5, .28, "drum", .18 if pursuit else .065)
        for pos, pitch, length in phrases[phrase]:
            score.note(at+pos*1.25, pitch-(12 if pursuit else 0), length, "bow" if pursuit else "bell", .16)
        if bar >= 8:
            score.note(at+3, fifth+12, .8, "reed", .075)
    score.write("foothills-pursuit" if pursuit else "foothills-climb", True)

# Let each bell answer decay into open space over a single bowed pedal.
# The Crown compresses the same falling call over a two-beat bass pulse.
for crown in (False, True):
    ice = Score(104 if crown else 72, 32)
    for bar, (root, fifth, color) in enumerate(chords):
        at = bar * 4
        ice.note(at, root - 5, 3.5, "bow", .09)
        for pos, pitch, length in phrases[bar]:
            ice.note(at + pos, pitch + (0 if crown else 12), length, "bell", .135)
        ice.note(at + 3, fifth, .48, "harp", .075)
        if crown:
            for pos in (0, 2):
                ice.note(at + pos, root - 12, .55, "drum", .17)
            ice.note(at + 1.5, color, 1.6, "reed", .08)
    ice.write("tundra-crown" if crown else "tundra-crossing", True)

# Widely spaced plucked echoes in the galleries. The same four-note call
# contracts into a low, uneven three-beat pulse as the Broodmother descends.
for fight in (False, True):
    cave = Score(102 if fight else 69, 48)
    for bar in range(16):
        at = bar * 3
        root, fifth, color = chords[bar % 8]
        cave.note(at, root - 12, 2.4, "bow", .105)
        for pos, pitch, length in phrases[bar % 8]:
            cave.note(at + pos, pitch - 12, length * .7, "harp", .16)
            cave.note(at + pos + .28, pitch, .24, "bell", .046)
        if fight:
            for pos in (0, 1.75, 2.5):
                cave.note(at + pos, root - 5, .32, "drum", .17)
            cave.note(at + .5, fifth, 1.4, "reed", .08)
        elif bar % 2 == 1:
            cave.note(at + 1.5, color, 1.3, "bow", .066)
    cave.write("caves-brood" if fight else "caves-descent", True)

# Echo the Reaper's descending call between two glass registers. The Sentinel
# brings the upper voice down against a five-beat ostinato.
for battle in (False, True):
    glass = Score(112 if battle else 86, 40)
    for bar, (root, fifth, color) in enumerate(chords):
        at = 5 * bar
        glass.note(at, root - 12, 4.1, "bow", .104)
        for pos, pitch in [(0, fifth), (1.5, color), (2.5, fifth+12), (4, color)]:
            glass.note(at+pos, pitch+12, .36, "bell", .092)
        for pos, pitch, length in phrases[bar]:
            glass.note(at+pos*1.3, pitch-(12 if battle else 0), length, "reed" if battle else "harp", .14)
        if battle:
            for pos in (0, 1, 2.75, 4):
                glass.note(at+pos, root-5, .3, "drum", .16)
    glass.write("crystals-sentinel" if battle else "crystals-gallery", True)

# A slow kiln-drum heartbeat under the falling call. In the arena, bell strikes
# answer the drums off the beat as the keeper passes from vessel to vessel.
for battle in (False, True):
    ash = Score(108 if battle else 83, 48)
    for bar in range(12):
        at = bar * 4
        root, fifth, color = chords[bar % 8]
        ash.note(at, root-12, 3.65, "bow", .112)
        for pos in ((0, .75, 2, 3.25) if battle else (0, 2.5)):
            ash.note(at+pos, root-7, .4, "drum", .175 if battle else .14)
        for pos, pitch, length in phrases[bar % 8]:
            ash.note(at+pos, pitch-12, length, "reed", .13)
        ash.note(at+1.5, color, .55, "bell" if battle else "harp", .085)
        if bar % 3 == 2:
            ash.note(at+3, fifth, .8, "bow", .095)
    ash.write("ashlands-keeper" if battle else "ashlands-march", True)

# A low seven-beat ostinato under the causeway. At the Colossus the same
# falling figure is split between struck metal and a bowed bass line.
for battle in (False, True):
    lava = Score(126 if battle else 96, 56)
    for bar, (root, fifth, color) in enumerate(chords):
        at = bar * 7
        lava.note(at, root-12, 5.4, "bow", .13)
        for pulse in ((0, 1, 2.5, 4, 5.5, 6) if battle else (0, 3, 5)):
            lava.note(at+pulse, root-7, .37, "drum", .17 if battle else .085)
        for pos, pitch in [(0, fifth), (2, color), (4.5, fifth-2), (6, root)]:
            lava.note(at+pos, pitch, .65, "harp", .095)
        for pos, pitch, length in phrases[bar]:
            lava.note(at+1+pos*1.55, pitch-(12 if battle else 5), length*1.2,
                      "bow" if battle else "reed", .14)
        lava.note(at+5, color+7, .8, "bell", .09)
    lava.write("lava-colossus" if battle else "lava-causeway", True)

# The last procession stretches the Forest call across six tolls. In battle
# low strings repeat the call against a three-against-two hammer rhythm.
for battle in (False, True):
    gate = Score(114 if battle else 72, 48)
    for bar, (root, fifth, color) in enumerate(chords):
        at = 6 * bar
        gate.note(at, root-12, 5.1, "bow", .13)
        gate.note(at+.1, fifth, 3.8, "reed", .075)
        for pos, pitch, length in phrases[bar]:
            gate.note(at+pos*1.6, pitch-(12 if battle else 0), length*1.3,
                      "bow" if battle else "bell", .145)
        for beat in ([0, 1.5, 3, 4, 5] if battle else [0, 3]):
            gate.note(at+beat, root-7, .45, "drum", .16 if battle else .06)
        gate.note(at+4.5, color+7, .86, "harp", .102)
    gate.write("gatekeeper" if battle else "last-gate", True)

# The Lantern Crossing and the Brass Mint share the Forest call. In the shop the
# melody leaves space for the lantern, footsteps, coin strikes and purchase sound.
for mint in (False, True):
    merchant = Score(84 if mint else 72, 24)
    for bar, root in enumerate([50, 46, 48, 45, 53, 48, 43, 45]):
        at = bar * 3
        merchant.note(at, root, 2.4, "bow", .058 if mint else .044)
        merchant.note(at + .5, root + 7, .83, "harp", .074)
        if mint:
            merchant.note(at + 1.75, root - 5, .38, "drum", .063)
        for pos, pitch, length in phrases[bar]:
            merchant.note(at + pos, pitch - (12 if mint else 0), length * .82,
                          "reed" if mint else "harp", .075 if mint else .092)
        if bar in (3, 7):
            merchant.note(at + 2, root + 19, .55, "bell", .038)
    merchant.write("brass-mint" if mint else "lantern-crossing", True)

# Four seconds from opening the shrine to taking up the Crossbow. The answer
# resolves as the weapon is held aloft. The portal turns those intervals downward.
shrine = Score(120, 8)
shrine.note(0, 50, 5.8, "bow", .081)
for at, pitch, length in [(0, 62, 1.5), (1.65, 69, 1.2), (3.3, 67, 1.3), (5.5, 65, 1.5)]:
    shrine.note(at, pitch, length, "harp", .14)
shrine.note(5.9, 77, .8, "bell", .092)
shrine.write("summit-reliquary", False)

portal = Score(60 / 1.45 * 4, 4)
for at, pitch, length in [(0, 62, 1.1), (.8, 57, 1.1), (1.65, 55, 1.2), (2.5, 53, .7)]:
    portal.note(at, pitch, length, "bow", .135)
portal.note(.1, 38, 2.6, "reed", .12)
portal.note(1.7, 43, .5, "drum", .12)
portal.write("underworld-descent", False)

# The gate opens on a low D. The Forest call passes from reed to high harp
# as the spirits cross, then settles on an open fifth under the last one.
ending = Score(80, 8)
for pos, pitch, length in [(0, 50, 2.5), (2, 57, 2.3), (4, 55, 1.6), (5.6, 50, 1.3)]:
    ending.note(pos, pitch, length, "bow", .11)
for pos, pitch, length in [(.45, 62, .8), (1.65, 69, 1.2), (3.25, 67, .85), (4.5, 66, 1.25)]:
    ending.note(pos, pitch, length, "reed", .12)
for pos, pitch in [(1.8, 69), (2.4, 74), (3.1, 78), (3.8, 81), (4.6, 79), (5.45, 78), (6.1, 74)]:
    ending.note(pos, pitch, .62, "harp", .12)
ending.note(6.25, 81, .46, "bell", .06)
ending.write("souls-crossing", False)

# At the Threshold. A solitary bell calls D–A–G–F across the first two
# bars. A bowed answer in the middle gives way to the harp on the return.
title = Score(75, 48)
title_roots = [50, 46, 48, 45, 53, 48, 43, 45, 50, 46, 48, 45]
title_melody = [
    [(0, 74, 1.4), (2, 81, .8), (3.25, 79, .55)], [(0, 77, 2.5)],
    [(.5, 76, 1.25), (2.5, 72, .9)], [(0, 69, 2.4)],
    [(0, 65, 1.4), (2, 72, 1.2)], [(.25, 71, 1), (1.75, 67, 1.8)],
    [(0, 67, 1.4), (2, 74, 1.3)], [(0, 73, 2.5)],
    [(0, 74, 1.3), (2, 81, .7), (3, 79, .7)], [(0, 77, 1.8), (2.75, 74, .7)],
    [(.5, 72, 1.2), (2.25, 67, 1.1)], [(0, 69, 1.8), (3, 73, .6)]
]
for bar, (root, melody) in enumerate(zip(title_roots, title_melody)):
    at = 4 * bar
    title.note(at, root, 3.55, "bow", .077)
    title.note(at + .5, root + 7, 1.9, "bow", .041)
    title.note(at + 1, root + 12, .8, "harp", .072)
    title.note(at + 2.75, root + 7, .7, "harp", .056)
    lead = "bell" if bar < 4 else "reed" if bar < 8 else "harp"
    for pos, pitch, length in melody:
        title.note(at + pos, pitch, length, lead, .103)
    if bar in (5, 7, 9):
        title.note(at + 3.5, root + 19, .6, "bell", .032)
title.write("at-the-threshold", True)
