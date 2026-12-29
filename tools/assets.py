# Denoises baked lightmaps, encodes them, and writes site assets. Usage: assets.py
import ctypes;ctypes.CDLL('/tmp/claude-0/s/056346602208/scratchpad/oid/oidn/lib.linux.x64/libtbb.so.12.5',mode=ctypes.RTLD_GLOBAL)
import sys,os,json,glob,shutil,numpy as np,cv2
S='/tmp/claude-0/s/056346602208/scratchpad/';D='/home/user/villa-115-website-/public/';sys.path.insert(0,S+'oid');import oidn
from PIL import Image
def dn(a):
    a=np.ascontiguousarray(a.astype(np.float32));h,w=a.shape[:2];o=np.zeros_like(a);d=oidn.NewDevice();oidn.CommitDevice(d);f=oidn.NewFilter(d,'RTLightmap')
    oidn.SetSharedFilterImage(f,'color',a,oidn.FORMAT_FLOAT3,w,h);oidn.SetSharedFilterImage(f,'output',o,oidn.FORMAT_FLOAT3,w,h);oidn.CommitFilter(f);oidn.ExecuteFilter(f);oidn.ReleaseFilter(f);oidn.ReleaseDevice(d);return o
R=np.random.default_rng(1);lights={}
os.makedirs(D+'assets',exist_ok=True);os.makedirs(D+'photos',exist_ok=True)
for f in sorted(glob.glob(S+'bk/lm_*.npy')):
    n=os.path.basename(f)[:-4];a=np.load(f);m=(a[...,3]>.5)&(a[...,:3].mean(2)>.0009);print(n,'dark texels filled %.3f'%((a[...,3]>.5)&~m).mean());c=a[...,:3].copy()
    # fill gaps between islands so filtering never pulls in black
    c[~m]=0;w=m.astype(np.float32)
    lv=[(c,w)]
    while min(lv[-1][1].shape)>4:x,y=lv[-1];s=(x.shape[1]//2,x.shape[0]//2);lv.append((cv2.resize(x,s,interpolation=cv2.INTER_AREA),cv2.resize(y,s,interpolation=cv2.INTER_AREA)))
    b=lv[-1][0]/np.maximum(lv[-1][1],1e-6)[...,None]
    for x,y in lv[-2::-1]:u=cv2.resize(b,(x.shape[1],x.shape[0]),interpolation=cv2.INTER_LINEAR);b=np.where((y>1e-3)[...,None],x/np.maximum(y,1e-6)[...,None],u)
    b=np.where(m[...,None],a[...,:3],b).astype(np.float32);o=np.maximum(dn(b),0);assert np.isfinite(o).all() and o.max()>0,n
    r=float(np.percentile(o[m].max(1),99.7));lights[n]=r;t=np.clip(o/r,0,1);t=np.where(t<=.0031308,t*12.92,1.055*t**(1/2.4)-.055)
    Image.fromarray(np.clip(t*255+R.uniform(0,1,t.shape),0,255).astype(np.uint8)).save(D+f'assets/{n}.webp',quality=90,method=5);print(n,a.shape,'cov %.2f'%m.mean(),'range %.3f'%r,os.path.getsize(D+f'assets/{n}.webp')//1000,'KB')
for n in 'bedA bedB hall wing court ext front upper'.split():
    if 'lm_'+n not in lights:print('PLACEHOLDER',n);Image.new('RGB',(64,64),(150,150,150)).save(D+f'assets/lm_{n}.webp');lights['lm_'+n]=.12
shutil.copy(S+'out/villa.glb',D+'assets/villa.glb');
# bleed leaf colour into transparent pixels so cut-outs have no pale fringe
t=np.array(Image.open(S+'tex/bdT.png').convert('RGBA')).astype(np.float32);k=(cv2.erode(t[...,3],np.ones((3,3)))>200).astype(np.float32);x=t[...,:3]*k[...,None];b=np.zeros_like(x);g=np.zeros_like(k)
for q in(1,2,4,8,16,40):w=cv2.GaussianBlur(k,(0,0),q);y=cv2.GaussianBlur(x,(0,0),q)/np.maximum(w,1e-6)[...,None];n=(g==0)&(w>.02);b[n]=y[n];g[n]=1
t[...,:3]=np.where(k[...,None]>0,t[...,:3],np.where(g[...,None]>0,b,[70,95,45]));Image.fromarray(np.clip(t,0,255).astype(np.uint8),'RGBA').save(D+'assets/trees.webp',quality=86,exact=True)
x=json.load(open(S+'extra.json'));json.dump(dict(lights=lights,vertex=json.load(open(S+'out/vc.json')),glbBytes=os.path.getsize(S+'out/villa.glb'),**x),open(D+'assets/meta.json','w'))
F=json.load(open(S+'dl/files.json'))
for k in json.load(open(S+'allcams.json')):
    im=Image.open(S+'dl/'+F[int(k)]).convert('RGB');q=im.copy();q.thumbnail((1440,1440));q.save(D+f'photos/{int(k):02d}.jpg',quality=80,optimize=True);q=im.copy();q.thumbnail((260,260));q.save(D+f'photos/{int(k):02d}s.jpg',quality=78)
