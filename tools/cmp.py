import cv2,json,sys,numpy as np
S='/tmp/claude-0/s/056346602208/scratchpad/';F=json.load(open(S+'dl/files.json'));rows=[]
D=sys.argv[3] if len(sys.argv)>3 else 'rd'
for k in sys.argv[1].split(','):
    r=cv2.imread(S+f'{D}/{k}.png');p=cv2.resize(cv2.imread(S+'dl/'+F[int(k)]),(r.shape[1],r.shape[0]),interpolation=cv2.INTER_AREA);t=np.concatenate([p,r],1);s=480/t.shape[0];t=cv2.resize(t,None,fx=s,fy=s);rows.append(t)
W=1290;o=[]
i=0
out=[];cur=[]
for t in rows:
    if cur and sum(c.shape[1] for c in cur)+t.shape[1]>1300*1.55:out.append(np.concatenate(cur,1));cur=[]
    cur.append(t)
out.append(np.concatenate(cur,1));w=max(o.shape[1] for o in out);cv2.imwrite(S+sys.argv[2],np.concatenate([np.pad(o,((0,4),(0,w-o.shape[1]),(0,0))) for o in out],0),[1,88])
