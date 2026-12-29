import bpy,bmesh,math,random,json,sys,os
from mathutils import Matrix,Vector,noise
T='/tmp/claude-0/s/056346602208/scratchpad/tex/'
R=random.Random(7);pi=math.pi
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
# name:(tex|None,(mu,mv) metres per repeat,color,rough,metal,normal)
M=dict(
 floor=('floor',(3.78,3.78),None,.38,0,None),wall=(None,0,(.60,.57,.515),.9,0,None),ceil=(None,0,(.80,.80,.78),.92,0,None),
 stucco=(None,0,(.80,.80,.77),.92,0,'stucco_n'),grey=(None,0,(.19,.205,.225),.8,0,'stucco_n'),plinth=('plaster',(2,2),None,.8,0,None),skirt=(None,0,(.33,.32,.30),.6,0,None),
 black=(None,0,(.012,.012,.013),.38,.3,None),teak=('teak',(.86,2.4),None,.42,0,None),walnut=('walnut',(1.6,.7),None,.42,0,None),border=('border',(2.2,.22),None,.4,0,None),
 woodfl=('woodfl',(1.9,2.2),None,.5,0,None),conc=('conc',(2.6,1.2),None,.55,0,None),micro=('micro',(1.8,1.8),None,.34,0,None),linen=('linen',(.6,.6),None,.95,0,None),
 white=(None,0,(.84,.84,.83),.75,0,None),bedding=('white',(1.2,1.2),None,.95,0,None),leaf=('leaf',(1.35*2,.72),None,.95,0,None),green=('green',(.42,.42),None,.95,0,None),pilT=('pilT',(.5,.45),None,.7,0,None),pilP=('pilP',(.42,.7),None,.9,0,None),
 cane=('cane',(.12,.12),None,.7,0,None),tambour=('tambour',(.5,.5),None,.6,0,None),oak=('oak',(1.0,.5),None,.55,0,None),gloss=(None,0,(.86,.87,.87),.14,0,None),speck=('speck',(1,1),None,.25,0,None),
 splash=('splash',(1.8,.9),None,.35,0,'splash_n'),steel=(None,0,(.55,.55,.56),.28,1,None),chrome=(None,0,(.8,.8,.82),.08,1,None),ceramic=(None,0,(.86,.86,.85),.08,0,None),cream=(None,0,(.78,.74,.66),.3,0,None),brown=(None,0,(.18,.09,.05),.4,0,None),
 screen=(None,0,(.004,.004,.005),.08,0,None),plastic=(None,0,(.82,.82,.81),.35,0,None),grille=(None,0,(.25,.25,.25),.5,0,None),ac=(None,0,(.84,.85,.85),.3,0,None),
 lam=(None,0,(.50,.37,.30),.6,0,None),rattan=(None,0,(.66,.43,.20),.7,0,None),curtain=('curtain',(.6,.6),None,.95,0,None),sheer=(None,0,(.88,.88,.86),.95,0,None),tileA=('tileA',(2.4,2.4),None,.42,0,None),tileB=('tileB',(2.4,2.4),None,.42,0,None),
 paving=('paving',(4.4,1.24),None,.85,0,None),coping=('coping',(1,1),None,.35,0,'coping_n'),pool=('pool',(1,1),None,.35,0,'pool_n'),stone=('stone',(3.4,1.7),None,.9,0,None),stonewall=('stonewall',(6.45,2.6),None,.95,0,None),
 drive=('drive',(1.6,1.6),None,.85,0,None),grass=('grass',(1.2,1.2),None,1,0,None),gpaver=('gpaver',(.9,1.6),None,.85,0,None),soil=(None,0,(.09,.055,.035),1,0,None),pot=('plaster',(1,1),None,.8,0,None),
 blade=('blade',(1,1),None,.45,0,None),fern=(None,0,(.16,.34,.05),.6,0,None),dkleaf=(None,0,(.045,.13,.03),.5,0,None),vine=(None,0,(.12,.26,.04),.6,0,None),orange=(None,0,(.9,.33,.02),.5,0,None),trunk=(None,0,(.12,.085,.06),.95,0,None),
 artA=('artA',(1,1),None,.8,0,None),artB=('artB',(1,1),None,.8,0,None),matT=('matT',(1,1),None,.85,0,None),matK=('matK',(1,1),None,.85,0,None),rug=('rug',(.3,.3),None,1,0,None),dkrug=(None,0,(.03,.03,.033),1,0,None),
 gold=(None,0,(.75,.48,.14),.22,1,None),lampsh=(None,0,(.42,.43,.46),.9,0,None),lampb=(None,0,(.10,.12,.13),.7,0,None),purple=(None,0,(.17,.07,.33),.8,0,None),book=(None,0,(.23,.50,.55),.5,0,None),roof=(None,0,(.13,.105,.09),.9,0,None),chairp=(None,0,(.09,.10,.11),.5,0,None),frost=(None,0,(.85,.9,.95),.6,0,None),pebble=(None,0,(.5,.49,.46),.8,0,None))
IM={}
def im(n,nc=False):
    if n not in IM: IM[n]=bpy.data.images.load(T+n+'.png'); IM[n].colorspace_settings.name='Non-Color' if nc else 'sRGB'
    return IM[n]
MAT={}
def mat(n):
    if n in MAT:return MAT[n]
    t,_,c,r,me,nm=M[n];m=bpy.data.materials.new(n);m.use_nodes=True;N=m.node_tree;b=N.nodes.get('Principled BSDF')
    b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=me
    if c:b.inputs['Base Color'].default_value=(*c,1)
    uv=N.nodes.new('ShaderNodeUVMap');uv.uv_map='UVMap'
    if t:x=N.nodes.new('ShaderNodeTexImage');x.image=im(t);N.links.new(uv.outputs[0],x.inputs[0]);N.links.new(x.outputs[0],b.inputs['Base Color'])
    if nm:
        x=N.nodes.new('ShaderNodeTexImage');x.image=im(nm,True);q=N.nodes.new('ShaderNodeNormalMap');q.uv_map='UVMap';q.inputs[0].default_value=.6;N.links.new(uv.outputs[0],x.inputs[0]);N.links.new(x.outputs[0],q.inputs[1]);N.links.new(q.outputs[0],b.inputs['Normal'])
    m.use_backface_culling=n not in('sheer','blade','fern','dkleaf','vine','curtain','black','purple','lampsh','cream','frost')
    MAT[n]=m;return m
C={}  # (kind,zone)->bmesh
class Z: cur=('lm','hall');mtx=Matrix()
def bm():
    if Z.cur not in C:
        b=bmesh.new();b.loops.layers.uv.new('UVMap');C[Z.cur]=(b,[])
    return C[Z.cur]
def V(x,y,z):return Vector((x,-z,y))
def P(x,y,z):p=Z.mtx@Vector((x,y,z));return V(*p)
def face(pts,m,uvs=None,smooth=False):
    b,ms=bm();
    if m not in ms:ms.append(m)
    vs=[b.verts.new(P(*p)) for p in pts]
    try:f=b.faces.new(vs)
    except ValueError:return
    f.material_index=ms.index(m);f.smooth=smooth;put(f,m,uvs,pts);return f
def put(f,m,uvs,pts):
    L=f.loops.layers.uv.active if 0 else bm()[0].loops.layers.uv.active;s=M[m][1] or (1,1)
    if uvs is None:
        a=Vector(pts[1])-Vector(pts[0]);c=Vector(pts[2])-Vector(pts[0]);n=a.cross(c);ax=max(range(3),key=lambda i:abs(n[i]))
        w=[p if Z.local else tuple(Z.mtx@Vector(p)) for p in pts]
        uvs=[((p[2],p[1]) if ax==0 else (p[0],p[2]) if ax==1 else (p[0],p[1])) for p in w];uvs=[(u/s[0],v/s[1]) for u,v in uvs]
    for l,u in zip(f.loops,uvs):l[L].uv=u
Z.local=False
def grid(fn,nu,nv,m,smooth=True,uv=None,cu=False,cv=False):
    b,ms=bm()
    if m not in ms:ms.append(m)
    mi=ms.index(m);L=b.loops.layers.uv.active;s=M[m][1] or(1,1)
    vv=[[b.verts.new(P(*fn(i/nu,j/nv))) for i in range(nu+(0 if cu else 1))] for j in range(nv+(0 if cv else 1))]
    for j in range(nv):
        for i in range(nu):
            q=[vv[j][i],vv[j][(i+1)%len(vv[j])],vv[(j+1)%len(vv)][(i+1)%len(vv[j])],vv[(j+1)%len(vv)][i]]
            if len(set(q))<4:continue
            f=b.faces.new(q);f.material_index=mi;f.smooth=smooth
            for l,(a,c) in zip(f.loops,((i,j),(i+1,j),(i+1,j+1),(i,j+1))):l[L].uv=(uv(a/nu,c/nv) if uv else (a/nu,c/nv))
FC=dict(E=lambda a:[(a[1],a[2],a[5]),(a[1],a[2],a[4]),(a[1],a[3],a[4]),(a[1],a[3],a[5])],W=lambda a:[(a[0],a[2],a[4]),(a[0],a[2],a[5]),(a[0],a[3],a[5]),(a[0],a[3],a[4])],
 U=lambda a:[(a[0],a[3],a[5]),(a[1],a[3],a[5]),(a[1],a[3],a[4]),(a[0],a[3],a[4])],D=lambda a:[(a[0],a[2],a[4]),(a[1],a[2],a[4]),(a[1],a[2],a[5]),(a[0],a[2],a[5])],
 S=lambda a:[(a[0],a[2],a[5]),(a[1],a[2],a[5]),(a[1],a[3],a[5]),(a[0],a[3],a[5])],N=lambda a:[(a[1],a[2],a[4]),(a[0],a[2],a[4]),(a[0],a[3],a[4]),(a[1],a[3],a[4])])
def box(x0,x1,y0,y1,z0,z1,m,skip='',bev=0,faces=None):
    a=(min(x0,x1),max(x0,x1),min(y0,y1),max(y0,y1),min(z0,z1),max(z0,z1))
    if bev:return rbox(a,m,bev)
    for k,f in FC.items():
        if k in skip:continue
        face(f(a),(faces or{}).get(k,m))
