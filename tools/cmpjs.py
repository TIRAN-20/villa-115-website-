import cv2,json,sys,numpy as np
S='/tmp/claude-0/s/056346602208/scratchpad/';F=json.load(open(S+'dl/files.json'));o=[]
lin=lambda x:np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4)
for k in sys.argv[1].split(','):
    r=cv2.imread(S+f'js/{k}.png');p=cv2.resize(cv2.imread(S+'dl/'+F[int(k)]),(r.shape[1],r.shape[0]),interpolation=cv2.INTER_AREA)
    f=lambda i:cv2.resize(i,(24,18),interpolation=cv2.INTER_AREA).astype(float)/255
    a,b=f(p),f(r);L=lambda i:lin(i)@[.07,.72,.21];q=np.log2((L(a)+.002)/(L(b)+.002));m=lambda i:(lin(i).reshape(-1,3).mean(0)[::-1])
    print(k,'EV photo-render median %+.2f'%np.median(q),'spread %.2f'%q.std(),'sRGB mean abs diff %.3f'%np.abs(a-b).mean(),'mean rgb photo',m(a).round(2),'render',m(b).round(2))
    h=360;s=(int(h*r.shape[1]/r.shape[0]),h);o.append(np.hstack([cv2.resize(p,s),cv2.resize(r,s),np.zeros((h,6,3),np.uint8)]))
R=[];c=[]
for t in o:
    if c and sum(x.shape[1] for x in c)+t.shape[1]>2000:R.append(np.hstack(c));c=[]
    c.append(t)
R.append(np.hstack(c));w=max(r.shape[1] for r in R);cv2.imwrite(S+'js/cmp.jpg',np.vstack([np.pad(r,((0,5),(0,w-r.shape[1]),(0,0))) for r in R]),[1,88])
