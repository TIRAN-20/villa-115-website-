from rect import *
rng=np.random.default_rng(5);T=S+'tex/'
def save(n,a): cv2.imwrite(T+n+'.png',np.clip(a,0,255).astype(np.uint8))
def flat(a,s,mean=None,k=1.0):
    a=a.astype(np.float32);b=cv2.GaussianBlur(a,(0,0),s,borderType=cv2.BORDER_REFLECT);m=a.reshape(-1,3).mean(0) if mean is None else np.array(mean[::-1],np.float32)
    return np.clip(m+(a/(b+1)*b.mean((0,1))-b.mean((0,1)))*k,0,255)
def mir(a): a=np.concatenate([a,a[:,::-1]],1);return np.concatenate([a,a[::-1]],0)
def fbm(n,o0=2,o1=7,seed=0,ax=1,ay=1):
    r=np.random.default_rng(seed);out=np.zeros((n,n),np.float32)
    for o in range(o0,o1):
        k=2**o;g=r.random((max(2,int(k*ay)),max(2,int(k*ax)))).astype(np.float32);g=np.pad(g,((2,2),(2,2)),'wrap');sx=n/(g.shape[1]-4);sy=n/(g.shape[0]-4)
        G=cv2.resize(g,None,fx=sx,fy=sy,interpolation=cv2.INTER_CUBIC);out+=(G[int(2*sy):int(2*sy)+n,int(2*sx):int(2*sx)+n]-.5)/2**(o-o0)*1.0
    return out
def rgb(c): return np.array(c[::-1],np.float32)
def normal(n,h,s):
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*s;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*s
    v=np.stack([np.ones_like(h),gy,-gx],-1);v/=np.linalg.norm(v,axis=2,keepdims=True);save(n,(v*.5+.5)*255)
# floor 6x3 tiles 3.78m
n=1536;c=np.zeros((n,n,3),np.float32)+rgb((152,149,144));f=fbm(n,2,9,1);c+=f[...,None]*34
tw,th=n//6,n//3
for i in range(6):
    for j in range(3): c[j*th:(j+1)*th,i*tw:(i+1)*tw]+=rng.normal(0,2.2)+np.roll(f,(97*i,211*j),(0,1))[j*th:(j+1)*th,i*tw:(i+1)*tw,None]*9
for i in range(6): c[:,i*tw:i*tw+2]=rgb((112,109,104))
for j in range(3): c[j*th:j*th+2,:]=rgb((112,109,104))
save('floor',c)
# bath tile (light) .6x.6 4x4
def bt(name,col,g):
    n=1024;c=np.zeros((n,n,3),np.float32)+rgb(col);f=fbm(n,2,9,3);c+=f[...,None]*16
    for i in range(4): c[:,i*256:i*256+2]=rgb(g);c[i*256:i*256+2]=rgb(g)
    save(name,c)