def rbox(a,m,r,seg=2):
    # rounded box from superquad-ish grid per face
    cx,cy,cz=[(a[i]+a[i+1])/2 for i in(0,2,4)];h=[(a[i+1]-a[i])/2 for i in(0,2,4)];r=min(r,*[q*.98 for q in h]);s=M[m][1] or(1,1)
    def cl(h_):return [-h_]+[-h_+r*(1-math.cos(pi/2*k/seg)) if 0 else -h_+r*k/seg for k in range(1,seg+1)]+[h_-r*k/seg for k in range(seg,0,-1)]+[h_]
    b,ms=bm()
    if m not in ms:ms.append(m)
    L=b.loops.layers.uv.active
    for ax in range(3):
        o=[i for i in range(3) if i!=ax];A=cl(h[o[0]]);B=cl(h[o[1]])
        for sg in(-1,1):
            g=[]
            for q in B:
                row=[]
                for p in A:
                    v=[0,0,0];v[ax]=sg*h[ax];v[o[0]]=p;v[o[1]]=q;c=[max(-h[i]+r,min(h[i]-r,v[i])) for i in range(3)];d=Vector([v[i]-c[i] for i in range(3)]);
                    if d.length>1e-9:d=d.normalized()*r
                    w=(c[0]+d.x+cx,c[1]+d.y+cy,c[2]+d.z+cz);row.append((b.verts.new(P(*w)),w))
                g.append(row)
            for j in range(len(B)-1):
                for i in range(len(A)-1):
                    q=[g[j][i],g[j][i+1],g[j+1][i+1],g[j+1][i]]
                    fl=(sg>0)==(ax!=1)
                    if not fl:q=q[::-1]
                    f=b.faces.new([t[0] for t in q]);f.smooth=True;f.material_index=ms.index(m)
                    for l,t in zip(f.loops,q):
                        w=t[1] if Z.local else tuple(Z.mtx@Vector(t[1]));uv=(w[2],w[1]) if ax==0 else (w[0],w[2]) if ax==1 else (w[0],w[1]);l[L].uv=(uv[0]/s[0],uv[1]/s[1])
def lathe(x,y,z,prof,m,n=24,cap=True):
    s=M[m][1] or(1,1);grid(lambda u,v:(x+pr(prof,v)[0]*math.cos(-2*pi*u),y+pr(prof,v)[1],z+pr(prof,v)[0]*math.sin(-2*pi*u)),n,len(prof)-1,m,cu=True)
def pr(p,v):i=min(int(round(v*(len(p)-1))),len(p)-1);return p[i]
def cyl(x,y0,y1,z,r,m,n=16,r1=None):
    r1=r if r1 is None else r1;lathe(x,0,z,[(0.0001,y0),(r,y0),(r,y0+1e-4),(r1,y1-1e-4),(r1,y1),(0.0001,y1)],m,n)
def tube(pts,r,m,n=8,flat=1.0,r2=None):
    pts=[Vector(p) for p in pts];N=len(pts)
    def fr(j):
        t=(pts[min(j+1,N-1)]-pts[max(j-1,0)]).normalized();up=Vector((0,1,0)) if abs(t.y)<.95 else Vector((1,0,0));a=t.cross(up).normalized();return a,a.cross(t).normalized()
    F=[fr(j) for j in range(N)]
    def fn(u,v):
        j=int(round(v*(N-1)));a,b=F[j];rr=r if r2 is None else r+(r2-r)*v;q=-2*pi*u;return tuple(pts[j]+a*math.cos(q)*rr+b*math.sin(q)*rr*flat)
    grid(fn,n,N-1,m,cu=True,uv=lambda u,v:(v*2,u*.3))
def at(x,y,z,ry=0,rx=0,rz=0):return Matrix.Translation((x,y,z))@Matrix.Rotation(ry,4,'Y')@Matrix.Rotation(rx,4,'X')@Matrix.Rotation(rz,4,'Z')
class tf:
    def __init__(s,m,local=True):s.m=m;s.l=local
    def __enter__(s):s.o=(Z.mtx,Z.local);Z.mtx=Z.mtx@s.m;Z.local=s.l
    def __exit__(s,*a):Z.mtx,Z.local=s.o
def pillow(w,h,t,m,k=.35,n=14):
    def f(sg):
        def g(u,v):
            a,b=u*2-1,v*2-1;e=(max(0,1-abs(a)**2.4)*max(0,1-abs(b)**2.4))**.5;s=1-.07*(1-abs(a)**2)*0;pin=1-.09*(1-b*b) ;pin2=1-.09*(1-a*a)
            wr=.006*noise.noise(Vector((a*3,b*3,sg)));return (a*w/2*(pin if abs(a)>.0 else 1),b*h/2*pin2,sg*(t/2*e**.85+wr*e))
        return g
    s=M[m][1] or(1,1);uv=lambda u,v:(u*w/s[0],v*h/s[1])
    grid(f(1),n,n,m,uv=uv);grid(lambda u,v:f(-1)(1-u,v),n,n,m,uv=uv)
def zone(k,z):Z.cur=(k,z)
# ---------- ARCHITECTURE ----------
H=3.25;AR=[]   # wall boxes
def wall(x0,x1,z0,z1,y0=0,y1=H,op=(),mt=None):
    alongx=(x1-x0)>(z1-z0);a0,a1=(x0,x1) if alongx else(z0,z1)
    cu=sorted({a0,a1,*[max(a0,min(a1,q)) for o in op for q in o[:2]]})
    for p,q in zip(cu,cu[1:]):
        if q-p<1e-4:continue
        ys=[(y0,y1)]
        for o in op:
            if o[0]<=p+1e-5 and o[1]>=q-1e-5:
                ys=[r for t in ys for r in((t[0],min(t[1],o[2])),(max(t[0],o[3]),t[1])) if r[1]-r[0]>1e-4]
        for r in ys:AR.append((p,q,*r,z0,z1) if alongx else(x0,x1,*r,p,q))
SL=(.28,5.57);
wall(-.15,6.2,-4.52,-4.32,op=[(.65,1.53,.05,2.52),(3.76,5.5,.225,2.55)])
wall(6.02,6.2,-4.32,.2,op=[(-4.02,-2.815,1.63,2.52),(-1.31,-.16,0,2.42)])
wall(-.15,6.02,0,.2,op=[(*SL,0,2.555)])
wall(-.15,0,-4.32,-1.31);wall(-.15,0,-1.31,0,2.56,H)
wall(6.02,6.2,.2,3.55,-1.2,6.6)
wall(-2.53,-.15,.2,.35);wall(-.15,0,.2,2.4,-.4,H)
wall(-2.68,-2.53,-5.38,3.4,op=[(-.86,.17,0,2.18),(.37,1.2,0,2.18),(-2.23,-1.37,0,2.18),(-4.58,-3.76,0,2.18)])
wall(-6.43,-2.68,-1.13,-.98);wall(-2.53,0,2.25,2.4,-.4,H,op=[(-1.15,-.45,1.72,2.5)]);wall(-6.43,-2.53,3.25,3.4,-.4)
wall(-6.43,-6.28,-.98,3.25,op=[(-.55,1.85,0,2.5)]);AR.append((-6.93,-6.28,0,H,-1.35,-1.13));wall(-6.93,-6.78,-5.38,-1.35,op=[(-3.75,-2.05,0,2.5)])
wall(-6.93,-.15,-5.38,-5.23);wall(-2.53,-.15,-3.1,-2.95);wall(-.3,-.15,-5.23,-3.1,op=[(-4.98,-4.53,.95,2.45)])
wall(-.3,-.15,-2.95,.2,0,H) if 0 else None
AR.append((-.15,0,0,H,0,.2)) if 0 else None
ZN=dict(hall=(0,6.02,-4.32,0),corr=(-2.53,0,-2.95,.2),A=(-6.78,-2.68,-5.23,-1.13),B=(-6.28,-2.68,-.98,3.25),bA=(-2.53,-.3,-5.23,-3.1),bB=(-2.53,-.15,.35,2.25))
def zn(p):
    x,y,z=p
    if -.2<y<H:
        for k,(a,b,c,d) in ZN.items():
            if a-.16<=x<=b+.16 and c-.16<=z<=d+.2 and any(1 for _ in[0]) :
                if a<=x<=b and c<=z<=d:return k
    if -.01<x<6.03 and .19<z<4.3:return 'court'
    return 'ext'
LZ=dict(hall='hall',corr='wing',bA='wing',bB='wing',A='bedA',B='bedB',court='court',ext='ext')
WM=dict(hall='wall',corr='wall',A='wall',B='wall',bA='tileA',bB='tileB',court='stucco',ext='stucco')
NR=dict(E=(1,0,0),W=(-1,0,0),U=(0,1,0),D=(0,-1,0),S=(0,0,1),N=(0,0,-1))
cutx=sorted({-6.28,-2.68,-2.53,-.3,-.15,0,3.76,6.02});cutz=sorted({-5.23,-4.32,-3.1,-2.95,-1.13,-.98,0,.2,.35,2.25,2.4,3.25})
def emit(boxes,mfn):
    for a in boxes:
        for k,f in FC.items():
            ax='EW'.find(k)>=0 and 0 or('UD'.find(k)>=0 and 1 or 2)
            xs=[a[0]]+[c for c in cutx if a[0]<c<a[1]]+[a[1]] if ax!=0 else[a[0],a[1]]
            zs=[a[4]]+[c for c in cutz if a[4]<c<a[5]]+[a[5]] if ax!=2 else[a[4],a[5]]
            ys=[a[2]]+[c for c in(0,H) if a[2]<c<a[3]]+[a[3]] if ax!=1 else[a[2],a[3]]
            for x0,x1 in zip(xs,xs[1:]):
                for z0,z1 in zip(zs,zs[1:]):
                    for y0,y1 in zip(ys,ys[1:]):
                        s=(x0,x1,y0,y1,z0,z1);q=f(s);c=sum((Vector(p) for p in q),Vector())/4+Vector(NR[k])*.01
                        if any(b[0]<c.x<b[1] and b[2]<c.y<b[3] and b[4]<c.z<b[5] for b in boxes):continue
                        z=zn(c);m=mfn(z,k,c)
                        if m:zone('lm',LZ[z]);face(q,m)
def wm(z,k,c):
    if z=='court' and c.y<-.01:return'plinth'
    return WM[z]
emit(AR,wm)
for k,(a,b,c,d) in ZN.items():
    zone('lm',LZ[k]);f=dict(bA='tileA',bB='tileB').get(k,'floor')
    if k=='hall':
        px,pz=3.466,-1.5;e=5.79;n=-4.2;box(0,px,-.1,0,c,d,f,'DEWNS');box(px,b,-.1,0,pz,d,f,'DEWNS')
    elif k=='corr':box(a,b,-.1,0,c,d,f,'DEWNS')
    else:box(a,b,-.1,0,c,d,f,'DEWNS')
    box(a,b,H,H+.1,c,d,'ceil','UEWNS')
