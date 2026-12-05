"""Render Grim Run's original boss Foley. Requires NumPy, SciPy and ffmpeg.

All excitations, resonances, animal calls and room responses are generated here.
Times in the cue sheets are relative to a game event, in seconds. Rerun this
script after editing a sheet to rebuild the MP3 banks and their onset index.
"""
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import zlib

import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/audio/bosses'
RATE = 32000
GAP_MS = 96
TAU = 2 * np.pi

# Measured in Hz, seconds. Short upper modes give wood and stone a dry contact,
# while the independently decaying, inharmonic modes carry metal and glass.
BODIES = {
    'hoof': ([122, 238, 415, 790, 1730], [.075, .060, .034, .024, .014]),
    'log': ([111, 258, 499, 893, 1760], [.19, .12, .095, .060, .040]),
    'twig': ([410, 1081, 1924, 3070], [.037, .029, .018, .011]),
    'shale': ([191, 386, 742, 1231, 2160], [.12, .091, .067, .044, .028]),
    'slab': ([69, 137, 293, 549, 891], [.27, .21, .13, .091, .063]),
    'pebble': ([642, 1447, 2436, 4010], [.045, .031, .025, .017]),
    'ice': ([346, 911, 1839, 3497, 5615], [.21, .14, .085, .061, .034]),
    'flake': ([1260, 2971, 4815, 7369], [.083, .061, .043, .029]),
    'shell': ([238, 729, 1164, 2069, 3510], [.095, .051, .040, .026, .017]),
    'talon': ([785, 1830, 3273], [.050, .037, .018]),
    'quartz': ([611, 1622, 2841, 4633, 7140], [.50, .35, .21, .13, .091]),
    'lens': ([1034, 2540, 4339, 6832], [.39, .25, .17, .08]),
    'brass': ([484, 1090, 1418, 2087, 2894, 4691], [.46, .40, .32, .25, .14, .084]),
    'grate': ([183, 418, 783, 1356, 2501], [.17, .14, .104, .076, .035]),
    'basalt': ([53, 121, 247, 515, 941], [.38, .31, .18, .12, .073]),
    'pin': ([322, 821, 1570, 2631], [.22, .15, .084, .061]),
    'link': ([768, 1657, 2821, 4572], [.096, .081, .056, .041]),
    'shield': ([126, 294, 529, 875, 1567, 2874], [.43, .31, .24, .19, .12, .068]),
    'toll': ([167, 390, 496, 694, 1026, 1544], [.78, .66, .53, .47, .32, .16]),
}


def band(x, lo, hi):
    return signal.sosfilt(signal.butter(2, [lo, hi], fs=RATE, btype='bandpass', output='sos'), x)


def unit(x):
    return x / max(np.sqrt(np.mean(x*x)), 1e-8)


def fade(t, attack=.012, release=.035):
    return np.clip(t/attack, 0, 1) * np.clip((t[-1]-t)/release, 0, 1)


