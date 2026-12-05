"""Register the painted merchant keys and bake portable RGBA in-betweens.

Requires Pillow and NumPy. The guide coordinates below are on an 810 by
540 contact sheet. Each exposure warps one painting, keeping its ink opaque.
"""
from pathlib import Path
import json
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/cutscenes/wayfarers'
KEYS = ROOT / 'scripts/art/vendor-keys'
CELL = (288, 264)
FOOT = np.array([146, 252])
UNIT = .90
EXPOSURES = 8
COLUMNS = 7

# Foot pivot, face, chin, shoulder, hip, two boots, two hands, detail at the
# front (lamp/hammer/scythe tip), and rear silhouette (wing/coat/blade root).
# The contact pins also drive the moving glints, strike and coin in the game.
PINS = {
    'angel': [
        [(136,232),(122,50),(124,61),(148,77),(136,124),(119,228),(155,227),(93,149),(137,91),(90,184),(180,97)],
        [(402,232),(377,64),(380,75),(405,88),(407,135),(380,228),(428,228),(324,145),(402,96),(310,176),(458,110)],
        [(672,232),(642,51),(645,63),(676,75),(675,130),(635,228),(720,228),(570,77),(679,91),(560,111),(737,101)],
        [(137,520),(126,302),(128,314),(148,335),(132,386),(124,515),(151,515),(46,274),(132,348),(44,309),(249,283)],
        [(399,520),(371,322),(374,334),(406,349),(407,400),(377,516),(424,516),(295,378),(396,362),(294,409),(486,362)],
        [(665,520),(649,315),(650,325),(675,347),(655,395),(629,516),(692,516),(557,344),(663,363),(552,375),(763,357)],
    ],
    'devil': [
        [(134,258),(100,57),(101,68),(146,70),(128,145),(96,249),(172,251),(95,135),(127,135),(63,135),(211,192)],
        [(408,258),(353,70),(354,82),(389,84),(394,142),(353,248),(464,250),(416,102),(399,118),(440,67),(487,198)],
        [(668,258),(681,51),(681,63),(668,77),(646,131),(621,248),(728,251),(690,18),(658,15),(739,23),(737,186)],
        [(147,530),(94,372),(96,385),(143,365),(149,410),(73,522),(236,521),(71,453),(94,446),(28,477),(242,415)],
        [(412,530),(371,325),(374,337),(402,339),(408,396),(353,520),(483,522),(343,349),(355,376),(325,317),(495,439)],
        [(668,530),(655,317),(657,331),(683,347),(680,395),(621,522),(720,522),(585,359),(710,346),(728,307),(757,461)],
    ],
    'reaper': [
        [(132,251),(172,62),(173,76),(129,86),(138,136),(107,244),(169,244),(183,167),(115,164),(38,91),(112,30)],
        [(375,247),(454,132),(454,146),(399,143),(370,184),(318,240),(429,241),(447,227),(400,203),(297,110),(387,65)],
        [(669,196),(716,60),(718,75),(666,71),(654,111),(665,179),(681,171),(790,77),(599,112),(578,70),(652,21)],
        [(143,514),(213,423),(211,436),(154,422),(140,454),(37,505),(173,504),(226,508),(61,431),(87,376),(168,351)],
        [(424,515),(428,307),(430,320),(404,345),(427,394),(379,505),(460,505),(510,344),(370,423),(307,367),(366,293)],
        [(668,515),(722,343),(720,356),(667,355),(668,397),(670,507),(760,452),(692,419),(591,390),(578,348),(637,294)],
    ],
}
# The landing drawing also compresses into the next jump. The forge branches
# from that same crouch into a boot catch instead of repeating the chapel leap.
LINKS = [(0,1),(1,2),(2,3),(3,4),(4,5)]
REAPER_LINKS = [(0,1),(1,2),(2,3),(3,4),(3,1),(1,5)]
CROPS = {
    'angel': [(0,0,261,250),(274,0,517,250),(533,0,810,250),
              (0,252,268,540),(276,254,525,540),(535,254,810,540)],
    'devil': [(0,0,268,269),(277,0,534,269),(548,0,810,269),
              (0,280,269,540),(280,270,532,540),(544,270,810,540)],
    'reaper': [(0,0,266,261),(266,0,506,261),(506,0,810,261),
               (0,270,260,540),(274,270,535,540),(542,270,810,540)],
}