zone('lm','wing')
for z0,z1 in((-.86,.17),(-2.23,-1.37)):box(-2.68,-2.53,-.1,0,z0,z1,'floor','DEWNS')
for z0,z1 in((.37,1.2),(-4.58,-3.76)):box(-2.68,-2.53,-.1,0.001,z0,z1,'floor','DEWNS')
zone('lm','hall');box(SL[0],SL[1],-.1,0,0,.2,'plinth','DEWN');box(6.02,6.2,-.1,0,-1.31,-.16,'floor','DEWNS');box(-.15,0,-.1,0,-1.31,0,'floor','DEWNS')
# beams / soffits
box(5.52,6.02,3.12,H,-4.32,0,'ceil','UENS')
zone('lm','bedA');box(-6.78,-2.68,2.98,H,-1.5,-1.13,'ceil','USEW');box(-6.78,-6.35,2.9,H,-5.23,-1.5,'ceil','UWN');box(-6.35,-6.05,0,2.98,-1.35,-1.13,'wall','UDS')
zone('lm','bedB');box(-6.28,-2.68,2.98,H,2.88,3.25,'ceil','USEW');box(-6.28,-5.85,2.9,H,-.98,2.88,'ceil','UWN');box(-3.0,-2.68,0,2.98,3.1,3.25,'wall','UDSE')
# skirting
def sk(z,x0,x1,z0,z1):zone('lm',LZ[z]);box(x0,x1,0,.1,z0,z1,'skirt','D')
sk('hall',2.45,3.25,-4.32,-4.305);sk('hall',1.55,1.6,-4.32,-4.305);sk('hall',0,.28,-.015,0);sk('hall',5.57,6.02,-.015,0);
sk('corr',-2.53,-.15,.185,.2);sk('corr',-2.53,-2.515,-1.37,-.86);sk('corr',-2.53,-2.515,-2.95,-2.23);sk('corr',-.165,-.15,-2.95,-1.31)
sk('A',-6.35,-2.68,-1.145,-1.13);sk('A',-6.78,-2.68,-5.23,-5.215);sk('A',-2.695,-2.68,-3.76,-2.23);sk('B',-6.28,-2.68,3.235,3.25);sk('B',-6.28,-2.68,-.98,-.965);sk('B',-2.695,-2.68,1.2,3.25)
# upper unit
def upper():
    zone('lm','upper');box(-6.93,6.2,H+.1,6.6,-5.38,.2,'stucco');box(-6.43,0,H+.1,6.6,.2,3.4,'stucco','N');box(-7.1,6.35,6.6,6.72,-5.55,3.5,'grey')
    box(-.0,.75,3.45,6.6,.2,1.9,'stucco');
    for x0,x1,y0,y1 in((1.2,2.6,4.2,5.9),(3.8,5.2,4.2,5.9)):box(x0,x1,y0,y1,.2,.215,'screen')
    for z0,z1 in((-3.6,-2.4),):box(6.2,6.215,4.6,5.7,z0,z1,'screen')
upper()
# ---------- windows ----------
def frame(ax,p,a0,a1,y0,y1,t=.05,d=.06,z='hall',mull=(),rails=()):
    def B(q0,q1,w0,w1):
        box(*((q0,q1,w0,w1,p-d/2,p+d/2) if ax=='x' else(p-d/2,p+d/2,w0,w1,q0,q1)),'black')
    B(a0,a0+t,y0,y1);B(a1-t,a1,y0,y1);B(a0+t,a1-t,y0,y0+t);B(a0+t,a1-t,y1-t,y1)
    for m in mull:B(m-t/2,m+t/2,y0+t,y1-t)
    for r in rails:B(a0+t,a1-t,r-t/2,r+t/2)
GL=[]
def glass(ax,p,a0,a1,y0,y1,fr=False):GL.append((ax,p,a0,a1,y0,y1,fr))
zone('lm','hall')
frame('x',-4.42,.65,1.53,.05,2.52,rails=(1.29,2.12));glass('x',-4.42,.7,1.48,.1,2.12)
for i in range(9):
    y=2.16+i*.036
    with tf(at(1.09,y,-4.42,0,.6)):box(-.39,.39,-.004,.004,-.036,.036,'black')
frame('x',-4.42,3.76,5.5,.225,2.55,mull=(4.59,4.65));glass('x',-4.42,3.8,5.46,.27,2.5)
frame('z',6.11,-4.02,-2.815,1.63,2.52);glass('z',6.11,-3.97,-2.86,1.68,2.47)
# main slider: 3-track
frame('x',.1,*SL,0,2.555,t=.06,d=.16)
for z,x0,x1 in((.06,.42,1.80),(.12,.34,1.72),(.06,3.86,5.36),(.12,4.2,5.50)):
    frame('x',z,x0,x1,.03,2.51,t=.065,d=.035);glass('x',z,x0+.06,x1-.06,.09,2.45)
for x,s in((1.77,1),(3.89,1)):tube([(x,.98,.045),(x,.98,-.01),(x,1.14,-.01),(x,1.14,.045)],.009,'black',6)
zone('lm','bedA');frame('z',-6.86,-3.75,-2.05,0,2.5,t=.06,d=.1,mull=(-2.93,-2.87));glass('z',-6.86,-3.7,-2.1,.05,2.45)
zone('lm','bedB');frame('z',-6.36,-.55,1.85,0,2.5,t=.06,d=.1,mull=(.62,.68));glass('z',-6.36,-.5,1.8,.05,2.45)
zone('lm','wing');frame('z',-.225,-4.98,-4.53,.95,2.45,rails=(1.42,2.05));glass('z',-.225,-4.94,-4.57,1,2.05,True)
for i in range(9):
    with tf(at(-.225,2.09+i*.036,-4.755,0,0,.6)):box(-.036,.036,-.004,.004,-.2,.2,'black')
frame('x',2.32,-1.15,-.45,1.72,2.5,rails=(2.32,));glass('x',2.32,-1.1,-.5,1.77,2.3,True)
# doors
def dframe(z0,z1,h=2.18):
    for a,b,c,d in((z0,z0+.045,0,h),(z1-.045,z1,0,h),(z0+.045,z1-.045,h-.045,h)):box(-2.69,-2.52,c,d,a,b,'teak')
for a in((-.86,.17),(.37,1.2),(-2.23,-1.37),(-4.58,-3.76)):dframe(*a)
def leaf(w,h,t=.042,handle=True):
    # hinge at origin, extends +x
    for z,s in((t/2,1),(-t/2,-1)):
        p=[(0,.01,z),(w,.01,z),(w,h,z),(0,h,z)];u=[(0,0),(1,0),(1,1),(0,1)]
        face(p if s>0 else p[::-1],'teak',u if s>0 else u[::-1])
    box(0,w,.01,h,-t/2,t/2,'walnut','NS')
    if handle:
        for s in(1,-1):
            lathe_z(w-.065,1.02,s*t/2,s,.026,.012);lathe_z(w-.065,.94,s*t/2,s,.024,.008);tube([(w-.065,1.02,s*(t/2+.01)),(w-.065,1.02,s*(t/2+.05)),(w-.085,1.02,s*(t/2+.055)),(w-.19,1.02,s*(t/2+.055))],.009,'black',8)
def lathe_z(x,y,z,s,r,d,m='black'):
    with tf(at(x,y,z,0,s*pi/2)):cyl(0,0,d,0,r,m,14)
zone('vc','wing')
with tf(at(-2.70,0,-.815,pi+.06)):leaf(.93,2.13)
with tf(at(-2.51,0,.415,-.08)):leaf(.73,2.13)
with tf(at(-2.70,0,-1.415,pi-.06)):leaf(.76,2.13)
with tf(at(-2.51,0,-4.535,-.08)):leaf(.73,2.13)
zone('lm','hall')
for a,b,c,d in((-1.31,-1.26,0,2.42),(-.21,-.16,0,2.42),(-1.26,-.21,2.37,2.42)):box(6.0,6.21,c,d,a,b,'teak')
zone('door','hall')
with tf(at(0,0,0)):
    leaf(1.045,2.365,.05,False);
    for s in(1,-1):
        for y0,y1 in((.80,1.62),):
            box(.86,.895,y0,y1,s*.055,s*.075,'black')
            for y in(y0+.12,y1-.12):box(.87,.885,y-.01,y+.01,s*.02,s*.06,'black')
        box(.955,1.0,1.02,1.09,s*.025,s*.035,'black')
# ---------- HALL ----------
zone('lm','hall')
# conversation pit
FL=-.83;ox,oz,ix,iz,ex,nz=3.256,-1.29,3.466,-1.5,5.79,-4.2
for a in((ox,ix,-4.32,oz),(ix,6.02,iz,oz),(ex,6.02,-4.32,iz),(ix,ex,-4.32,nz)):
    x0,x1,z0,z1=a;y=.012;L=(x1-x0)>(z1-z0);s=M['border'][1]
    q=[(x0,y,z1),(x1,y,z1),(x1,y,z0),(x0,y,z0)];uv=[((p[0] if L else p[2])/s[0],((p[2]-z0) if L else(p[0]-x0))/((z1-z0) if L else(x1-x0))) for p in q];face(q,'border',uv);box(x0,x1,-.03,y,z0,z1,'border','UD')
box(ix,ex,FL,-.03,iz,iz+.05,'conc','UDSEW');box(ix-.05,ix,FL,-.03,nz,iz,'conc','UDWNS');box(ex,ex+.05,FL,-.03,nz,iz,'conc','UDENS');box(ix,ex,FL,-.03,nz-.05,nz,'conc','UDNEW')
box(ix,ex,FL-.05,FL,nz,iz,'woodfl','DEWNS')
for y,z0 in((-.62,-2.32),(-.41,-2.0),(-.205,-1.73)):box(5.05,ex,FL,y,z0,iz,'conc','DES')
box(ix,4.29,FL,-.52,nz,iz,'conc','DWNS');box(4.29,ex,FL,-.52,nz,-3.43,'conc','DWNE')
zone('vc','hall')
rbox((ix,4.32,-.52,-.40,nz+.0,iz),'linen',.035);rbox((4.33,ex-.02,-.52,-.40,nz,-3.40),'linen',.035)
for a,b in((-4.08,-3.22),(-3.21,-2.36),(-2.35,-1.51)):
    with tf(at(ix+.08,-.18,(a+b)/2,0,0,.10)):rbox((-.065,.065,-.24,.24,(a-b)/2,(b-a)/2),'linen',.035)
for a,b in((3.62,4.34),(4.35,5.06),(5.07,5.78)):
    with tf(at((a+b)/2,-.18,nz+.09,0,-.10)):rbox(((a-b)/2,(b-a)/2,-.24,.24,-.065,.065),'linen',.035)
