# Lists wall faces that scene.py's emit() dropped (E/W faces were not split at room boundaries).
import bpy,re,math,json
from mathutils import Vector
S='/tmp/claude-0/s/056346602208/scratchpad/';src=open(S+'tools/scene.py').read().split('\n')
pre='\n'.join(src[135:len(src)]);H=float(re.search(r'\bH=([\d.]+)',open(S+'tools/scene.py').read()).group(1))
i=[k for k,l in enumerate(src) if l.startswith('def wall(')][0];j=[k for k,l in enumerate(src) if l.startswith('emit(AR,wm)')][0]
f0=[k for k,l in enumerate(src) if l.startswith('FC=')][0];fc=src[f0:f0+3];k=1
while True:
    try:compile('\n'.join(src[f0:f0+k]),'x','exec');break
    except SyntaxError:k+=1
fc=src[f0:f0+k]
env=dict(Vector=Vector,math=math,AR=[],H=H,zone=lambda *a:None,at=None);OUT=[]
env['face']=lambda q,m:OUT.append(([tuple(round(v,4) for v in p) for p in q],m,env['CUR'][0]));env['CUR']=['']
env['zone']=lambda k,z:env['CUR'].__setitem__(0,z)
class T:
    def __init__(s,*a):pass
    def __enter__(s):pass
    def __exit__(s,*a):pass
code='\n'.join(l for l in src[i:j] if not l.startswith(('with','    leaf')))
exec('\n'.join(fc)+'\n'+code,env)
env['emit'](env['AR'],env['wm']);old=list(OUT);OUT.clear()
code2=code.replace("ax='EW'.find(k)>=0 and 0 or('UD'.find(k)>=0 and 1 or 2)","ax=0 if k in 'EW' else 1 if k in 'UD' else 2");assert code2!=code
exec('\n'.join(fc)+'\n'+code2,env);env['AR'][:]=env['AR'][:len(env['AR'])];env['AR']=[];exec('\n'.join(fc)+'\n'+code2,env);env['emit'](env['AR'],env['wm']);new=list(OUT)
def rect(q):return[(min(p[k] for p in q),max(p[k] for p in q)) for k in range(3)]
def nrm(q):a,b,c=[Vector(p) for p in q[:3]];return (b-a).cross(c-a).normalized()
O=[(rect(q),nrm(q)) for q,_,_ in old];M=[]
for q,m,z in new:
    r=rect(q);n=nrm(q);c=[(a+b)/2 for a,b in r]
    if not any((n-n2).length<.1 and all(a-1e-3<=v<=b+1e-3 for v,(a,b) in zip(c,r2)) for r2,n2 in O):
        M.append((q,m,z))
json.dump(M,open(S+'missing.json','w'))
for q,m,z in M:print(z,m,[tuple(round(v,2) for v in t) for t in rect(q)],tuple(round(v) for v in nrm(q)))
print(len(old),len(new),len(M))
