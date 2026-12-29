"""Regenerate the two small print fonts and PDF metrics from the pinned Inter package.
Release tooling only. Requires fonttools with WOFF2 support. The worker reads the
checked-in TTFs, so neither Python nor system fonts are needed to render.
"""
import hashlib
import json
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parents[1]
package = root / "node_modules/@fontsource-variable/inter"
out = root / "packages/brand/print"
out.mkdir(exist_ok=True)
(out / 'LICENSE.txt').write_bytes((package / 'LICENSE').read_bytes())
metrics = {}
for key, weight, face in [('R', 400, 'Regular'), ('B', 700, 'Bold')]:
    font = TTFont(package / "files/inter-latin-wght-normal.woff2", recalcTimestamp=False)
    font.flavor = None
    instantiateVariableFont(font, {'wght': weight}, inplace=True)
    font['OS/2'].usWeightClass = weight
    font['OS/2'].fsSelection = 32 if weight == 700 else 64
    font['head'].macStyle = int(weight == 700)
    options = subset.Options()
    options.layout_features = []  # identical unkerned PDF and PNG widths
    options.hinting = False
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    small = subset.Subsetter(options)
    small.populate(unicodes=font.getBestCmap().keys())
    small.subset(font)
    name = 'Inter-' + face
    for index, value in [(1, 'Inter'), (2, face), (3, name), (4, 'Inter ' + face), (6, name)]:
        font['name'].setName(value, index, 3, 1, 1033)
    path = out / (key + '.ttf')
    font.save(path)
    f = TTFont(path)
    unit = 1000 / f['head'].unitsPerEm
    def em(v):
        return round(v * unit)
    metrics[key] = dict(name=name, sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
        bbox=[em(getattr(f['head'], k)) for k in ['xMin', 'yMin', 'xMax', 'yMax']],
        ascent=em(f['hhea'].ascent), descent=em(f['hhea'].descent), cap=em(f['OS/2'].sCapHeight),
        glyphs=[[u, f.getGlyphID(g), em(f['hmtx'][g][0])] for u,g in f.getBestCmap().items()])
(out / 'metrics.json').write_text(json.dumps(metrics, separators=(',',':')) + '\n', encoding='utf8')
