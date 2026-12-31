import numpy as np
BB=np.array([0.,0]);M=np.array([-55.,62]);RF=np.array([-75.,279.7]);SL=np.array([-13.4342,103.0305])
H0=np.array([-426.,14]);RS0=np.array([-210.,269.2]);SU0=np.array([-27.5,332.6]);AX0=np.array([-440.,28])
def rot(a):c,s=np.cos(a),np.sin(a);return np.array([[c,-s],[s,c]])
def ang(v):return np.arctan2(v[1],v[0])
Lc=np.linalg.norm(H0-M);Ls=np.linalg.norm(RS0-H0)
def pose(th):   # rocker rotation (rad, negative = clockwise)
    RS=RF+rot(th)@(RS0-RF);SU=RF+rot(th)@(SU0-RF)
    d=RS-M;D=np.linalg.norm(d);a=(Lc**2-Ls**2+D**2)/(2*D);h=np.sqrt(Lc**2-a*a);u=d/D;n=np.array([-u[1],u[0]])
    H=min((M+a*u+s*h*n for s in(1,-1)),key=lambda q:np.linalg.norm(q-H0)+abs(ang(q-M)-ang(H0-M)) if 0 else -((q-M)[0]*(RS-M)[1]-(q-M)[1]*(RS-M)[0])*np.sign(((H0-M)[0]*(RS0-M)[1]-(H0-M)[1]*(RS0-M)[0])))
    ss=ang(RS-H)-ang(RS0-H0);AX=H+rot(ss)@(AX0-H0)
    return dict(th=th,RS=RS,SU=SU,H=H,AX=AX,ss=ss,cs=ang(H-M)-ang(H0-M),shock=np.linalg.norm(SU-SL))
def at_stroke(s):
    lo,hi=-1.2,0.
    for _ in range(60):
        m=(lo+hi)/2
        if 230-pose(m)['shock']<s:hi=m
        else:lo=m
    return pose(lo)
if __name__=='__main__':
    for s in(0,20,40,65):
        p=at_stroke(s);print(s,{k:np.round(v,2).tolist() for k,v in p.items()},'tyre front x at y=100,200,280,330:',[round(float(p['AX'][0]+np.sqrt(max(0,371**2-(y-p['AX'][1])**2))),1) for y in(100,200,280,330)], 'cs angle wrap ok')