for x,z,ry,rx,m,s in((4.05,-3.98,.15,-.35,'pilT',.44),(4.42,-3.93,.05,-.38,'pilT',.45),(4.75,-3.9,-.12,-.4,'pilP',.42),(3.78,-3.55,1.35,-.35,'pilP',.42),(3.80,-3.12,1.55,-.38,'pilT',.45),(3.82,-1.85,1.5,-.45,'pilP',.42),(3.86,-1.68,1.85,-.5,'pilP',.42)):
    with tf(at(x,-.19,z,ry,rx)):pillow(s,s,.15,m)
# coffee table
tx,tz=4.98,-2.86;ty=FL+.42;lathe(tx,ty,tz,[(.0001,-.03),(.33,-.03),(.365,-.012),(.37,0),(.365,.006),(.0001,.006)],'walnut',40)
for k in range(4):
    a=pi/4+k*pi/2;tube([(tx+.2*math.cos(a),ty-.02,tz+.2*math.sin(a)),(tx+.29*math.cos(a),FL,tz+.29*math.sin(a))],.022,'walnut',10,r2=.012)
lathe(tx+.02,ty+.007,tz+.02,[(.0001,.004),(.17,.004),(.19,.002),(.19,0)],'cream',36);lathe(tx+.03,ty+.01,tz-.02,[(.0001,0),(.045,0),(.045,.014),(.04,.016),(.04,.085),(.034,.085),(.034,.07),(.0001,.07)],'gold',24)
def spike(x,y,z,n,l,w,m,sp=.7):
    for i in range(n):
        a=i*2.4;t=sp*(.25+.75*i/n);d=Vector((math.cos(a),0,math.sin(a)));s=Vector((-d.z,0,d.x))
        def fn(u,v):
            p=Vector((x,y,z))+d*l*math.sin(t*v*1.3)*v*.9+Vector((0,l*v*math.cos(t*v),0));return tuple(p+s*(u-.5)*w*(1-v)**.6)
        grid(fn,2,4,m)
spike(tx+.03,ty+.08,tz-.02,18,.13,.022,'fern')
with tf(at(tx-.06,ty+.02,tz-.2,.3)):box(-.1,.1,-.01,.018,-.13,.13,'book',bev=.004)
with tf(at(tx+.02,ty+.018,tz+.13,-1.35)):box(-.02,.02,0,.018,-.08,.08,'black',bev=.006)
# TV + router
zone('lm','hall');box(5.80,5.84,.085,.645,-3.137,-2.177,'black');face([(5.7995,.10,-3.13),(5.7995,.10,-2.184),(5.7995,.638,-2.184),(5.7995,.638,-3.13)][::1],'screen')
for z in(-3.0,-2.32):tube([(5.86,.09,z),(5.74,.015,z-.03 if z<-2.6 else z+.03)],.007,'black',6);tube([(5.86,.09,z),(5.95,.015,z)],.007,'black',6)
box(5.88,5.93,.012,.10,-2.10,-1.98,'black');tube([(5.93,.09,-2.09),(5.93,.2,-2.11)],.005,'black',6);tube([(5.93,.09,-1.99),(5.93,.2,-1.97)],.005,'black',6)
# island (waterfall end, open kneehole) + back panel
I0,I1,IH=1.585,2.44,.772;box(I0,I1,IH-.075,IH,-4.32,-1.48,'micro','N');box(I0,I1,0,IH-.075,-1.6,-1.48,'micro','UD');box(1.93,1.96,0,IH-.075,-4.32,-1.6,'micro','NSUDE');box(1.96,1.99,0,IH-.075,-4.32,-1.6,'oak','NSUDW')
zone('vc','hall')
for z,m in((-1.84,'matT'),(-2.57,'matK'),(-3.26,'matT'),(-3.94,'matK')):
    r=.19;n=40;p=[(2.15+r*math.cos(-2*pi*k/n),IH+.006,z+r*math.sin(-2*pi*k/n)) for k in range(n)];face(p,m,[(.5+.488*math.cos(-2*pi*k/n),.5-.488*math.sin(-2*pi*k/n)) for k in range(n)])
    grid(lambda u,v:(2.15+(r+.002*v)*math.cos(2*pi*u),IH+.006*(1-v),z+(r+.002*v)*math.sin(2*pi*u)),n,1,'cream',cu=True)
def chair():
    # faces -x ; origin floor centre
    w=.25;sy=.45
    for s in(-1,1):
        tube([(-.215,0,s*.235),(-.205,.42,s*.24),(-.17,.665,s*.255)],.0135,'walnut',10,r2=.017);tube([(.235,0,s*.215),(.20,.42,s*.215),(.19,.69,s*.20)],.0135,'walnut',10,r2=.016)
        tube([(-.205,.40,s*.235),(.2,.40,s*.215)],.014,'walnut',8,flat=1.6)
    tube([(-.205,.40,-.235),(-.205,.40,.235)],.014,'walnut',8,flat=1.7);tube([(.2,.40,-.215),(.2,.40,.215)],.014,'walnut',8,flat=1.7)
    n=26;pts=[]
    for i in range(n+1):
        a=-1.0*pi*.62+i/n*2*pi*.62;pts.append((-.02+.275*math.cos(a)*(1.0),.685+.045*max(0,math.cos(a))**1.5,.285*math.sin(a)))
    N=len(pts)
    def fn(u,v):
        j=int(round(v*(N-1)));p=Vector(pts[j]);t=(Vector(pts[min(j+1,N-1)])-Vector(pts[max(j-1,0)])).normalized();o=Vector((t.z,0,-t.x)).normalized();c=max(0,math.cos(-pi*.62+v*2*pi*.62));q=2*pi*u;end=min(1,min(v,1-v)*14+.35)
        return tuple(p+o*math.cos(q)*(.021-.008*c)*end+Vector((0,1,0))*math.sin(q)*(.012+.027*c)*end)
    grid(fn,10,N-1,'walnut',cu=True,uv=lambda u,v:(v*.9,u*.2))
    rbox((-.215,.205,.415,.475,-.215,.215),'linen',.026,3)
for z in(-1.88,-2.59,-3.28,-3.95):
    with tf(at(2.66,0,z,0)):chair()
with tf(at(-.0,0,0)):pass
# pendants
def pendant(x,z,yb=1.62,h=.56,r=.265,n=44,m='rattan'):
    prof=[(.075,1.0),(.08,.95),(.10,.87),(.135,.78),(.18,.68),(.228,.57),(.258,.46),(.265,.36),(.255,.25),(.235,.13),(.215,.03),(.21,0)]
    prof=[(a/.265*r,yb+b*h) for a,b in prof]
    def pf(v):
        t=v*(len(prof)-1);i=min(int(t),len(prof)-2);f=t-i;return prof[i][0]*(1-f)+prof[i+1][0]*f,prof[i][1]*(1-f)+prof[i+1][1]*f
    for s in(1,-1):
        for k in range(n):
            pts=[]
            for j in range(15):
                v=j/14;a=2*pi*k/n+s*v*1.25;q,y=pf(v);q+=.0015*s;pts.append((x+q*math.cos(a),y,z+q*math.sin(a)))
            tube(pts,.0021,m,4)
    for v in(0,.03,.3,.42,.55,.68,.8,.92,1):
        q,y=pf(v);rr=.004 if v in(0,1) else .0025;pts=[(x+q*math.cos(2*pi*i/32),y,z+q*math.sin(2*pi*i/32)) for i in range(33)];tube(pts,rr,m,5)
    tube([(x,yb+h,z),(x,H,z)],.0022,'plastic',5);cyl(x,H-.03,H,z,.045,'plastic',18);cyl(x,yb+h-.12,yb+h+.02,z,.018,'plastic',12)
    lathe(x,yb+h-.23,z,[(.0001,0),(.02,.006),(.031,.03),(.028,.06),(.016,.1),(.013,.115)],'plastic',14)
for z in(-2.06,-2.95,-3.84):pendant(2.01,z)
def ac(x,y,z,ry,w=.94,h=.30,d=.21):
    with tf(at(x,y,z,ry)):
        rbox((-w/2,w/2,.045,h,0,d),'ac',.03,3);box(-w/2+.02,w/2-.02,0,.06,.0,d-.05,'ac');box(-w/2+.04,w/2-.1,.03,.045,d-.045,d-.02,'grille');face([(-w/2+.03,.012,d-.048),(w/2-.09,.012,d-.048),(w/2-.09,.05,d-.018),(-w/2+.03,.05,d-.018)],'grille')
zone('vc','hall');ac(2.64,2.82,-4.32,0)
def sock(x,y,z,ry,w=.086,h=.086,n=1):
    with tf(at(x,y,z,ry)):
        for i in range(n):rbox((i*(w+.004)-w/2,i*(w+.004)+w/2,-h/2,h/2,0,.010),'plastic',.004)
sock(2.15,1.40,-4.32,0,.11,.11);sock(3.06,.3,-4.32,0);sock(2.07,2.95,-4.32,0);sock(6.02,1.36,-1.80,-pi/2,n=2,w=.12);sock(6.02,.3,-2.05,-pi/2,n=2);sock(5.65,.3,-4.32,0)
def fan(x,z,y=2.67,m='black',drop=H,a0=.4):
    tube([(x,y+.07,z),(x,drop-.02,z)],.011,m,10);lathe(x,0,z,[(.0001,drop-.12),(.02,drop-.11),(.06,drop-.03),(.065,drop)],m,20);lathe(x,y,z,[(.0001,-.055),(.07,-.05),(.105,-.02),(.11,.0),(.09,.03),(.045,.05),(.02,.09),(.0001,.09)],m,28)
    for k in range(3):
        with tf(at(x,y,z,a0+k*2*pi/3)):
            grid(lambda u,v:(.08+u*.60,.004+(v-.5)*.02,(v-.5)*(.085+.035*u)),6,2,m);grid(lambda u,v:(.08+(1-u)*.60,.0+(v-.5)*.02,(v-.5)*(.085+.035*(1-u))),6,2,m)
fan(4.78,-3.08,a0=.55)
for x,z in((.58,-.72),(1.06,-1.98),(1.07,-3.86),(5.51,-2.06),(5.51,-3.96),(3.4,-.72),(3.4,-3.86),(5.51,-.6)):
    y=3.12 if x>5.5 else H;cyl(x,y-.085,y,z,.032,'plastic',16)
def rug(x0,x1,z0,z1,m='rug',y=0,h=.014):box(x0,x1,y,y+h,z0,z1,m,bev=.007)
rug(4.59,5.07,-1.18,-.31);rug(1.95,2.75,-.6,-.12);rug(-1.0,-.35,-1.1,-.35)
# kitchen
zone('lm','hall');c0,c1,kz=-4.32,-2.25,.56
box(.0,.5,0,.09,c0,c1,'black','DWN');n=4
for i in range(n):
    z1=c1-(c1-c0-.0)*i/n;z0=c1-(c1-c0)*(i+1)/n;box(.02,kz-.02,.095,.905,z0+.0015,z1-.0015,'gloss','WUD')
