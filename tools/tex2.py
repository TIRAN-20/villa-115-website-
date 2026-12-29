exec(open('tex.py').read().split('# floor 6x3')[0])
bj=json.load(open(S+'bed.json'));cam.update({int(k):v for k,v in bj['cams'].items()});be=bj['p']['Bbe']
lf=plane(31,(be-1.45,.62,-2.02),(1,0,0),(0,0,1),1.35,.36,700);save('leaf',cv2.resize(mir(flat(lf,90,(222,222,220),1.1)),(1536,410*1)))
i=img(10)[0:352,1060:1920];h=cv2.cvtColor(i,cv2.COLOR_BGR2HSV);sky=((i.min(2)>172)&(h[...,1]<55)).astype(np.float32);sky=cv2.morphologyEx(sky,cv2.MORPH_OPEN,np.ones((3,3)))
fy=np.clip(np.arange(352)/50.,0,1)[:,None];a=(1-cv2.GaussianBlur(sky,(0,0),1));cv2.imwrite(T+'bdT.png',np.dstack([i,np.clip(a*255,0,255)]).astype(np.uint8))
n=1024;c=np.zeros((n,n,3),np.float32)+rgb((120,120,120));H=np.zeros((n,n),np.float32);k=64
for a in range(-20,40):
    for b in range(-20,40):
        for(px,py,w,h_)in((a*k*1+b*k*2,a*k-0*b,2*k,k),):pass
u=k
for j in range(16):
    for i_ in range(16):
        m=(i_-j)%4
        if m in(0,): r=(i_*u,j*u,2*u,u)
        elif m==2: r=(i_*u,j*u,u,2*u)
        else: continue
        col=rgb((172,172,173))+rng.normal(0,9);
        for dx in(0,-n):
            for dy in(0,-n):
                x,y,w,h_=r[0]+dx+3,r[1]+dy+3,r[2]-6,r[3]-6;x1,y1=min(x+w,n),min(y+h_,n);x,y=max(x,0),max(y,0)
                if x<x1 and y<y1:c[y:y1,x:x1]=col;H[y:y1,x:x1]=1
c+=(fbm(n,4,10,2)*34)[...,None];save('drive',c)
def disc(nm,cx,cy,r):
    m=cv2.imread(T+nm+'.png');o=cv2.warpAffine(m,np.float32([[250/r,0,256-cx*250/r],[0,250/r,256-cy*250/r]]),(512,512));save(nm,o)
disc('matT',272,222,226);disc('matK',255,231,234)