def registered_keys(name):
    source = Image.open(KEYS / (name + '.webp')).convert('RGBA')
    ratio = source.width / 810
    keys, arrays = [], []
    for box, points in zip(CROPS[name], PINS[name]):
        piece = source.crop(tuple(round(v * ratio) for v in box))
        size = tuple(round(v * UNIT / ratio) for v in piece.size)
        dest = FOOT + (np.array(box[:2]) - points[0]) * UNIT
        canvas = Image.new('RGBA', CELL)
        canvas.alpha_composite(piece.resize(size, Image.Resampling.LANCZOS), tuple(np.rint(dest).astype(int)))
        keys.append(canvas)
        arrays.append(FOOT + (np.array(points[1:]) - points[0]) * UNIT)
    return keys, arrays

def inbetween(source, pins, target):
    # Broad overlapping influences move cloth with the limb. Limit the pull of
    # each pin: in a hammer strike the drawings change silhouette altogether.
    # Stretching one silhouette all the way to the next would collapse the arms.
    w,h = CELL
    delta = target-pins
    lengths = np.linalg.norm(delta,axis=1)
    delta *= np.minimum(1,16/np.maximum(lengths,.001))[:,None]
    def field(samples):
        distance = ((samples[:,None,:]-pins[None,:,:])**2).sum(axis=2)
        weights = 1/(1+distance/(22**2))**2
        return (weights @ delta)/(.06+weights.sum(axis=1,keepdims=True))
    xs = np.arange(0,w+1,8)
    ys = np.arange(0,h+1,8)
    grid = np.stack(np.meshgrid(xs,ys),axis=-1)
    sample = grid.reshape(-1,2)
    # Two fixed-point steps approximate the inverse of the smooth forward map.
    inverse = (sample-field(sample-field(sample))).reshape(grid.shape)
    mesh = []
    for j,y in enumerate(ys[:-1]):
        for i,x in enumerate(xs[:-1]):
            quad = inverse[[j,j+1,j+1,j],[i,i,i+1,i+1]]
            mesh.append(((int(x),int(y),int(x+8),int(y+8)),tuple(quad.ravel())))
    return source.transform(CELL,Image.Transform.MESH,mesh,Image.Resampling.BICUBIC),pins+field(pins)

def bake(name):
    keys,pins = registered_keys(name)
    links = REAPER_LINKS if name == 'reaper' else LINKS
    count = len(links) * EXPOSURES
    sheet = Image.new('RGBA',(COLUMNS*CELL[0], ((count+COLUMNS-1)//COLUMNS)*CELL[1]))
    marks = []
    for edge,(a,b) in enumerate(links):
        for step in range(EXPOSURES):
            u = step/(EXPOSURES-1)
            current = a if u < .5 else b
            dst = (1-u)*pins[a] + u*pins[b]
            if step in (0,EXPOSURES-1):
                tile,drawn = keys[current],pins[current]
            else:
                tile,drawn = inbetween(keys[current],pins[current],dst)
            i = edge*EXPOSURES+step
            sheet.paste(tile,(i%COLUMNS*CELL[0],i//COLUMNS*CELL[1]))
            # First point is the animated property contact. For the Reaper,
            # record both the reaching hand and the toe of the forward boot.
            tracked = [6,5] if name=='reaper' else [8]
            marks.append(np.round(((drawn[tracked]-FOOT)/UNIT),1).tolist())
    sheet.save(ART/(name+'.webp'),quality=82,method=6,alpha_quality=93)
    return marks

if __name__ == '__main__':
    layout = {'cell':CELL,'foot':FOOT.tolist(),'unit':UNIT,'exposures':EXPOSURES,
              'marks':{name:bake(name) for name in PINS}}
    (ART/'registration.js').write_text('/* Generated by scripts/paint-vendor-films.py */\nwindow.GRIM_VENDOR_POSES='
                                        +json.dumps(layout,separators=(',',':'))+';\n')