box(.02,kz-.03,.09,.91,c0,c1,'grille','WUD');box(0,kz+.02,.915,.955,c0,c1,'speck','W')
box(0,.012,.955,2.36,c0,c1,'splash','W');box(.012,kz+.02,.955,1.56,c0,c0+.012,'splash','N')
for y in(1.545,1.965,2.36):box(.012,.31,y-.035,y,c0,c1,'oak','W')
box(0,.555,1.39,2.37,-1.93,-1.312,'tambour','W');box(0,.555,1.39,2.37,-2.249,-1.932,'tambour','W');box(0,.555,.09,1.38,-2.249,-1.955,'tambour','W');box(0,.555,0,2.37,-1.312,-1.295,'lam','W');box(0,.52,0,.09,-2.249,-1.955,'black','W');box(0,.02,0,1.39,-1.955,-1.312,'wall','W')
face([(.02,1.385,-1.312),(.555,1.385,-1.312),(.555,1.385,-1.955),(.02,1.385,-1.955)],'oak')
zone('vc','hall')
rbox((.06,.62,.04,1.2,-1.92,-1.38),'steel',.04,3);box(.1,.58,.0,.05,-1.9,-1.4,'black');tube([(.62,.72,-1.44),(.665,.73,-1.44),(.67,.9,-1.44),(.665,1.09,-1.44),(.62,1.10,-1.44)],.014,'chrome',10);box(.619,.6215,.98,1.12,-1.90,-1.82,'plastic')
box(.10,.48,.955,.962,-2.98,-2.42,'screen');box(.09,.48,.93,.957,-4.12,-3.66,'steel','U');box(.12,.45,.80,.957,-4.09,-3.69,'steel','U')
for a in((.09,.12,-4.12,-3.66),(.45,.48,-4.12,-3.66),(.12,.45,-4.12,-4.09),(.12,.45,-3.69,-3.66)):box(a[0],a[1],.955,.960,a[2],a[3],'steel')
tube([(.07,.955,-3.75)]+[(.07,1.18,-3.75)]+[(.07+.085*(1-math.cos(t)),1.18+.085*math.sin(t),-3.75-.03*t/pi) for t in[pi*i/10 for i in range(1,11)]]+[(.24,1.13,-3.78)],.011,'chrome',10);cyl(.07,.955,.99,-3.75,.02,'chrome',14);tube([(.07,1.03,-3.77),(.07,1.06,-3.83)],.006,'chrome',6)
def bottle(x,y,z):lathe(x,y,z,[(.0001,0),(.038,0),(.04,.01),(.04,.17),(.03,.215),(.014,.245),(.013,.29),(.016,.295),(.0001,.30)],'frost',16)
for i in range(4):bottle(.1,.955,-2.32-i*.085)
with tf(at(.055,.955,-3.28,0,0,.14)):box(0,.018,0,.36,-.115,.115,'oak',bev=.008)
for i in range(4):cyl(.1,.955,1.03,-3.47-i*.05,.02,'frost',12);cyl(.1,1.03,1.045,-3.47-i*.05,.021,'black',12)
cyl(.12,.955,1.06,-4.2,.03,'cream',16)
y=1.545;rbox((.03,.30,y,y+.245,-2.78,-2.33),'black',.01);face([(.3005,y+.03,-2.36),(.3005,y+.03,-2.66),(.3005,y+.22,-2.66),(.3005,y+.22,-2.36)],'screen')
for z in(-2.92,-3.08):lathe(.16,y,z,[(.0001,0),(.05,0),(.056,.01),(.056,.13),(.04,.15),(.04,.165),(.046,.17),(.046,.185),(.0001,.19)],'cream',20)
for i in range(7):lathe(.16,y+i*.012,-3.3,[(.0001,0),(.07,0),(.115,.011),(.113,.013),(.07,.004),(.0001,.004)],'ceramic',28)
def bowl(x,y,z,r,h,m='ceramic'):lathe(x,y,z,[(.0001,0),(r*.45,0),(r*.8,h*.4),(r,h),(r*.96,h),(r*.75,h*.42),(r*.4,h*.1),(.0001,h*.1)],m,24)
for z in(-3.5,-3.62,-3.74):bowl(.16,y,z,.055,.045)
for i in range(6):bowl(.16,y+i*.026,-4.1,.075,.03)
y=1.965
for z,r in((-2.75,.05),(-2.92,.05),(-3.08,.05),(-3.3,.06)):bowl(.16,y,z,r,.05,'cream')
lathe(.16,y,-3.62,[(.0001,0),(.11,0),(.12,.05),(.115,.05),(.105,.006),(.0001,.006)],'brown',28)
y=2.36;bowl(.16,y,-2.55,.12,.08,'cream');bowl(.16,y,-3.25,.13,.07,'cream')
for z in(-2.88,-3.68):
    for k in(0,.062):lathe(.16,y+k,z,[(.0001,0),(.05,.004),(.078,.03),(.05,.057),(.0001,.06)],'ceramic',22)
def vine(x,y,z,n,l,m='dkleaf',sc=.03,sp=.09):
    for i in range(n):
        a=R.random()*6.28;t=R.random();q=Vector((x+sp*(.4+.6*R.random())*math.cos(a),y+.06*(1-t)-l*t,z+sp*math.sin(a)*(.5+.5*R.random())));s=sc*(.7+R.random()*.6)
        with tf(at(q.x,q.y,q.z,R.random()*6.3,R.random()*1.5-.2,R.random()-.5)):face([(0,0,-s*.8),(s*.6,s*.12,0),(0,0,s),(-s*.6,s*.12,0)],m)
vine(.2,1.95,-4.17,210,.42,'dkleaf',.026,.075)
lathe(1.42,0,-4.12,[(.0001,0),(.13,0),(.15,.36),(.155,.37),(.15,.38),(.13,.46),(.06,.52),(.0001,.53)],'grille',28)
lathe(5.86,0,-.09,[(.03,0),(.03,.62),(.012,.8),(.008,.95)],'black',10)
# ---------- CORRIDOR ----------
zone('lm','wing');rbox((-.80,-.18,.02,.87,-2.93,-2.33),'plastic',.02) if 0 else None
zone('vc','wing');rbox((-1.55,-.95,.0,.86,-2.93,-2.33),'plastic',.02);box(-1.53,-.97,.76,.84,-2.33,-2.325,'grille')
with tf(at(-1.25,.42,-2.33,0,pi/2)):lathe(0,0,0,[(.12,.0),(.19,.0),(.2,.02),(.17,.03),(.15,.02),(.13,-.02)],'chrome',30);lathe(0,0,0,[(.0001,.004),(.15,.004)],'screen',30)
sock(-1.7,.3,.2,pi);tube([(-1.45,2.05,.2),(-1.45,2.05,.13)],.02,'black',10);tube([(-1.45,2.09,.12),(-1.45,1.95,.12)],.03,'black',12)
# ---------- BEDROOMS ----------
def bed(x0,zh,art):
    # x0 = east edge of bed, headboard at zh, extends -z ; width 1.908 toward -x
    W=1.908;Lb=2.1;w='walnut'
    with tf(at(x0-W/2,0,zh-.02),True):
        zone('vc',Z.cur[1]);h=W/2
        for s in(-1,1):
            tube([(s*(h-.03),0,-.035),(s*(h-.03),1.08,-.035)],.03,w,12);rbox((s*h-.02 if s<0 else h-.03,s*h+.03 if s<0 else h+.02,.16,.33,-Lb+.06,-.06),w,.012);rbox((s*(h-.02)-.035,s*(h-.02)+.035,0,.45,-Lb-.035,-Lb+.035),w,.028,3)
        tube([(-h+.03,1.05,-.035)]+[(-h+.03+.05*(1-math.cos(t)),1.07+.05*math.sin(t),-.035) for t in(.4,.8,1.2,1.57)]+[(h-.03-.05*(1-math.cos(t)),1.07+.05*math.sin(t),-.035) for t in(1.57,1.2,.8,.4)]+[(h-.03,1.05,-.035)],.03,w,12)
        box(-h+.05,h-.05,.45,1.10,-.045,-.025,'cane');box(-.02,.02,.42,1.11,-.055,-.015,w);box(-h+.05,h-.05,.40,.47,-.055,-.015,w)
        rbox((-h,h,.385,.455,-Lb-.04,-Lb+.04),w,.034,3);box(-h+.03,h-.03,.10,.40,-Lb-.012,-Lb+.012,w);rbox((-h+.03,h-.03,.10,.145,-Lb-.022,-Lb+.022),w,.015);rbox((-.03,.03,0,.43,-Lb-.03,-Lb+.03),w,.02)
        top=.60;m0=-.07;m1=-Lb+.05
        def drape(z0,z1,dy,m,sd,fl=.36,uv=None,amp=.004):
            hw=.93+dy
            def fn(u,v):
                z=z0+(z1-z0)*v;s=u*2-1;T_=hw+(top-fl);d=s*T_
                r=.05
                if abs(d)<hw-r:x,y=d,top+dy
                else:
                    e=abs(d)-(hw-r);a=min(e/r,pi/2) if e<r*pi/2 else pi/2
                    x=(hw-r+r*math.sin(a));y=top+dy-r*(1-math.cos(a))-max(0,e-r*pi/2);x+=.012*max(0,min(1,(e-r)/.15))*math.sin(z*17+sd)*1.0+.01*max(0,e-r);x*=1 if d>0 else -1
                y+=amp*noise.noise(Vector((x*4,z*5,sd)))*2.2+amp*.8*noise.noise(Vector((x*11,z*9,sd+5)));return(x,y,z)
            grid(fn,60,max(4,int(abs(z1-z0)/.05)),m,uv=uv or(lambda u,v:(u*2.6/1.2,(z0+(z1-z0)*v)/1.2)))
        rbox((-.915,.915,.33,.598,m1,m0),'bedding',.06,4)
        drape(m0-.42,-1.55,.004,'bedding',1);drape(-1.02,-1.22,.013,'bedding',3,.38)
        drape(-1.5,m1-.005,.012,'leaf',2,.30,uv=lambda u,v:(u*2.6/2.7,(1.5+v*.55)/.72))
        grid(lambda u,v:((u*2-1)*.94,.612-v*.16,m1-.012),40,3,'leaf',uv=lambda u,v:(u*2.6/2.7,v*.2))
        for x,z,rx,rz in((-.48,-.17,.22,0),(.48,-.17,.22,0),(-.46,-.35,.42,.03),(.46,-.35,.42,-.03)):
            with tf(at(x,.825,z,0,rx+0,rz)):pillow(.72,.46,.17,'bedding',n=18)
        for x,rz in((-.21,.05),(.23,-.04)):
            with tf(at(x,.795,-.56,0,.52,rz)):pillow(.43,.42,.13,'green',n=16)
        with tf(at(.02 if art=='artA' else .02,0,0)):
            aw,ah=1.318,.82;y0=1.51;x=-aw/2+.0
            face([(aw/2,y0,-.02),(-aw/2,y0,-.02),(-aw/2,y0+ah,-.02),(aw/2,y0+ah,-.02)],art,[(0,0),(1,0),(1,1),(0,1)])
            for a in((-aw/2-.012,-aw/2,y0-.012,y0+ah+.012),(aw/2,aw/2+.012,y0-.012,y0+ah+.012),(-aw/2,aw/2,y0-.012,y0),(-aw/2,aw/2,y0+ah,y0+ah+.012)):box(*a,-.032,.018,'black')