class Materials:
    def __init__(self, rng):
        self.rng = rng

    def air(self, t, lo, hi):
        return unit(band(self.rng.normal(size=len(t)), lo, hi))

    def uneven(self, t, spacing):
        points = np.arange(0, t[-1]+spacing*2, spacing)
        return np.interp(t, points, self.rng.uniform(.24, 1, len(points)))

    def hit(self, name, t, pitch):
        freqs, decays = BODIES[name]
        x = np.zeros_like(t)
        for i, (hz, decay) in enumerate(zip(freqs, decays)):
            f = hz*pitch*self.rng.uniform(.979, 1.021)
            x += np.sin(TAU*f*t)*np.exp(-t/decay)/(1+.46*i)
        # Hard surfaces start with an unpitched compression impulse.
        hi = min(10500, freqs[-1]*1.8*pitch)
        x += .9*self.air(t, max(45, freqs[0]*pitch*.7), hi)*np.exp(-t/.010)
        return x

    def scatter(self, t, pitch, material, count, tail=.38):
        # Each fragment has its own size, level and landing time. Impacts thin
        # out as the debris settles; the first contact is always on the frame.
        x = np.zeros_like(t)
        times = np.r_[0, np.sort(self.rng.uniform(0, 1, count-1)**1.45)*t[-1]*.88]
        for at in times:
            i = round(at*RATE)
            end = min(len(t), i+int(RATE*.23))
            level = self.rng.uniform(.28, .92)*np.exp(-at/(tail*t[-1]))
            x[i:end] += level*self.hit(material, t[:end-i], pitch*self.rng.uniform(.74, 1.56))
        return x

    def friction(self, t, pitch, wood=False):
        # Stick/slip bursts excite the same body repeatedly under increasing
        # pressure. The slips wander rather than forming an oscillator note.
        drive = np.zeros_like(t)
        at = 0
        while at < len(t):
            u = at/len(t)
            drive[at] = self.rng.uniform(.38, 1) * (1-.3*u)
            hz = (35+91*np.sin(np.pi*u)**1.4) if wood else (62+155*u)
            at += max(1, int(RATE*self.rng.uniform(.64, 1.38)/(hz*pitch)))
        freqs = [183, 619, 1492] if wood else [286, 827, 2131]
        x = 0
        for i, hz in enumerate(freqs):
            b, a = signal.iirpeak(hz*pitch, 6+i*1.4, RATE)
            x = x + unit(signal.lfilter(b, a, drive))/(1+i*.6)
        grit = self.air(t, 120, 3400) * self.uneven(t, .012)
        return (x*.46+grit*(.38 if wood else .91))*fade(t, .023, .072)*self.uneven(t, .072)

    def gust(self, t, pitch, lo, hi, center=.42):
        u = t/t[-1]
        env = np.where(u<center, (u/center)**.68, np.exp(-4.5*(u-center)/(1-center)))
        low = self.air(t, lo, min(hi, lo*6))
        high = self.air(t, min(hi*.45, lo*4), min(13900, hi*pitch))
        return (low*(.65-.34*env)+high*(.22+.7*env))*env*self.uneven(t, .039)

    def call(self, t, pitch):
        # The hart's throat uses a jittered glottal source and three formants.
        # Air leaks around the lips as its register breaks into the bugle.
        u = t/t[-1]
        fundamental = np.interp(u, [0,.15,.31,.54,.77,1], [87,91,152,181,164,76])
        freq = fundamental*pitch*(1+.031*np.sin(TAU*6.5*t)+.018*self.uneven(t,.009))
        phase = np.cumsum(freq)/RATE % 1
        glottis = np.where(phase<.63, np.maximum(0,np.sin(np.pi*phase/.63))**1.5, 0)
        glottis = np.r_[0, np.diff(glottis)]
        breath = self.air(t, 240, 3600)
        source = glottis + .006*breath
        voice = np.zeros_like(t)
        for hz, q, w in [(490,4,.86),(1030,6,.92),(2010,9,.32),(3060,10,.14)]:
            b, a = signal.iirpeak(hz*pitch, q, RATE)
            voice += w*unit(signal.lfilter(b,a,source))
        return (voice+.19*breath)*fade(t,.085,.16)*self.uneven(t,.11)

    def string(self, t, pitch, fiber):
        # Pluck position suppresses particular partials. Short, stiff silk
        # disperses its higher modes; the green vine is longer and damped.
        f = (228 if fiber else 119)*pitch
        pos = self.rng.uniform(.17,.31)
        x = np.zeros_like(t)
        for n in range(1, 23):
            hz = f*n*np.sqrt(1+(0.00038 if fiber else .00011)*n*n)
            x += np.sin(np.pi*n*pos)*np.sin(TAU*hz*t)/(n**1.18)*np.exp(-t*(3+1.12*n))
        return x + .25*self.air(t,700,6900)*np.exp(-t/.016)

    def ice_song(self, t, pitch):
        # Dispersion in a bending ice sheet: high frequencies arrive first.
        x = np.zeros_like(t)
        for delay, weight in [(0,1),(.047,.51),(.113,.30)]:
            age = np.maximum(0,t-delay)
            phase = TAU*pitch*(164*age + 46.5*(1-np.exp(-age/.030)))
            x += weight*np.sin(phase)*np.exp(-age/.13)*(t>=delay)
        return x+.28*self.air(t,1200,6900)*np.exp(-t/.025)

    def bubbles(self, t, pitch):
        x = np.zeros_like(t)
        for at in np.arange(0,t[-1]*.89,.047):
            i = min(len(t)-2, int((at+self.rng.uniform(0,.024))*RATE))
            n = min(len(t)-i, int(.12*RATE))
            age = t[:n]
            f = self.rng.uniform(78,265)*pitch
            x[i:i+n] += np.sin(TAU*f*(age+age**2*3.9))*np.exp(-age/.027)*self.rng.uniform(.3,1)
        return x

    def render(self, name, sec, pitch):
        t = np.arange(max(12,round(sec*RATE)))/RATE
        if name in BODIES:
            x = self.hit(name,t,pitch)
        elif name in SCATTERS:
            mat, count, tail = SCATTERS[name]
            x = self.scatter(t,pitch,mat,max(4,round(count*sec)),tail)
        elif name in ('groan','grind'):
            x = self.friction(t,pitch,name=='groan')
        elif name in GUSTS:
            x = self.gust(t,pitch,*GUSTS[name])
        elif name in ('silk','vine'):
            x = self.string(t,pitch,name=='silk')
        elif name == 'bugle':
            x = self.call(t,pitch)
        elif name == 'iceSong':
            x = self.ice_song(t,pitch)
        elif name == 'bubbles':
            x = self.bubbles(t,pitch)
        elif name == 'flame':
            x = (.7*self.air(t,75,890)+.52*self.air(t,740,4400))*self.uneven(t,.021)
            x *= self.uneven(t,.081)*fade(t,.032,.12)
        elif name == 'steam':
            x = self.air(t,780,8200)*(.29+.71*self.uneven(t,.012))*fade(t,.013,.13)
        elif name == 'body':
            hz = 51*pitch
            x = np.sin(TAU*hz*(t+.040*(1-np.exp(-t/.029))))*np.exp(-t/.13)
            x += (.48*self.air(t,58,290)+.17*self.air(t,250,1200))*np.exp(-t/.089)
        else:
            raise KeyError(name)
        x *= fade(t,.0012,.017)
        # Calibrate by a short-window energy maximum, preserving a quiet attack
        # or a long decay. Isolated grain transients still retain peak headroom.
        window = min(len(t), int(.032*RATE))
        energy = np.convolve(x*x,np.ones(window)/window,mode='valid').max()
        return x / max(np.sqrt(energy)*2.8, np.max(np.abs(x))*.74, 1e-6)