bt('tileA',(176,170,160),(120,115,107));bt('tileB',(165,164,163),(105,104,103))
def grain(p): return p
d=plane(24,(6.0,2.40,-.98),(0,0,1),(0,-1,0),.72,2.36,420);save('teak',flat(d,160,None,1.0)*1.0)
w=quad(31,[(800,2150),(1470,1945),(1480,2110),(810,2400)],1024,400);save('walnut',mir(flat(w,90,(128,78,50),1.1)))
b=quad(6,[(70,850),(1000,1420),(860,1436),(40,935)],1024,110);save('border',mir(flat(b,60,(176,112,58))))
sol=json.load(open(S+'sol.json'))['p']
wf=plane(6,(4.35,-.86,-2.9),(1,0,0),(0,0,1),.95,1.1,500);save('woodfl',mir(flat(wf,120,(112,82,62))))
cc=quad(6,[(1000,440),(1480,560),(1440,650),(1010,640)],700,300);save('conc',mir(flat(cc,200,(128,122,112),1.3)))
# stone wall z 1.7 -> -4.7, y -.45..-3.15
a=plane(15,(10.9,-.45,1.75),(0,0,-1),(0,-1,0),6.45,2.6,200).astype(np.float32)
W=a.shape[1];x0=int(4.2*200)
yy,xx=np.mgrid[0:a.shape[0],0:W];line=(a.shape[0]-(xx-x0)*.62);m=np.clip((yy-line)/40+1.3,0,1)[...,None]*(xx>x0-30)[...,None]
src=np.roll(a[:,::-1],0,1);src=np.concatenate([a[:,:W//2],a[:,:W-W//2]],1);a=a*(1-m)+src*m;save('stonewall',a)
sb=quad(15,[(1240,1010),(1880,1000),(1880,1320),(1240,1230)],1024,512);save('stone',mir(sb.astype(np.float32)))
# paving
p=plane(40,(.95,-.185,.10),(1,0,0),(0,0,1),4.3,.62,260).astype(np.float32);q=p[:,int(2.0*260):int(4.2*260)];save('paving',mir(flat(q,150,(158,149,143))))
dr=plane(15,(13.6,-3.15,-3.4),(0,0,1),(1,0,0),1.7,.9,400);save('drive',mir(flat(dr,150,(165,165,166))))
gr=img(26)[980:1420,680:1060];save('grass',mir(cv2.resize(flat(gr,60,(88,112,48)),(512,512))))
gp=quad(26,[(1125,1120),(1300,1120),(1600,1430),(1310,1430)],512,900);save('gpaver',mir(flat(gp,150,(165,155,143))))
def mosaic(name,n,k,cols,g,jit,seed,mott=14):
    r=np.random.default_rng(seed);t=n//k;c=np.zeros((n,n,3),np.float32);f=fbm(n,4,9,seed)
    for i in range(k):
        for j in range(k):
            col=rgb(cols[r.integers(len(cols))])+r.normal(0,jit,3);c[j*t:(j+1)*t,i*t:(i+1)*t]=col
    c+=f[...,None]*mott*2
    h=np.ones((n,n),np.float32)
    for i in range(k):
        for d in range(-2,3): h[(i*t+d)%n]=0;h[:,(i*t+d)%n]=0
    c[h==0]=rgb(g);save(name,c);normal(name+'_n',cv2.GaussianBlur(h,(0,0),2),1.5)
mosaic('coping',1024,10,[(196,205,192),(205,210,198),(186,200,190),(178,196,188),(208,206,190)],(140,146,136),4,1)
mosaic('pool',1024,10,[(92,146,140),(82,138,136),(102,156,148),(76,126,122),(96,150,142),(88,142,138),(106,154,142),(62,92,86)],(110,140,130),5,2)
mosaic('splash',1024,3,[(205,200,194)],(180,175,168),1,3,5)
# art
save('artA',quad(8,[(690,151),(1278,151),(1268,514),(706,518)],1024,640));save('artB',quad(31,[(510,560),(1096,630),(1096,990),(532,990)],1024,640))
bj=json.load(open(S+'bed.json'));cam.update({int(k):v for k,v in bj['cams'].items()});be=bj['p']['Bbe']
lf=plane(31,(be-1.35,.64,-1.95),(1,0,0),(0,0,1),1.25,.55,560);save('leaf',mir(cv2.resize(flat(lf,90,(222,222,220),1.1),(1024,450))))
# mats from P22 on island plane
def ray(i,u,v,y,Wd,Hd):
    from scipy.optimize import least_squares
    r=least_squares(lambda s:proj(np.array([[s[0],y,s[1]]]),np.array(cam[i]),Wd,Hd)[0]-[u,v],[1.9,-2.2]);return r.x
for nm,(u,v) in dict(matT=(1552,1935),matK=(1158,1664)).items():
    X=ray(22,u,v,sol['hi']+.005,1920,2560);print(nm,X);r=.21;m=plane(22,(X[0]-r,sol['hi']+.005,X[1]-r),(1,0,0),(0,0,1),2*r,2*r,1500);save(nm,m);cv2.imwrite(S+'tex/'+nm+'.png',cv2.resize(m,(512,512),interpolation=cv2.INTER_AREA))
g=quad(31,[(748,1372),(918,1356),(965,1530),(785,1556)],360,360);save('green',mir(flat(g,60,(112,146,142))))
save('pilT',mir(flat(img(3)[850:1040,1230:1440],60,(88,146,156),1.0)));save('pilP',mir(flat(img(3)[820:980,985:1080],50,(196,190,184),1.0)))
# woven linen, stucco
n=512;x=np.arange(n);we=((np.sin(x*2*np.pi/8)[None]*np.sin(x*2*np.pi/8+np.pi/2)[:,None]))*7+rng.normal(0,5,(n,n))+fbm(n,3,8,9)*18+fbm(n,5,8,4,ax=.1)*4
save('linen',rgb((207,203,200))+we[...,None]);save('white',rgb((240,240,240))+(we*.35)[...,None]);st=rng.normal(0,1,(n,n)).astype(np.float32);st=cv2.GaussianBlur(np.tile(st,(3,3)),(0,0),1.6)[n:2*n,n:2*n];normal('stucco_n',st,1.6)
save('curtain',rgb((186,176,162))+(np.sign(np.sin(x/18.0)[None]*np.cos(x/23.0)[:,None]+fbm(n,4,7,8)*1.6)*6+we*.5)[...,None])
save('rug',rgb((150,146,146))+(np.sin(x*2*np.pi/12)[:,None]*22+rng.normal(0,14,(n,n)))[...,None]);
save('plaster',rgb((150,143,134))+(fbm(n,1,8,12)*38)[...,None])
# cane
n=256;k=n//8;c=np.zeros((n,n,3),np.float32)+rgb((214,180,130));yy,xx=np.mgrid[0:n,0:n];
for s in(xx+yy,xx-yy): c-=(np.abs(((s%k)-k/2))<2)[...,None]*22
hh=((xx%k-k/2)**2+(yy%k-k/2)**2)<(k*.27)**2;c[hh]=rgb((62,42,26));save('cane',c)
# tambour cabinet
n=512;x=np.arange(n);c=np.zeros((n,n,3),np.float32)+rgb((190,160,142))+(np.where((x%16)<4,-34,np.where((x%16)<7,10,0)))[None,:,None]+(fbm(n,4,9,6,ax=2,ay=.1)*22)[...,None];save('tambour',c)
save('oak',rgb((180,150,122))+(fbm(n,3,9,7,ax=.12,ay=2)*46)[...,None])
save('speck',rgb((232,231,226))+(rng.normal(0,5,(n,n))+fbm(n,1,7,3)*8)[...,None]);save('micro',rgb((214,217,212))+(fbm(n,1,8,21)*34)[...,None])
# leaf blade
n=512;y,x=np.mgrid[0:n,0:n]/n;v=np.abs(x-.5);c=rgb((78,132,48))+(np.sin((y*60+v*46)*2*np.pi/2)*7+fbm(n,2,7,2)*36)[...,None];c+=(np.exp(-(v/.012)**2)*70)[...,None];save('blade',c)
# backdrops with sky alpha
def bd(name,im):
    h=cv2.cvtColor(im,cv2.COLOR_BGR2HSV).astype(np.float32);b=im.astype(np.float32);sky=((b.min(2)>168)&(h[...,1]<60)).astype(np.float32);sky=cv2.morphologyEx(sky,cv2.MORPH_OPEN,np.ones((2,2)))
    a=1-cv2.GaussianBlur(sky,(0,0),.8);cv2.imwrite(T+name+'.png',np.dstack([im,np.clip(a*255,0,255)]).astype(np.uint8))
bd('bdS',img(3)[0:375,265:1350]);bd('bdN',img(24)[292:500,566:845]);bd('bdE',img(24)[300:492,965:1180]);bd('bdT',img(10)[0:520,1060:1920])
