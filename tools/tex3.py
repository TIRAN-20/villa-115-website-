# Final texture clean-up (run after tex2.py): removes objects that leaked into the rectified crops.
import cv2,numpy as np,os
T='/tmp/claude-0/s/056346602208/scratchpad/tex/';R=np.random.default_rng(3)
if not os.path.exists(T+'woodfl_raw.png'):
    for n in('woodfl','conc'):cv2.imwrite(T+n+'_raw.png',cv2.imread(T+n+'.png'))
a=cv2.imread(T+'woodfl_raw.png');s=a[:,132:288].astype(np.float32);bl=cv2.GaussianBlur(s,(0,0),90);s=s*(s.mean((0,1))/bl);h,w=s.shape[:2];o=[]
for i in range(6):
    t=np.roll(s[:,::-1] if i%2 else s,int(R.integers(0,h)),0)*R.uniform(.9,1.1);t[:,:2]*=.62;t[:,w//2-1:w//2+1]*=.7;o.append(t)
cv2.imwrite(T+'woodfl.png',np.clip(np.hstack(o),0,255).astype(np.uint8))
a=cv2.imread(T+'conc_raw.png');H,W=a.shape[:2];q=a[:H//2,60:W//2].astype(np.float32);b=cv2.GaussianBlur(q,(0,0),70);q=q*(q.mean((0,1))/b);q=np.hstack([q,q[:,::-1]]);cv2.imwrite(T+'conc.png',np.clip(np.vstack([q,q[::-1]]),0,255).astype(np.uint8))