SCATTERS = {
    'leaves':('twig',53,.81), 'scree':('pebble',39,.6), 'splinters':('twig',37,.49),
    'shards':('flake',34,.72), 'skitter':('talon',25,.95), 'coals':('twig',63,.64),
    'links':('link',22,.91), 'glassRain':('lens',25,.72), 'rockfall':('slab',13,.88),
}
GUSTS = {
    'swish':(180,6800,.44), 'rush':(60,2100,.53), 'snow':(340,8700,.32),
    'breath':(120,2800,.28), 'sizzle':(880,7800,.19), 'beam':(780,8100,.27),
}


# Each row is a small Foley performance: start time, material, duration, gain,
# optional transposition (speed multiplier) and position in the stereo field.
# The renderer re-performs every layer for each take.
def layer(at, material, duration, gain, pitch=1, pan=0):
    return (at,material,duration,gain,pitch,pan)


L = layer
def cue(level, *layers):
    return (level, layers)


FOREST = {
    'hart-arrive': cue(.49,L(0,'leaves',.53,.62,.93),L(.09,'hoof',.19,.70,.93,-.26),L(.22,'hoof',.24,.83,1.04,-.07),L(.31,'breath',.44,.61,.82)),
    'hart-paw': cue(.51,L(0,'hoof',.14,.66,1.13),L(.045,'grind',.27,.65,1.52),L(.16,'leaves',.32,.53,1.15)),
    'hart-hoof': cue(.77,L(0,'hoof',.28,1,.84),L(.009,'body',.28,.64,1.35),L(.083,'hoof',.22,.74,1.12),L(.118,'leaves',.41,.47,.87,.14)),
    'hart-burr': cue(.63,L(0,'hoof',.20,.85),L(.018,'twig',.12,.57),L(.055,'leaves',.46,.82,1.02),L(.21,'log',.15,.39,1.53)),
    'hart-call': cue(.65,L(0,'breath',.23,.51),L(.056,'bugle',.72,1),L(.50,'leaves',.25,.20)),
    'hart-leap': cue(.65,L(0,'hoof',.16,.79,1.15),L(.035,'leaves',.35,.60),L(.065,'rush',.45,.95,1.14),L(.11,'breath',.24,.52)),
    'hart-twang': cue(.59,L(0,'twig',.08,.57,1.35),L(.009,'vine',.49,1,1.16),L(.048,'leaves',.23,.29)),
    'hart-catch': cue(.79,L(0,'vine',.41,.91,.76),L(.038,'groan',.35,.78,.89),L(.083,'log',.33,.88,.83),L(.13,'breath',.42,.63),L(.21,'leaves',.38,.48)),
    'hart-open': cue(.43,L(0,'groan',.26,.56,1.47),L(.053,'vine',.34,.54,1.72),L(.12,'breath',.28,.47)),
    'hart-split': cue(.66,L(0,'twig',.14,1,.84),L(.012,'log',.21,.69,1.27),L(.04,'splinters',.24,.59)),
    'hart-release': cue(.82,L(0,'vine',.39,.85,.76),L(.044,'splinters',.43,.83),L(.13,'bugle',.57,.62,.78),L(.33,'body',.43,.86,.87),L(.39,'leaves',.63,.74,.82)),
    # Older saves can contain the walking tree's full six-attack repertoire.
    'sweep-wind': cue(.54,L(0,'groan',.48,.92,.82),L(.09,'leaves',.4,.52)),
    'sweep-strike': cue(.73,L(0,'swish',.33,.96,.88),L(.12,'log',.33,.70),L(.17,'leaves',.38,.47)),
    'lash-wind': cue(.54,L(0,'vine',.22,.67,1.43),L(.06,'groan',.31,.69,1.68)),
    'lash-strike': cue(.66,L(0,'swish',.16,.87,1.42),L(.059,'twig',.14,1,1.68),L(.076,'vine',.22,.50,1.7)),
    'roots-wind': cue(.56,L(0,'body',.3,.49,.86),L(.03,'grind',.48,.68,.67),L(.17,'groan',.37,.85,.66)),
    'roots-strike': cue(.73,L(0,'log',.30,.87,.79),L(.035,'splinters',.5,.90),L(.09,'scree',.34,.52,.79)),
    'slam-wind': cue(.55,L(0,'groan',.65,.91,.68),L(.20,'breath',.41,.52,.72)),
    'slam-strike': cue(.80,L(0,'body',.48,1,.84),L(.012,'log',.45,1,.75),L(.084,'rockfall',.42,.60),L(.21,'splinters',.39,.59)),
    'canopy-wind': cue(.55,L(0,'leaves',.53,.84,1.3,-.18),L(.13,'groan',.44,.62,1.3,.16)),
    'canopy-strike': cue(.70,L(0,'swish',.33,.67),L(.08,'twig',.21,.87),L(.19,'splinters',.48,.88,1.13,.13),L(.31,'hoof',.22,.54,.58)),
    'advance-wind': cue(.51,L(0,'log',.21,.71,.72),L(.09,'grind',.27,.71,.91)),
    'advance-strike': cue(.64,L(0,'hoof',.27,.86,.72),L(.064,'body',.24,.79,1.13),L(.12,'leaves',.20,.39)),
    'step': cue(.43,L(0,'log',.23,.78,.67),L(.012,'leaves',.22,.67,.8)),
    'bark': cue(.63,L(0,'twig',.13,1,.79),L(.018,'splinters',.23,.79),L(.035,'log',.20,.70,1.38)),
    'stagger': cue(.68,L(0,'log',.32,.93,.8),L(.079,'groan',.48,.81,.73),L(.22,'leaves',.40,.52)),
    'phase': cue(.69,L(0,'groan',.70,1,.68),L(.09,'vine',.45,.61,.69),L(.27,'log',.37,.75,.78),L(.42,'leaves',.40,.54)),
    'fall': cue(.82,L(0,'groan',.45,.91,.64),L(.13,'splinters',.44,.81),L(.29,'log',.53,1,.61),L(.32,'body',.50,.94,.77),L(.43,'leaves',.54,.71,.81)),
}
STONE = {
    'arrive': cue(.58,L(0,'slab',.43,.86,.85),L(.09,'scree',.52,.75),L(.32,'slab',.29,.66,1.13)),
    'grind': cue(.63,L(0,'grind',.60,1,.79),L(.045,'scree',.46,.51),L(.28,'slab',.31,.42,.94)),
    'knock': cue(.62,L(0,'shale',.22,1,1.16),L(.136,'shale',.24,.84,.86),L(.167,'pebble',.17,.34,1.22)),
    'heave': cue(.78,L(0,'slab',.38,.97,.87),L(.018,'body',.40,.82),L(.073,'rockfall',.49,.87,1.19),L(.19,'scree',.41,.62)),
    'swing': cue(.69,L(0,'grind',.16,.47,1.12),L(.014,'rush',.33,.97,.88),L(.16,'shale',.26,.82,.76),L(.197,'scree',.31,.45)),
    'open': cue(.45,L(0,'shale',.15,.71,1.39),L(.058,'pebble',.16,.57,1.31),L(.14,'scree',.20,.48)),
    'crack': cue(.68,L(0,'shale',.24,.91,1.34),L(.014,'twig',.09,.52,1.13),L(.045,'scree',.31,.73)),
    'fracture': cue(.73,L(0,'shale',.32,.96,.77),L(.034,'grind',.31,.75,.66),L(.18,'rockfall',.40,.73,1.3),L(.30,'scree',.31,.71)),
    'break': cue(.82,L(0,'shale',.32,.98,.76),L(.07,'grind',.36,.68,.64),L(.23,'slab',.51,1,.70),L(.34,'rockfall',.55,.96,.82),L(.59,'scree',.45,.63)),
}
FROST = {
    'arrive': cue(.54,L(0,'iceSong',.44,.81,.74),L(.12,'snow',.63,.58,.84),L(.26,'flake',.30,.43,1.05)),
    'rake': cue(.63,L(0,'iceSong',.46,.87,.76),L(.04,'grind',.29,.52,1.83),L(.19,'shards',.31,.49,.74)),
    'halo': cue(.61,L(0,'flake',.27,.64,1.28),L(.061,'ice',.44,.61,1.71),L(.12,'snow',.46,.79,1.28),L(.20,'flake',.28,.47,1.6)),
    'cast': cue(.67,L(0,'ice',.24,.70,1.15),L(.019,'snow',.32,.92),L(.09,'shards',.30,.58,1.08)),
    'turn': cue(.62,L(0,'flake',.24,.82,1.44),L(.038,'iceSong',.31,.86,1.48),L(.11,'snow',.19,.43)),
    'open': cue(.47,L(0,'ice',.38,.75,.98),L(.085,'shards',.35,.56,1.29)),
    'crack': cue(.69,L(0,'iceSong',.30,.94,1.20),L(.012,'ice',.29,.95,.91),L(.076,'shards',.33,.73)),
    'fracture': cue(.72,L(0,'iceSong',.43,.91,.7),L(.099,'ice',.35,.68,.73),L(.17,'shards',.53,.94,.84)),
    'break': cue(.81,L(0,'ice',.41,.91,.68),L(.025,'iceSong',.52,.89,.68),L(.14,'body',.48,.63,1.05),L(.23,'shards',.65,.98,.88),L(.52,'snow',.42,.47)),
}
BROOD = {
    'arrive': cue(.55,L(0,'skitter',.58,.89,.84,-.19),L(.12,'silk',.37,.39,.73,.22),L(.33,'breath',.28,.49,.80)),
    'stalk': cue(.41,L(0,'skitter',.39,.90,1.16),L(.118,'shell',.14,.44,.91)),
    'pluck': cue(.63,L(0,'silk',.41,1,1.05),L(.098,'silk',.37,.66,1.49),L(.21,'talon',.12,.36)),
    'rush': cue(.66,L(0,'silk',.17,.55,.75),L(.02,'swish',.29,.94,.87),L(.095,'skitter',.17,.48,1.26)),
    'land': cue(.76,L(0,'body',.27,.89,1.31),L(.009,'shell',.22,.85,.85),L(.037,'skitter',.36,.86,.92)),
    'snap': cue(.66,L(0,'talon',.095,.70,1.46),L(.008,'silk',.21,.96,1.94),L(.047,'silk',.31,.63,.66)),
    'crack': cue(.67,L(0,'shell',.19,1,.83),L(.029,'talon',.15,.57,1.18),L(.050,'splinters',.24,.49,1.42)),
    'pod': cue(.64,L(0,'shell',.17,.85,1.35),L(.025,'bubbles',.23,.51,1.71),L(.066,'skitter',.22,.69,1.48)),
    'molt': cue(.70,L(0,'groan',.31,.63,1.88),L(.04,'shell',.29,.75,.78),L(.12,'skitter',.44,.76,1.19),L(.28,'silk',.38,.61,.71)),
    'fall': cue(.80,L(0,'silk',.24,.85,.67),L(.038,'shell',.29,.78,.65),L(.15,'body',.37,.92,.90),L(.20,'skitter',.57,.80,.81),L(.39,'silk',.47,.55,.57)),
}
PRISM = {
    'arrive': cue(.51,L(0,'quartz',.42,.68,.84,-.23),L(.116,'lens',.47,.66,1.17,.20),L(.23,'quartz',.41,.51,1.31)),
    'lower': cue(.59,L(0,'quartz',.35,.82,1.09),L(.108,'quartz',.37,.82,.73),L(.15,'grind',.16,.26,1.5)),
    'lift': cue(.59,L(0,'quartz',.35,.81,.86),L(.094,'lens',.38,.81,1.27),L(.18,'flake',.18,.33,1.45)),
    'beam': cue(.69,L(0,'lens',.14,.69,1.45),L(.007,'beam',.128,1,1.28),L(.071,'quartz',.17,.38,1.62)),
    'chime': cue(.48,L(0,'lens',.37,.85,1.06),L(.062,'quartz',.34,.43,1.58)),
    'turn': cue(.59,L(0,'pin',.13,.57,1.59),L(.021,'grind',.16,.44,1.87),L(.076,'lens',.33,.82,.91)),
    'bank': cue(.63,L(0,'quartz',.24,.76,.97,-.23),L(.091,'lens',.30,.78,1.03,.28),L(.16,'beam',.24,.57,.94)),
    'release': cue(.55,L(0,'lens',.28,.72,1.18),L(.069,'quartz',.41,.82,.66),L(.17,'glassRain',.27,.37,1.1)),
    'crack': cue(.67,L(0,'quartz',.27,.98,.79),L(.018,'flake',.14,.74,1.43),L(.065,'glassRain',.35,.69,1.22)),
    'break': cue(.80,L(0,'lens',.33,.87,.79),L(.024,'quartz',.50,.92,.66),L(.119,'glassRain',.63,.94,.97),L(.40,'glassRain',.48,.62,.76,.24)),
}
CINDER = {
    'arrive': cue(.53,L(0,'grate',.27,.70,.80),L(.042,'flame',.55,.85,.89),L(.15,'coals',.42,.60,.73)),
    'bell': cue(.62,L(0,'brass',.51,1,1.19),L(.105,'brass',.28,.29,1.17),L(.17,'coals',.25,.32)),
    'cast': cue(.64,L(0,'grate',.15,.65,1.5),L(.012,'flame',.29,.81),L(.043,'swish',.29,.64,.83),L(.13,'coals',.22,.45,1.39)),
    'catch': cue(.57,L(0,'grate',.23,.84,1.24),L(.032,'coals',.28,.90,.93),L(.071,'flame',.19,.45)),
    'relay': cue(.59,L(0,'grate',.20,.92,1.63),L(.026,'coals',.23,.70,1.36),L(.096,'swish',.19,.49,.84)),
    'vent': cue(.77,L(0,'grate',.31,.79,.82),L(.017,'body',.32,.73,1.08),L(.036,'flame',.52,1.06),L(.12,'sizzle',.39,.64),L(.27,'coals',.38,.55)),
    'quench': cue(.69,L(0,'steam',.47,1.07),L(.012,'grate',.21,.45,1.43),L(.094,'bubbles',.37,.69,1.63)),
    'open': cue(.44,L(0,'grate',.24,.72,1.05),L(.056,'flame',.32,.53),L(.15,'coals',.19,.39)),
    'break': cue(.67,L(0,'grate',.25,.92,.84),L(.015,'shale',.16,.53,1.52),L(.053,'coals',.36,.80,1.13)),
    'fall': cue(.79,L(0,'grate',.37,.96,.77),L(.09,'brass',.38,.56,.73),L(.19,'body',.38,.73,.92),L(.24,'coals',.59,.82,.88),L(.37,'steam',.57,.61)),
}
BASALT = {
    'arrive': cue(.59,L(0,'bubbles',.52,.70,.78),L(.04,'basalt',.46,.78,.80),L(.22,'flame',.42,.49)),
    'wind': cue(.64,L(0,'grind',.68,.81,.69),L(.057,'bubbles',.65,.79,.72),L(.21,'basalt',.41,.46,1.10)),
    'break': cue(.78,L(0,'basalt',.54,1.06,.81),L(.018,'body',.40,.72,.78),L(.061,'rockfall',.46,.86,.87),L(.16,'bubbles',.52,.66),L(.24,'steam',.34,.44)),
    'plant': cue(.73,L(0,'basalt',.43,1,.94),L(.043,'pin',.27,.53,.83),L(.099,'grind',.30,.68,.77)),
    'aftershock': cue(.65,L(0,'basalt',.30,.83,.86),L(.071,'basalt',.31,.79,1.32),L(.10,'bubbles',.37,.69,1.14)),
    'board': cue(.46,L(0,'hoof',.14,.77,1.53),L(.01,'basalt',.22,.63,1.43),L(.055,'scree',.16,.45)),
    'knock': cue(.62,L(0,'pin',.26,.93),L(.028,'basalt',.32,.73,1.28),L(.092,'pebble',.16,.41)),
    'keystone': cue(.74,L(0,'pin',.35,1,.80),L(.025,'basalt',.4,.88,.78),L(.08,'scree',.39,.85,.81),L(.16,'bubbles',.35,.34)),
    'rescue': cue(.59,L(0,'bubbles',.36,.88,1.13),L(.025,'steam',.27,.75),L(.112,'basalt',.24,.53,1.22)),
    'fall': cue(.84,L(0,'basalt',.55,1,.68),L(.057,'grind',.50,.60,.70),L(.20,'rockfall',.65,.97,.72),L(.36,'bubbles',.65,.85,.73),L(.49,'steam',.61,.81)),
}
GATE = {
    'bell': cue(.65,L(0,'toll',.81,1,.95),L(.076,'link',.22,.29,1.03)),
    'lure': cue(.61,L(0,'brass',.54,.91,1.43),L(.027,'pin',.20,.47,1.08),L(.14,'brass',.42,.28,1.42)),
    'unlock': cue(.62,L(0,'link',.13,.75,1.23),L(.046,'grate',.22,.83,.95),L(.105,'links',.24,.75,1.16)),
    'chain': cue(.64,L(0,'links',.62,1,.83),L(.025,'grind',.53,.61,.85),L(.34,'grate',.25,.55,.74)),
    'hoist': cue(.66,L(0,'grate',.20,.65,1.09),L(.031,'links',.55,1,1.38),L(.16,'grind',.34,.51,1.33),L(.32,'link',.23,.69,1.48)),
    'swing': cue(.72,L(0,'link',.21,.58,.85),L(.026,'swish',.32,1,.86),L(.17,'shield',.31,.68,1.22)),
    'charge': cue(.71,L(0,'shield',.25,.77,.86),L(.04,'rush',.36,.90,.82),L(.12,'links',.26,.71,.82)),
    'close': cue(.80,L(0,'links',.27,.80,.83),L(.151,'grate',.40,1,.65),L(.165,'body',.43,.88,.86),L(.22,'shield',.48,.67,.81)),
    'plant': cue(.61,L(0,'shield',.31,.81,.90),L(.008,'hoof',.18,.72,.72),L(.061,'link',.17,.48,.86)),
    'crash': cue(.80,L(0,'shield',.52,1,.77),L(.009,'log',.34,.83,.83),L(.049,'links',.38,.79),L(.126,'splinters',.32,.63)),
    'shatter': cue(.71,L(0,'lens',.26,.81,.86),L(.018,'glassRain',.37,.91),L(.083,'link',.22,.63,.77)),
    'release': cue(.83,L(0,'glassRain',.43,.80),L(.038,'shield',.49,.95,.66),L(.14,'links',.52,.85,.75),L(.33,'toll',.77,.85,1.20),L(.48,'breath',.58,.49,1.31)),
}