def night(x,z):
    with tf(at(x,0,z)):
        rbox((-.24,.24,.53,.56,-.40,-.02),'walnut',.008);box(-.24,.24,.36,.53,-.39,-.02,'walnut');box(-.22,.22,.375,.52,-.395,-.39,'walnut');box(-.24,-.215,.06,.36,-.39,-.02,'walnut');box(.215,.24,.06,.36,-.39,-.02,'walnut');box(-.24,.24,.04,.07,-.39,-.02,'walnut');box(-.215,.215,.07,.36,-.04,-.02,'walnut')
        lathe(.05,.56,-.2,[(.0001,0),(.062,0),(.062,.012),(.055,.015),(.035,.24),(.012,.25),(.012,.28)],'lampb',22);lathe(.05,.56,-.2,[(.09,.265),(.075,.44),(.073,.44),(.088,.265)],'lampsh',28);box(-.12,.0,.56,.575,-.34,-.29,'plastic',bev=.005)
def wardrobe(z1,z0):
    # against x=-2.68 wall, facing -x, from z0..z1
    x=-2.69;d=.54;h=2.2
    with tf(at(x,0,0),False):
        for z in(z0+.05,z1-.05):
            for q in(-.05,-d+.04):tube([(q,.14,z),(q,0,z)],.024,'walnut',10,r2=.014)
        box(-d,0,.14,h-.04,z0,z1,'walnut');rbox((-d-.015,0,h-.04,h,z0-.012,z1+.012),'walnut',.008);m=(z0+z1)/2
        for a,b in((z0+.02,m-.003),(m+.003,z1-.02)):
            t=.075
            for q in((a,a+t,.62,h-.06),(b-t,b,.62,h-.06),(a+t,b-t,.62,.62+t),(a+t,b-t,h-.06-t,h-.06)):box(-d-.022,-d,q[2],q[3],q[0],q[1],'walnut')
            box(-d-.012,-d,.62+t,h-.06-t,a+t,b-t,'cane')
        for a,b in((.16,.375),(.385,.60)):
            box(-d-.02,-d,a,b,z0+.015,z1-.015,'walnut')
            for z in(z0+.28,z1-.28):
                with tf(at(-d-.02,(a+b)/2,z,0,0,pi/2)):cyl(0,0,.022,0,.014,'walnut',12)
        for z in(m-.05,m+.05):
            with tf(at(-d-.02,1.28,z,0,0,pi/2)):cyl(0,0,.025,0,.015,'walnut',12)
def curt(x,z0,z1,y1,m,am=.045,fr=9,y0=.02,sd=0):
    n=int(abs(z1-z0)*fr*8);grid(lambda u,v:(x+am*(.55+.45*v*0+.45*(1-v))*math.sin((z0+(z1-z0)*u)*fr*6.283+sd+1.1*math.sin(u*9)),y0+(y1-y0)*v,z0+(z1-z0)*u),n,8,m,uv=lambda u,v:(u*abs(z1-z0)*2.4,v*4))
def dress(zw,xw,sgn):
    # against wall plane z=zw, room toward +z*sgn ; from window x=xw going east
    with tf(at(xw,0,zw)):
        s=sgn;zz=lambda a,b:(min(a*s,b*s),max(a*s,b*s));bx=lambda x0,x1,y0,y1,a,b,m,bev=0:box(x0,x1,y0,y1,*zz(a,b),m,bev=bev)
        bx(.5,1.30,.45,.76,0,.42,'walnut');bx(.5,1.3,.74,.765,0,.425,'border');bx(1.3,2.95,.38,.45,0,.45,'border');bx(1.35,2.9,.0,.38,.05,.38,'walnut')
        for x in(1.68,2.45):bx(x-.24,x+.24,.45,.52,.05,.41,'bedding',.025)
        for a in((.62,.67,1.0,2.05),(1.23,1.28,1.0,2.05),(.67,1.23,1.0,1.05),(.67,1.23,2.0,2.05)):bx(*a,0,.03,'walnut')
        lathe(.78,.765,s*.2,[(.0001,0),(.05,0),(.03,.09),(.05,.12),(.03,.14),(.04,.2),(.035,.2),(.0001,.15)],'ceramic',20);spike(.78,.93,s*.2,22,.16,.018,'fern',.9);spike(.78,.98,s*.2,16,.14,.014,'purple',1.1)
MIR=[]
Bx,Bz=-2.68,3.25;Ax,Az=-2.68,-1.13
zone('vc','bedB');bed(Bx-1.118,Bz,'artB');night(Bx-3.3,Bz);wardrobe(Bz-.89,Bz-2.0);ac(Bx-1.75,2.64,Bz,pi,.865,.31,.2);sock(Bx-3.12,.72,Bz,pi,n=2);fan(-4.45,1.1,2.62,a0=.2)
curt(-6.13,Bz-.05,Bz-1.25,2.92,'curtain');curt(-6.13,-.2,-.95,2.92,'curtain',sd=2);curt(-6.2,Bz-.1,-.9,2.92,'sheer',.03,7);dress(-.98,-6.28,1);rug(-3.35,-2.8,.30,1.15)
MIR.append((-6.28+.67,-6.28+1.23,1.05,2.0,-.98+.012,'S'))
with tf(at(-5.55,0,-.02,-2.2)):chair()
zone('vc','bedA');bed(Ax-1.718,Az,'artA');night(Ax-1.38,Az);wardrobe(Az-1.33,Az-2.45);box(-6.79,-6.30,0,2.98,-1.42,-1.34,'wall','UD');ac(Ax-1.98,2.64,Az,pi,.865,.31,.2);sock(Ax-1.1,.72,Az,pi,n=2);fan(-4.95,-3.1,2.62,a0=.9)
curt(-6.6,-1.4,-2.2,2.92,'curtain');curt(-6.6,-4.3,-5.2,2.92,'curtain',sd=2);curt(-6.68,-1.45,-5.15,2.92,'sheer',.03,7);dress(-5.23,-6.78,1);rug(-3.35,-2.8,-4.6,-3.75)
MIR.append((-6.78+.67,-6.78+1.23,1.05,2.0,-5.23+.012,'S'))
with tf(at(-6.0,0,-4.25,-2.2)):chair()
# ---------- BATHS ----------
def wc(x,z,ry):
    with tf(at(x,0,z,ry)): # back to -z.. faces +z
        def sec(y0,y1,w0,w1,l0,l1):
            def fn(u,v):
                a=2*pi*u;w=w0+(w1-w0)*v;l=l0+(l1-l0)*v;c,s=math.cos(a),math.sin(a);e=.35;return(w*abs(c)**e*(1 if c>0 else -1),y0+(y1-y0)*v,.0+(l*(abs(s)**e)*(1 if s>0 else -1)+l)+.02)
            grid(lambda u,v:fn(-u,v),40,3,'ceramic',cu=True)
        sec(0,.40,.13,.18,.24,.325);rbox((-.185,.185,.40,.435,.19,.68),'ceramic',.016,3);rbox((-.19,.19,.41,.775,.01,.195),'ceramic',.02,3);rbox((-.197,.197,.775,.81,.0,.2),'ceramic',.012,3);cyl(0,.81,.816,.1,.022,'chrome',16)
        lathe(.12,.81,.1,[(.0001,0),(.03,0),(.036,.07),(.033,.07),(.0001,.05)],'ceramic',16);spike(.12,.86,.1,20,.09,.012,'fern',1);spike(.12,.87,.1,20,.11,.012,'purple',.9)
        tube([(-.32,.78,.02),(-.32,.78,.06),(-.31,.6,.08),(-.29,.42,.1),(-.27,.38,.05),(-.27,.42,.02)],.007,'chrome',6);box(-.335,-.305,.76,.84,.01,.05,'chrome')
def shower(x,y,z,ry):
    with tf(at(x,y,z,ry)):
        with tf(at(0,0,0,0,pi/2)):cyl(0,0,.012,0,.075,'chrome',28)
        rbox((-.02,.02,-.02,.02,.01,.06),'chrome',.006);box(-.012,.012,-.09,.01,.05,.065,'chrome');rbox((-.03,.03,-.2,-.16,0,.04),'chrome',.006)
        tube([(0,-.2,.03),(-.03,-.5,.03),(-.02,-.7,.035),(-.08,-.45,.04),(-.13,-.05,.05),(-.14,.2,.06)],.0065,'chrome',6);tube([(-.14,.18,.05),(-.14,.36,.10)],.011,'chrome',8)
        with tf(at(-.14,.40,.12,0,-.9)):box(-.05,.05,-.05,.05,-.008,.008,'chrome',bev=.006)
        tube([(0,1.05,0),(0,1.05,.32)],.012,'chrome',8);box(-.11,.11,1.02,1.035,.22,.44,'chrome',bev=.004)
