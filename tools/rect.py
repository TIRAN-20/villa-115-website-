import numpy as np,json,cv2
from ba import proj
S='/tmp/claude-0/s/056346602208/scratchpad/'
F=json.load(open(S+'dl/files.json'));sol=json.load(open(S+'sol.json'));cam={int(k):v for k,v in sol['cams'].items()};cam.update({int(k):v for k,v in json.load(open(S+'extc.json')).items()})
def img(i): return cv2.imread(S+'dl/'+F[i])
def plane(i,o,u,v,w,h,ppm):  # o = top-left world point, u right dir, v down dir
    W,H=int(w*ppm),int(h*ppm);a,b=np.meshgrid((np.arange(W)+.5)/ppm,(np.arange(H)+.5)/ppm)
    X=np.array(o)+a[...,None]*np.array(u)+b[...,None]*np.array(v);I=img(i);q=proj(X.reshape(-1,3).astype(float),np.array(cam[i]),I.shape[1],I.shape[0]).reshape(H,W,2).astype(np.float32)
    return cv2.remap(I,q[...,0],q[...,1],cv2.INTER_LANCZOS4,borderValue=(255,0,255))
def quad(i,pts,W,H): return cv2.warpPerspective(img(i),cv2.getPerspectiveTransform(np.float32(pts),np.float32([[0,0],[W,0],[W,H],[0,H]])),(W,H),flags=cv2.INTER_LANCZOS4)