# Predelay, reflection spacing and decay distinguish the open grove, ridge and
# tundra from the enclosed cave, gallery, stove and final vaulted gatehouse.
BANKS = {
    'forest': ('',FOREST, (.031,.047,.12,.11)),
    'foothills': ('stone-',STONE, (.052,.084,.23,.16)),
    'tundra': ('frost-',FROST, (.044,.107,.26,.15)),
    'caves': ('brood-',BROOD, (.034,.079,.34,.31)),
    'crystals': ('prism-',PRISM, (.026,.061,.25,.24)),
    'ashlands': ('cinder-',CINDER, (.014,.038,.16,.14)),
    'lava': ('basalt-',BASALT, (.064,.103,.28,.18)),
    'finalRealm': ('gate-',GATE, (.041,.083,.37,.29)),
}
WARNINGS = {'wind','rake','halo','chain','hoist','aftershock','lift','lower','grind','knock','bell','pluck','hart-call','hart-paw'}
ENDS = {'hart-release','fall','prism-break','stone-break','frost-break','gate-release'}


def perform(name, take, layers, level, room, ms):
    rng = np.random.default_rng(zlib.crc32((name+str(take)).encode()))
    materials = Materials(rng)
    direct = np.zeros((round(ms*RATE/1000),2))
    for at, material, length, gain, pitch, pos in layers:
        onset = max(0,at*rng.uniform(.92,1.08))
        i = round(onset*RATE)
        wave = materials.render(material,length*rng.uniform(.95,1.04),pitch*rng.uniform(.958,1.044))
        pan = np.clip(pos+rng.uniform(-.068,.068),-.8,.8)
        stereo = np.array([np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)])
        n = min(len(wave),len(direct)-i)
        direct[i:i+n] += wave[:n,None]*stereo*gain*rng.uniform(.92,1.07)
    signal_out = direct.copy()
    mono = direct.mean(axis=1)
    predelay, spacing, decay, mix = room
    for channel in range(2):
        # Early returns retain the contact; the late field loses its highs.
        ir_time = np.arange(round(decay*RATE))/RATE
        ir = rng.normal(size=len(ir_time))*np.exp(-ir_time/(decay*.20))
        ir = band(ir, 180, 3600+channel*510)
        ir *= mix*.51/max(np.linalg.norm(ir),1)
        for order in range(3):
            idx = round(RATE*(predelay*(1+.22*channel)+order*spacing))
            if idx<len(ir):
                ir[idx] += mix*(.66**order)
        ir[:round(RATE*predelay*.62)] = 0
        signal_out[:,channel] += signal.fftconvolve(mono,ir)[:len(mono)]
    signal_out = signal.sosfilt(signal.butter(2,39,fs=RATE,btype='highpass',output='sos'), signal_out, axis=0)
    energy = signal.fftconvolve(signal_out.mean(axis=1)**2,np.ones(960)/960,'same').max()
    scale = level/max(np.sqrt(energy)*2.95, np.abs(signal_out).max(), 1e-8)
    signal_out *= scale
    signal_out[-640:] *= np.linspace(1,0,640)[:,None]
    return signal_out.astype(np.float32)


