# Adds the wall faces listed by miss.py as object lm_patch and bakes its lightmap. uv2.blend -> uv3.blend
import bpy,json,numpy as np
S='/tmp/claude-0/s/056346602208/scratchpad/';bpy.ops.wm.open_mainfile(filepath=S+'uv2.blend');sc=bpy.context.scene
M=json.load(open(S+'missing.json'));v=[];f=[];u=[];l=[];ms=[];mi=[];x=.012;K=.2
for q,m,z in M:
    sgn=-1 if q[1][2]*0+(np.cross(np.subtract(q[1],q[0]),np.subtract(q[2],q[0]))[0])<0 else 1
    i=len(v);v+=[(a,-c,b) for a,b,c in q];f.append((i,i+1,i+2,i+3));ms.append(m) if m not in ms else 0;mi.append(ms.index(m));s=2.4 if m.startswith('tile') else 1
    z0=min(p[2] for p in q);z1=max(p[2] for p in q);u+=[(p[2]/s,p[1]/s) for p in q];l+=[(x+(p[2]-z0)*K,.012+p[1]*K) for p in q];x+=(z1-z0)*K+.02
assert x<1,x
# foundation below the entrance wall
x0,ya,yb,za,zb=6.2,-1.3,0.001,-6.4,.2;q=[(x0,ya,zb),(x0,ya,za),(x0,yb,za),(x0,yb,zb)];i=len(v);v+=[(a,-c,b) for a,b,c in q];f.append((i,i+1,i+2,i+3));ms.append('stucco') if 'stucco' not in ms else 0;mi.append(ms.index('stucco'));u+=[(p[2],p[1]) for p in q];l+=[(.012+(p[2]-za)*.145,.71+(p[1]-ya)*K) for p in q]
me=bpy.data.meshes.new('lm_patch');me.from_pydata(v,[],f)
for m in ms:me.materials.append(bpy.data.materials[m])
for p,i in zip(me.polygons,mi):p.material_index=i
for n,d in(('UVMap',u),('LM',l)):
    a=me.uv_layers.new(name=n)
    for i,c in enumerate(d):a.data[i].uv=c
o=bpy.data.objects.new('lm_patch',me);sc.collection.objects.link(o);bpy.ops.wm.save_as_mainfile(filepath=S+'uv3.blend')
