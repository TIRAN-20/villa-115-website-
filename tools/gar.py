import numpy as np,json
from scipy.optimize import least_squares
from ba import proj
# x = distance west(-) from B facade plane x=0, jog j (A facade x=-j)
P=dict(j=.5,zb0=-2.,zj=-3.,za1=-3.4,za0=-5.0,zE=-5.6,Hs=2.3,He=2.75,gx=-1.6,wx=-3.2,zb1=.2)
O=[('0 Hs zb0',1355,195),('0 0 zb0',1310,1070),('0 0 zj',1212,985),('-j 0 zj',1038,992),('-j He zj',1058,62),('-j Hs za1',1017,328),('-j 0 za1',1003,905),('-j Hs za0',972,395),('-j 0 za0',965,832),('-j 0 zE',950,825),('0 He zj',1240,65),('wx 2.6 zE',447,190),('wx 1.15 zE',455,590),('0 0 zb1+1',1660,1440)]
K=list(P);x0=np.array([P[k] for k in K]+[-1.0,1.5,.6,-.05,-.1,0,1.]);n=len(K)
C=[tuple(compile(t,'e','eval') for t in s.split()) for s,_,_ in O];uv=np.array([[u,v] for _,u,v in O],float)
def r(x,f=0):
    p=dict(zip(K,x));e=proj(np.array([[eval(t,{},p) for t in s] for s in C],float),x[n:],1920,1440)-uv
    return e if f else np.concatenate([(e/8).ravel(),[(x[n+6]-1)/.05,x[n+5]/.05,(p['Hs']-2.3)/.05,(x[n+1]-1.5)/.15],(x[:n]-x0[:n])/3])
x=least_squares(r,x0,loss='soft_l1',x_scale='jac',max_nfev=500).x
print('GARDEN',{k:round(float(v),2) for k,v in zip(K,x)},np.round(x[n:],2),np.round(np.linalg.norm(r(x,1),axis=1)))
