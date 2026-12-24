"""Pack rendered frames for the Herdr mod: animated WebP people, WebP map and props, and art.js with sizes."""
import json, re, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
raw, mod, what = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3].split(',')
art = mod / 'art'; art.mkdir(exist_ok=True)
SPEED = {'walk': 95, 'idle': 260, 'work': 120, 'wave': 110, 'sleep': 520, 'fire': 110}
def pack(name, frames, kind):
    ims = [Image.open(f).convert('RGBA') for f in frames]
    ims[0].save(art / f'{name}.webp', save_all=True, append_images=ims[1:], duration=SPEED[kind], loop=0, quality=86, alpha_quality=95, method=3, minimize_size=False)
groups = {}
for f in raw.glob('*_*.png'):
    n, i = f.stem.rsplit('_', 1); groups.setdefault(n, []).append((int(i), f))
jobs = [(n, [f for _, f in sorted(v)], re.sub(r'\d+$', '', n.split('.')[-1])) for n, v in groups.items()]
with ThreadPoolExecutor(8) as ex:
    list(ex.map(lambda j: pack(*j), jobs))
    list(ex.map(lambda f: Image.open(f).save(art / f'{f.stem}.webp', quality=90, alpha_quality=96, method=4), [f for f in raw.glob('*.png') if '_' not in f.stem]))
if 'map' in what:
    props = json.loads((raw / 'props.json').read_text())['props']
    (mod / 'art.js').write_text('// Written by app/bake.mjs. Do not edit.\nexport const PROPS = ' + json.dumps(props) + ';\n', encoding='utf-8')
total = sum(f.stat().st_size for f in art.glob('*.webp'))
print(f'packed {len(jobs)} animations; art folder {total/1e6:.1f} MB')
