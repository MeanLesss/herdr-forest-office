"""Compose a still of the map with front pieces and a few people, to judge the art without Herdr.
usage: python preview.py <out.png>"""
import json,sys,re,tempfile
from pathlib import Path
from PIL import Image
mod=Path(__file__).resolve().parent.parent; raw=Path(tempfile.gettempdir())/'forest-bake'; art=mod/'art'
props=json.loads(re.search(r'\[.*\]',(mod/'art.js').read_text(encoding='utf-8')).group(0))
m=Image.open(art/'map.webp').convert('RGBA').resize((2400,1440)); cx,cy=1200,720
import math
S=math.sin(math.radians(40))
items=[(p['v'],art/(p['name']+'.webp'),p['x'],p['y'],p['w'],p['h']) for p in props]
def who(id,kind,u,v): items.append((v,art/f'{id}.{kind}.webp',u*36-52,v*S*36-104,104,128))
ids=sorted({f.name.split('.')[0] for f in art.glob('*.face.webp')})
st=lambda r,c:(-18.4+c*4.75+r*.5,-12.6+r*7-c*.55)
if 'ba' in ids: who('ba','work0',*st(0,0))
if 'eng-manager' in ids: who('eng-manager','walk1',5.6,2.2)
if 'reviewer' in ids: who('reviewer','work0',*st(2,0))
if 'security-engineer' in ids: who('security-engineer','wave0',4.5,12.2)
if '--lineup' in sys.argv:
    for n,id in enumerate(ids): who(id,'walk0' if n%2 else 'idle0',-19+(n%8)*2.9,-9+(n//8)*7+20*0) 
for i,(id,k,u,v) in enumerate([('ba','walk7',14.6,3.2),('reviewer','walk2',8,-9.5),('security-engineer','sleep0',6.3,-11.4),('eng-manager','idle0',17.8,.2)]):
    if id in ids: who(id,k,u,v)
for v,f,x,y,w,h in sorted(items,key=lambda i:i[0]):
    im=Image.open(f).convert('RGBA').resize((int(w),int(h)),Image.LANCZOS); m.alpha_composite(im,(int(cx+x),int(cy+y)))
m.convert('RGB').crop((cx-800,cy-544,cx+800,cy+456)).save(sys.argv[1])