def vanity(x0,x1,zw,s,mx):
    a,b=sorted((zw,zw+s*.5));zone('lm','wing');box(x0,x1,.78,.80,a,b,'speck');box(x0+.012,x1-.012,.50,.78,a+(.012 if s<0 else 0),b-(.012 if s>0 else 0),'white');zone('vc','wing')
    lathe(mx,.80,zw+s*.25,[(.0001,.0),(.13,0),(.175,.06),(.195,.125),(.19,.13),(.165,.07),(.12,.02),(.0001,.018)],'ceramic',40);cyl(mx,.818,.826,zw+s*.25,.025,'chrome',18)
    rbox((mx-.12,mx+.12,.98,1.10,*sorted((zw,zw+s*.012))),'chrome',.004);rbox((mx-.10,mx-.06,1.02,1.055,*sorted((zw+s*.01,zw+s*.20))),'chrome',.006);cyl_z=0
    rbox((mx+.045,mx+.085,.93,1.07,*sorted((zw+s*.01,zw+s*.055))),'chrome',.012)
    q=mx-.32;lathe(q,.80,zw+s*.16,[(.0001,0),(.035,0),(.036,.045)],'brown',18);lathe(q,.845,zw+s*.16,[(.036,0),(.035,.06),(.014,.07),(.014,.09)],'ceramic',18);tube([(q,.93,zw+s*.16),(q,.97,zw+s*.16),(q+.04,.97,zw+s*.2)],.007,'chrome',6)
    for d in(.29,.36):lathe(mx+d,.80,zw+s*(.14 if d<.3 else .2),[(.0001,0),(.034,0),(.036,.04)],'brown',18);lathe(mx+d,.84,zw+s*(.14 if d<.3 else .2),[(.036,0),(.037,.06),(.034,.06),(.03,0)],'ceramic',18)
    tube([(mx-.3,2.18,zw+s*.10),(mx+.3,2.18,zw+s*.10)],.011,'black',10);box(mx-.07,mx+.07,2.13,2.22,*sorted((zw,zw+s*.05)),'black');box(mx-.01,mx+.01,2.17,2.19,*sorted((zw+s*.04,zw+s*.1)),'black')
    MIR.append((mx-.33,mx+.33,1.14,2.06,zw+s*.012,'S' if s>0 else 'N'))
# bath A: far wall east x=-.3
zone('vc','wing');wc(-.3,-4.50,-pi/2);zone('lm','wing');box(-1.45,-.3,0,.98,-5.23,-5.08,'tileA','WN' if 0 else 'N');zone('vc','wing');shower(-.95,1.05,-3.1,pi);rbox((-.62,-.31,2.45,2.75,-4.0,-3.45),'plastic',.06,3)
vanity(-2.38,-1.42,-3.1,-1,-1.9);zone('vc','wing');rbox((-1.66,-1.5,.80,.92,-3.5,-3.25),'bedding',.055,4);tube([(-1.35,.6,-5.08),(-1.35,.6,-5.0),(-1.2,.6,-5.0)],.01,'chrome',8)
with tf(at(-1.27,.6,-5.0,0,0,pi/2)):cyl(0,-.05,.05,0,.05,'bedding',20)
# bath B: far wall east x=-.15 ; vanity on south wall, shower under high window
zone('vc','wing');wc(-.15,.80,-pi/2);shower(-.15,1.05,1.80,-pi/2);vanity(-2.38,-1.42,2.25,-1,-1.9)
zone('vc','wing');box(-.32,-.25,.0,.004,1.45,2.1,'chrome');box(-1.25,-.6,.0,.004,-3.22,-3.16,'chrome')
# ---------- COURT ----------
zone('lm','court');Y=-.185
box(SL[0]-.3,6.02,Y,-.001,.2,.36,'plinth','DN');box(0,.14,Y,-.02,.2,2.4,'plinth','DW')
box(0,6.02,Y-.1,Y,.2,.92,'paving','DEWNS');box(0,1.24,Y-.1,Y,.92,4.28,'paving','DEWNS');box(1.24,6.02,Y-.1,Y-.03,3.40,4.28,'soil','DEWNS')
cx0,cx1,cz0,cz1,px0,px1,pz0,pz1=1.24,6.02,.92,3.40,1.55,5.68,1.21,3.05;cy=Y+.03
for a in((cx0,cx1,cz0,pz0),(cx0,cx1,pz1,cz1),(cx0,px0,pz0,pz1),(px1,cx1,pz0,pz1)):box(a[0],a[1],Y-.1,cy,a[2],a[3],'coping','DEWNS')
box(cx0,cx1,Y-.1,cy,cz0,cz0+.001,'coping','DEWSU');box(cx0-.001,cx0,Y-.1,cy,cz0,cz1,'coping','DEUNS')
YB=-1.5
face([(px0,YB,pz0),(px1,YB,pz0),(px1,cy,pz0),(px0,cy,pz0)],'pool');face([(px1,YB,pz1),(px0,YB,pz1),(px0,cy,pz1),(px1,cy,pz1)],'pool');face([(px0,YB,pz1),(px0,YB,pz0),(px0,cy,pz0),(px0,cy,pz1)],'pool');face([(px1,YB,pz0),(px1,YB,pz1),(px1,cy,pz1),(px1,cy,pz0)],'pool');box(px0,px1,YB-.1,YB,pz0,pz1,'pool','DEWNS')
for x1,y in((2.0,-.48),(2.35,-.78),(2.7,-1.08)):box(px0,x1,YB,y,pz0,pz0+.95,'pool','DWN')
# south boundary wall
def bwall(x0,x1,y1,z=4.28,m='stucco'):box(x0,x1,-1.2,y1,z,z+.15,m,'D')
bwall(3.5,6.2,1.78);bwall(2.1,3.5,1.95);bwall(-1.6,2.1,2.12);bwall(-10.2,-1.6,2.5)
box(1.45,6.02,-.4,.28,3.78,4.28,'stucco','DS');box(-.15,1.45,-.4,.63,3.74,4.28,'stucco','DS');box(-.15,0,-.4,1.5,2.4,4.28,'stucco','D')
zone('vc','court')
for i in range(5):
    x0=1.62+i*.86;box(x0,x0+.84,Y,.0,3.42,3.66,'pot','U');box(x0+.02,x0+.82,-.06,-.03,3.44,3.64,'soil','DEWNS')
for x in(2.25,4.75):rbox((x-.045,x+.045,Y+.05,Y+.12,.36,.385),'plastic',.006)
rug(2.15,2.85,.36,.72,'dkrug',Y,.012)
def pchair():
    for sx in(-1,1):
        for sz in(-1,1):tube([(sx*.25,0,sz*.23),(sx*.21,.42,sz*.19)],.018,'chairp',8)
        tube([(sx*.25,.42,.2),(sx*.27,.64,.2),(sx*.27,.65,-.1),(sx*.23,.66,-.22)],.02,'chairp',8,flat=.6)
    rbox((-.23,.23,.41,.44,-.22,.22),'chairp',.012);grid(lambda u,v:((u-.5)*.44*(1-.1*v),.44+.42*v,-.21-.1*v-.03*math.cos((u-.5)*3)),10,6,'chairp');grid(lambda u,v:((.5-u)*.44*(1-.1*v),.44+.42*v,-.225-.1*v-.03*math.cos((u-.5)*3)),10,6,'chairp')
for x,z,r in((.62,1.7,1.4),(.6,2.75,1.9)):
    with tf(at(x,Y,z,r)):pchair()
def bladeleaf(b,d,L,W,m='blade',lift=1.1,droop=1.6,fold=.35,n=7):
    d=Vector((math.cos(d),0,math.sin(d)));s=Vector((-d.z,0,d.x));p=Vector(b);pts=[];e=lift
    for i in range(n+1):pts.append(p.copy());p=p+(d*math.cos(e)+Vector((0,1,0))*math.sin(e))*L/n;e-=droop/n
    def fn(u,v):
        q=pts[int(round(v*n))];w=W*(math.sin(pi*min(1,v*.93+.07)**.75))**.9;k=u*2-1;return tuple(q+s*k*w*.5+Vector((0,abs(k)*w*.5*fold,0)))
    grid(fn,4,n,m)
def helic(x,y,z,n,h,L=.5,W=.12,fl=.25,sp=.25):
    for i in range(n):
        a=R.random()*6.28;t=h*(.55+.5*R.random());bx=x+R.uniform(-sp,sp)*.5;bz=z+R.uniform(-.05,.05);lx=bx+.08*math.cos(a);lz=bz+.06*math.sin(a);tube([(bx,y,bz),(lx,y+t*.6,lz),(lx,y+t,lz)],.007,'fern',5)
        for k in range(3):bladeleaf((lx,y+t*(.55+.22*k),lz),a+k*2.2+R.random(),L*(.7+.5*R.random()),W,'blade',R.uniform(.6,1.25),R.uniform(1.2,2.2))
        if R.random()<fl:
            for k in range(4):tube([(lx,y+t+.03*k,lz),(lx+.07*math.cos(a+k*pi),y+t+.10+.03*k,lz+.07*math.sin(a+k*pi))],.009,'orange',5,r2=.002)
for i in range(13):helic(1.8+i*.33,-.05,3.54,3,R.uniform(.55,1.25),.50,.13)
# ---------- ALLEY / GARDEN / FRONT ----------
zone('lm','ext')
box(-.15,6.2,-.5,-.12,-6.4,-4.52,'plinth','DEWNS');box(-10.2,-6.43,-.35,-.12,-5.9,4.28,'grass','DEWNS');box(-7.65,-6.93,-.3,-.09,-5.38,-1.13,'gpaver','DE');box(-7.15,-6.43,-.3,-.09,-1.13,3.4,'gpaver','DE');box(-6.93,-6.43,-.3,-.05,-3.9,-1.9,'plinth','DE') if 0 else None
box(-10.4,-10.2,-.5,3.3,-5.9,4.43,'stucco','D');box(-10.2,-9.75,-.5,1.25,-5.9,4.28,'stucco','DW');box(-10.2,-6.93,-.5,2.6,-6.05,-5.9,'stucco','D');box(-10.2,-7.0,-.5,1.2,-5.9,-5.75,'stucco','DN');box(-9.75,-8.55,-.3,-.05,-5.75,4.28,'soil','DWN')
# north boundary
box(-7.0,4.4,-1.2,2.06,-6.6,-6.4,'stucco','D');box(4.4,7.0,-1.2,1.70,-6.6,-6.4,'stucco','D');box(7.0,20,-4,2.3,-6.6,-6.4,'stucco','D');box(8,20,-4,-.3,-6.4,-6.2,'stucco','DN')
tube([(1.2,.9,-6.37),(12,.2,-6.37)],.03,'plastic',8)
zone('vc','ext')
for x in(.35,1.25,2.15,3.75,4.6,5.45):box(x,x+.8,-.12,.16,-5.35,-4.98,'pot','U');box(x+.02,x+.78,.10,.13,-5.33,-5.0,'soil','DEWNS')
for x,n,h in((.85,3,.8),(1.3,2,1.0),(4.0,4,.9),(4.45,3,1.15),(4.9,3,.8),(5.4,4,1.0),(5.75,2,.7),(2.5,2,.6)):
    for i in range(n+4):
        a=R.random()*6.28;t=h*R.uniform(.55,1.15);tube([(x,.1,-5.15),(x+.1*math.cos(a),.1+t*.6,-5.15+.08*math.sin(a)),(x+.2*math.cos(a),.1+t,-5.15+.14*math.sin(a))],.011,'fern',6);bladeleaf((x+.2*math.cos(a),.1+t,-5.15+.14*math.sin(a)),a,R.uniform(.45,.65),R.uniform(.24,.34),'blade',R.uniform(.5,1.2),R.uniform(1.2,2),.25,9)