def onset_clip(take):
    # The true onset also lives in the small index. A cold rematch or network
    # failure still sounds on the event frame; no late warning is ever replayed.
    mono = take[:round(RATE*.22)].mean(axis=1)
    head = signal.resample_poly(mono, 1, 4)
    head[-96:] *= np.linspace(1,0,96)
    code = np.sign(head)*np.log1p(255*np.abs(head))/np.log(256)
    return base64.b64encode(np.rint(code*127).astype('int8').tobytes()).decode()


def render_bank(chapter, prefix, sheet, room):
    pieces, cues = [], {}
    cursor = 0
    for key,(level,layers) in sheet.items():
        name = prefix+key
        duration = int(np.ceil((max(a+length for a,_,length,*_ in layers)+room[2]+.07)*1000))
        count = 3 if key in ('board','hart-hoof','hart-split','pluck','knock','crack','skitter','bell','step') else 2
        priority = 3 if key in WARNINGS or key.endswith('-wind') or name in ENDS or key=='fall' else (1 if level<.5 else 2)
        entry = {'at':cursor,'ms':duration,'takes':count,'priority':priority}
        for take in range(count):
            wave = perform(name,take,layers,level,room,duration)
            if not np.isfinite(wave).all():
                raise ValueError('Non-finite render: '+name)
            if take==0:
                entry['head'] = onset_clip(wave)
            pieces.extend([wave,np.zeros((GAP_MS*RATE//1000,2),np.float32)])
            cursor += duration+GAP_MS
        cues[name] = entry
    path = OUT/(chapter+'.mp3')
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','f32le','-ar',str(RATE),'-ac','2',
                    '-i','pipe:0','-map_metadata','-1','-codec:a','libmp3lame','-b:a','96k','-write_xing','1',
                    '-fflags','+bitexact',str(path)],input=np.concatenate(pieces).astype('<f4').tobytes(),check=True)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()[:12]
    print(f'{chapter:10} {len(sheet):2} cues, {cursor/1000:5.1f}s, {path.stat().st_size//1024:3} KiB',flush=True)
    return {'file':chapter+'.mp3?v='+digest, 'cues':cues}


if __name__=='__main__':
    OUT.mkdir(parents=True,exist_ok=True)
    banks = {chapter:render_bank(chapter,*data) for chapter,data in BANKS.items()}
    with (OUT/'index.js').open('w') as f:
        f.write('// Generated by scripts/render-boss-foley.py. Entries use milliseconds.\n')
        f.write('window.GRIM_BOSS_BANKS = '+json.dumps({'gap':GAP_MS,'headRate':8000,'banks':banks},indent=2)+';\n')
