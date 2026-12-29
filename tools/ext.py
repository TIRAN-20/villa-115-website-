import numpy as np,json
from scipy.optimize import least_squares
from ba import proj
D=np.pi/180;p=json.load(open('../sol.json'))['p'];x=p['W']+.18
q=lambda y,z:(x,y,z)
K={15:([q(p['et'],p['ez1']),q(p['et'],p['ez0']),q(p['eb'],p['ez0']),q(p['eb'],p['ez1']),q(p['Hf'],p['dzs']),q(p['Hf'],p['dzn'])],[(1023,120),(1187,97),(1188,222),(1027,238),(700,180),(835,163)]),
   28:([q(p['et'],p['ez1']),q(p['et'],p['ez0']),q(p['eb'],p['ez0']),q(p['eb'],p['ez1']),q(p['Hf'],p['dzs']),q(p['Hf'],p['dzn'])],[(885,245),(1065,235),(1065,357),(888,365),(508,280),(668,272)])}
T={'wallTop':((1320,500),(1285,650)),'landIn':((1320,860),(1310,1145)),'stepTopIn':((1323,553),(1290,722)),'stepTopOut':((1520,540),(1450,715)),'step1Out':((1770,820),(1895,1090)),'step1In':((1320,820),(1305,1085)),'landOut':((1345,888),(1395,1240)),'low2':((1230,905),(1210,1210)),'facR':((1260,130),(1137,130)),'facRtop':((1258,40),(1137,100)),
 'gateL':((1335,455),(1300,625)),'colL':((860,340),(690,470)),'colLtop':((905,90),(752,150)),'railEnd':((982,185),(842,280)),'railEndB':((978,350),(840,470)),'vineL':((450,625),(68,790)),'pipe':((1055,890),(940,1187)),'wallTopL':((400,560),(20,690)),'ac':((1290,260),(1160,430)),'balc':((950,20),(808,165)),'stairL':((500,190),(285,290))}
n=len(T)
x0=np.array([13,-.5,-1.5,80*D,.1,0,1., 11,-.5,-2,80*D,.1,0,1.]+[9,0,-3]*n,float)
ks=list(T)
def r(v,f=0):
    a=[];X=v[14:].reshape(-1,3)
    for i,c in enumerate((15,28)):
        cam=v[7*i:7*i+7];e=(proj(np.array(K[c][0]),cam,1920,1440)-np.array(K[c][1]))
        g=proj(X,cam,1920,1440)-np.array([T[k][i] for k in ks]);a+=[e.ravel()/4,g.ravel()/6,[(cam[6]-.98)/.04,cam[5]/.03]]
    G=dict(zip(ks,X))
    a.append([(G['facR'][0]-x)/.05,(G['landIn'][0]-G['wallTop'][0])/.2,(G['landIn'][1]-G['landOut'][1])/.1,(G['step1In'][1]-G['step1Out'][1])/.03,(G['stepTopIn'][1]-G['stepTopOut'][1])/.03,(G['step1In'][0]-G['step1Out'][0])/.05])
    a.append((v-x0)/30);return np.concatenate([np.ravel(z) for z in a])
v=least_squares(r,x0,loss='soft_l1',x_scale='jac',max_nfev=800).x
print(np.round(v[:7],2),np.round(v[7:14],2));
for k,X in zip(ks,v[14:].reshape(-1,3)):print(k,np.round(X,2))
print('rms',np.sqrt(np.mean(r(v)**2)))
json.dump({15:list(v[:7]),28:list(v[7:14])},open('../extc.json','w'))