def fern(x,y,z,s=.6,n=13):
    for i in range(n):
        a=i*2.4;L=s*R.uniform(.7,1.1);d=Vector((math.cos(a),0,math.sin(a)));sd=Vector((-d.z,0,d.x));e=R.uniform(.9,1.3);p=Vector((x,y,z))
        for k in range(13):
            q=p+(d*math.cos(e)+Vector((0,math.sin(e),0)))*L/13;e-=.14;w=.11*s/.6*math.sin(pi*(k+1.5)/15)
            for r in(1,-1):t=p+sd*w*r+d*.02;f=[p,q-(q-p)*.25,t+(q-p)*.55,t];face([tuple(v) for v in(f if r>0 else f[::-1])],'fern')
            p=q
for i in range(11):fern(-8.45+R.uniform(-.12,.12),-.08,-5.2+i*.85,R.uniform(.55,.75))
def ginger(x,z,n=5,y=-.05):
    for i in range(n):
        a=R.random()*6.28;h=R.uniform(.5,1.0);q=[(x+.25*v*math.cos(a),y+h*v,z+.25*v*math.sin(a)) for v in(0,.5,1)];tube(q,.008,'fern',5)
        for k in range(6):bladeleaf(q[2] if k>3 else q[1],a+k*1.3,.2,.075,'blade',.7,1.3,.2,4)
        if i%2==0:lathe(q[2][0],q[2][1],q[2][2],[(.018,0),(.026,.04),(.0001,.11)],'roof',8)
for i in range(10):ginger(-9.2+R.uniform(-.2,.2),-5.2+i*.92)
zone('lm','ext');box(-6.9,-6.43,1.95,2.5,-1.05,-.72,'plastic') if 0 else box(-6.93,-6.55,1.95,2.5,-1.12,-.62,'ac')
with tf(at(-6.935,2.22,-.87,0,0,pi/2)):cyl(0,0,.01,0,.2,'grille',28)
# front: porch, steps, upper stair, retaining bank
box(6.2,7.6,-1.2,-.02,-1.62,5.2,'plinth','DW');box(7.6,9.3,-1.2,-.02,-1.3,5.2,'plinth','DW')
for i in range(6):box(6.2,7.6,-1.3,-.17-.15*i,-1.92-.3*i,-1.62-.3*i,'plinth','DWS')
box(7.6,7.95,-1.3,-.02,-1.62,-1.3,'plinth','D')
def slab(pts,x0,x1,m):
    n=len(pts);face([(x1,y,z) for z,y in pts],m);face([(x0,y,z) for z,y in pts[::-1]],m)
    for i in range(n):(z0,y0),(z1,y1)=pts[i],pts[(i+1)%n];face([(x0,y0,z0),(x0,y1,z1),(x1,y1,z1),(x1,y0,z0)],m)
slab([(-1.62,-.02),(-1.62,-.35),(-3.45,-1.3),(-3.45,-.93)][::-1],7.6,7.9,'plinth')
box(6.2,7.6,-1.3,-1.07,-6.4,-3.42,'plinth','DW');box(7.55,7.95,-3.4,-.95,-6.4,-4.8,'plinth','DW')
box(7.6,10.85,-3.5,-.62,-4.8,12,'grass','DS');zone('lm','front');face([(10.9,-3.3,2.0+0),(10.9,-3.3,-4.8),(10.9,-.55,-4.8),(10.9,-.55,2.0)],'stonewall',[(0,0),(1,0),(1,1),(0,1)]);face([(10.9,-3.3,9),(10.9,-3.3,2.0),(10.9,-.55,2.0),(10.9,-.55,9)],'stonewall',[(-1,0),(0,0),(0,1),(-1,1)])
zone('lm','front')
for i in range(9):
    x1=10.9-.33*i;y=-1.9+.118*i;box(x1-.36,x1,y-.05,y,-6.2,-4.8,'speck','D');box(x1-.33,x1-.02,-3.3,y-.05,-6.2,-4.8,'stone','UDWN')
box(10.9,12.45,-2.05,-1.99,-6.2,-4.72,'speck');box(10.9,12.4,-3.3,-2.05,-6.2,-4.78,'stone','UDW')
for i in range(6):z=-4.75+.3*i;y=-2.0-.185*(i+1)+.0;box(10.92,12.42,y-.05,y,z,z+.33,'speck');box(10.95,12.4,-3.3,y-.05,z,z+.31,'stone','UDW')
box(7,20,-3.3,-3.2,-6.4,12,'drive','DEWNS');box(10.95,14.5,-3.25,-3.17,.8,12,'grass','D')
# gray columns, balcony, stair
zone('lm','upper')
for z in(-2.95,.6,3.3):box(8.95,9.25,-1.0 if z>-2 else -.9,3.0,z-.15,z+.15,'grey')
box(6.2,9.4,3.0,3.35,-3.15,3.5,'grey')
n=17
for i in range(n):z=-1.0+i*.29;y=(i+1)*.19;box(7.95,8.95,y-.19-.12,y,z,z+.29,'plinth')
def rail(p0,p1,h=.95):
    a,b=Vector(p0),Vector(p1);tube([tuple(a+Vector((0,h,0))),tuple(b+Vector((0,h,0)))],.022,'black',6);k=int((b-a).length/.12)
    for i in range(k+1):q=a+(b-a)*i/k;tube([tuple(q),tuple(q+Vector((0,h,0)))],.007 if i%8 else .018,'black',4)
rail((8.97,.2,-1.0),(8.97,3.3,3.9));rail((8.97,0,-1.3),(8.97,0.05,-1.0));rail((9.35,3.35,-3.1),(9.35,3.35,3.4));rail((6.25,3.35,-3.1),(9.35,3.35,-3.1))
zone('vc','front')
for x,z in((6.75,-1.2),(6.55,1.0),(7.15,1.15)):
    if z>-1: lathe(x,-.02,z,[(.0001,0),(.13,0),(.2,.42),(.18,.42),(.15,.34),(.0001,.34)],'pot',24);spike(x,.33,z,12,.62,.07,'dkleaf',.45)
for x,y,z in((6.215,1.9,-1.72),(6.215,1.9,.12),(6.215,2.1,-4.3)):box(x-.01,x+.07,y,y+.24,z-.04,z+.04,'black')
def hedge(x,y,z,n=8,L=.75):
    for i in range(n):bladeleaf((x+R.uniform(-.06,.06),y,z+R.uniform(-.06,.06)),i*2.4+R.random(),L*R.uniform(.7,1.15),.13,'blade',R.uniform(1.0,1.45),R.uniform(1.0,1.9),.3,7)
for i in range(24):hedge(10.35+R.uniform(-.25,.2),-.64,-4.4+i*.52,8,R.uniform(.7,1.0))
for i in range(4200):
    if i<1900:x,y,z=R.uniform(10.5,11.02),-.6+R.uniform(0,.13),R.uniform(-4.8,9)
    else:
        z=R.uniform(-4.75,9);k=math.floor(z/.23)*.23+.1;z=k+R.uniform(-.05,.05);x=10.93+R.uniform(0,.06);y=-.6-abs(R.gauss(0,.55))*(1+math.sin(k*7))*.7
        if y<-2.6:continue
    s=R.uniform(.022,.042)
    with tf(at(x,y,z,R.random()*6.3,R.uniform(-1.2,1.2),R.uniform(-1,1))):face([(0,0,-s),(s*.55,0,0),(0,0,s),(-s*.55,0,0)],'vine')
# neighbour roof seen from east window & south
zone('lm','front');slab([(-16,1.6),(-16,1.7),(-9.0,2.9),(-9.0,2.8)][::-1],7.2,16,'roof');slab([(5.6,1.25),(5.6,1.35),(10.5,2.75),(10.5,2.65)][::-1],-3,9,'roof')
# ---------- finalize ----------
OB=[]
for (k,z),(b,ms) in C.items():
    me=bpy.data.meshes.new(f'{k}_{z}');bmesh.ops.delete(b,geom=[f for f in b.faces if f.calc_area()<1e-9],context='FACES_ONLY') if k=='vc' else None
    b.to_mesh(me);b.free()
    for m in ms:me.materials.append(mat(m))
    o=bpy.data.objects.new(me.name,me);sc.collection.objects.link(o);OB.append(o);print(me.name,len(me.polygons),len(me.vertices))
json.dump(dict(glass=GL,mirrors=MIR),open(T+'../extra.json','w'))
W=bpy.data.worlds.new('W');sc.world=W;W.use_nodes=True;bg=W.node_tree.nodes['Background'];bg.inputs[0].default_value=(.80,.88,1.0,1);bg.inputs[1].default_value=1.15
sun=bpy.data.objects.new('sun',bpy.data.lights.new('sun','SUN'));sun.data.energy=2.6;sun.data.angle=.12;sun.data.color=(1,.95,.87);sun.rotation_euler=Vector((-.30,-.42,-.95)).to_track_quat('-Z','Y').to_euler();sc.collection.objects.link(sun)
def lamp(x,y,z,e,s=.25,c=(1,.86,.68)):
    l=bpy.data.lights.new('l','AREA');l.energy=e;l.size=s;l.color=c;o=bpy.data.objects.new('l',l);o.location=V(x,y,z);sc.collection.objects.link(o)
lamp(-1.4,3.15,-4.2,16,.3,(1,.9,.78));lamp(-1.3,3.15,1.3,14,.3,(1,.94,.88));lamp(-1.35,3.15,-.9,1.2);lamp(-1.35,3.15,-2.2,1.5);lamp(-5.0,3.1,-4.7,5);lamp(-4.6,3.1,-.4,5)
for o in OB:
    if 'sheer' in [m.name for m in o.data.materials]:
        pass
sm=MAT['sheer'];nt=sm.node_tree;ou=[n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'][0];b=nt.nodes['Principled BSDF'];mx=nt.nodes.new('ShaderNodeMixShader');tr=nt.nodes.new('ShaderNodeBsdfTransparent');mx.inputs[0].default_value=.38
nt.links.new(tr.outputs[0],mx.inputs[1]);nt.links.new(b.outputs[0],mx.inputs[2]);nt.links.new(mx.outputs[0],ou.inputs[0])
# front door placed closed
d=bpy.data.objects['door_hall'];d.location=V(6.03,0,-.21);d.rotation_euler=(0,0,pi/2)
sc.render.engine='CYCLES';sc.cycles.device='CPU'
bpy.ops.wm.save_as_mainfile(filepath=T+'../villa.blend')
