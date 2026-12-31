"""Horst-link frame solids as blended signed-distance tubes. mm, BB origin, +X fwd, +Y up, +Z right."""
import numpy as np, os, sys
from scipy.spatial import cKDTree
from scipy.interpolate import CubicSpline
from skimage.measure import marching_cubes
from kin import *
HTA=np.radians(63.9);hu=np.array([-np.cos(HTA),np.sin(HTA)])
AXF=np.array([826.,28]);CR=np.array([826-(44*np.sin(HTA)+583*np.cos(HTA)),28-(44*np.cos(HTA)-583*np.sin(HTA))])
HL=CR+8*hu;HU=HL+118*hu
class Grid:
    def __init__(s,lo,hi,h):
        s.h=h;s.lo=np.array(lo,float);s.ax=[np.arange(l,u+h,h,dtype=np.float32) for l,u in zip(lo,hi)]
        s.P=np.stack(np.meshgrid(*s.ax,indexing='ij'),-1);s.shape=s.P.shape[:3];s.Q=s.P.reshape(-1,3)
def spline(rows,n=160):
    r=np.array(rows,float);d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(r[:,:3],axis=0),axis=1))]
    return CubicSpline(d,r)(np.linspace(0,d[-1],n)) if len(r)>2 else r[0]+(r[1]-r[0])*np.linspace(0,1,n)[:,None]
def tube(G,rows,p=2.4):
    """rows: x,y,z, half-depth in side view, half-width across the bike"""
    S=spline(rows);C=S[:,:3];T=np.gradient(C,axis=0);T/=np.linalg.norm(T,axis=1)[:,None]
    _,i=cKDTree(C).query(G.Q,workers=-1);D=G.Q-C[i];t=T[i];ax=(D*t).sum(1)
    D=D-ax[:,None]*t
    w=np.cross(t,np.cross(np.array([0,0,1.]),t));w/=np.linalg.norm(w,axis=1)[:,None]
    v=np.cross(w,t);a=S[i,3];b=S[i,4]
    k=((np.abs((D*v).sum(1))/a)**p+(np.abs((D*w).sum(1))/b)**p)**(1/p)
    d=(k-1)*np.minimum(a,b);end=(i==0)|(i==len(C)-1)
    return np.where(end,np.maximum(d,np.abs(ax)-.5),d).astype(np.float32)
def cyl(G,a,b,r):
    a=np.array(a,float);b=np.array(b,float);L=np.linalg.norm(b-a);u=(b-a)/L;D=G.Q-a;s=D@u
    q=np.linalg.norm(D-s[:,None]*u,axis=1)-r;e=np.abs(s-L/2)-L/2
    return (np.minimum(np.maximum(q,e),0)+np.hypot(np.maximum(q,0),np.maximum(e,0))).astype(np.float32)
def zc(G,c,r,z0,z1):return cyl(G,(c[0],c[1],z0),(c[0],c[1],z1),r)
def U(a,b,k=12):
    h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
def cut(a,b,k=2):return -U(-a,b,k)
class Pts:
    def __init__(s,q):s.Q=np.asarray(q,float)
PROBE=None
def grid(*a):return Pts(PROBE) if PROBE is not None else Grid(*a)
def mesh(G,d):
    if PROBE is not None:return d
    v,f,_,_=marching_cubes(d.reshape(G.shape),0,spacing=(G.h,)*3);return v+G.lo,f[:,::-1]
def front(h):
    G=grid((-150,-60,-62),(575,700,62),h)
    ht=cyl(G,(*(HL),0),(*(HU),0),27)
    dt=tube(G,[(506,592,0,40,27),(440,500,0,36,27),(300,300,0,34,29),(170,130,0,34,32),(80,38,0,31,35),(0,2,0,26,36)],2.9)
    tt=tube(G,[(474,628,0,27,24),(330,568,0,21,24),(130,484,0,17,22),(-20,425,0,16,20),(-84,412,0,17,19)],2.7)
    sa=np.radians(75.4);sd=np.array([-np.cos(sa),np.sin(sa)]);s0=np.array([-62.,356.])
    st=cyl(G,(*s0,0),(*(s0+sd*118),0),18.5)
    d=U(ht,dt,34);d=U(d,tt,26);d=U(d,st,24)
    gus=tube(G,[(430,560,0,24,11),(462,590,0,30,14)]);d=U(d,gus,24)
    bb=zc(G,BB,24,-36.5,36.5);d=U(d,bb,12)
    base=tube(G,[(70,40,0,30,34),(20,48,0,28,33),(-20,56,0,20,31),(-54,62,0,15,30)],2.8);d=U(d,base,18)
    d=U(d,tube(G,[(-8,8,0,20,30),(-50,56,0,14,29)]),14)
    d=U(d,zc(G,M,17,-31,31),10)
    for s in(-1,1):
        w=tube(G,[(30,58,s*28,24,10),(-8,112,s*45,24,7.5),(-38,200,s*46,20,7),(-66,280,s*43.5,21,7),(-66,335,s*37,20,8),(-68,385,s*17,17,10)],2.6)
        d=U(d,w,12);d=U(d,zc(G,RF,21,*sorted((s*36,s*51))),6)
        d=U(d,zc(G,SL,16,*sorted((s*17,s*42))),12)
    # keep-outs: the shock tunnel, tyre at full travel, seat post, head tube, shells and pivot bores
    d=cut(d,tube(G,[(*(SL+(SL-SU0)*.06),0,18,16.5),(*SL,0,20,16.5),(-15,130,0,31,31),(-16,150,0,33,34.5),(-21,240,0,33,34.5),(-23,322,0,29,34)],3.2),5)
    d=cut(d,tube(G,[(-14,95,-36,15,9.5),(-22,190,-36,16,9.5),(-24,215,-34,15,9)],4),3)
    d=cut(d,tube(G,[(-27.5,333,0,20,34),(-12,313,0,20,34),(-5,290,0,20,34)]),4)
    for s in np.linspace(0,65,6):
        A=at_stroke(s)['AX'];D=G.Q-np.array([*A,0]);r=np.hypot(D[:,0],D[:,1])-346
        d=cut(d,np.hypot(np.maximum(r,0),D[:,2])-35,3)
    d=cut(d,cyl(G,(*(s0-sd*10),0),(*(s0+sd*160),0),15.8),.6)
    d=cut(d,cyl(G,(*(HL-hu*5),0),(*(HU+hu*5),0),22),.6)
    d=cut(d,zc(G,BB,18,-60,60),.6);d=cut(d,zc(G,M,7,-60,60),.6);d=cut(d,zc(G,RF,8,-70,70),.6);d=cut(d,zc(G,SL,5,-70,70),.6)
    return mesh(G,d)
# brake mount tabs: 29er, mullet
TABS=(([(-396,84,-76,10,4.5),(-411,100,-76,6,3.5)],[(-374,108,-71,10,5),(-387,119,-69,6,3.5)]),())
def stay(which,s,h):
    if which=='cs':
        G=grid((-460,-45,min(s*20,s*98)),(-25,105,max(s*20,s*98)),h)
        dr=1 if s>0 else 0
        d=tube(G,[(-55,62,s*39.5,15,6.5),(-105,44-6*dr,s*42.5,14,7),(-190,22-6*dr,s*50,13.5,8),(-300,8-2*dr,s*68,12,8),(-365,8,s*80,11.5,7),(-426,14,s*86,11,5)],2.7)
        d=U(d,zc(G,M,17.5,*sorted((s*32.5,s*46))),6);d=U(d,zc(G,H0,13,*sorted((s*83,s*91))),5)
        d=cut(d,zc(G,M,8,-99,99),.6);d=cut(d,zc(G,H0,5,-99,99),.6)
    else:
        G=grid((-470,-10,min(s*25,s*98)),(-180,300,max(s*25,s*98)),h)
        d=tube(G,[(AX0[0]+3,AX0[1]+4,s*78,17,4.5),(-405,68,s*77,13,6),(-330,150,s*64,11.5,7.5),(-262,222,s*49,11.5,7),(-210,269.2,s*45,13,5.5)],2.7)
        d=U(d,zc(G,AX0,16,*sorted((s*74,s*82))),6);d=U(d,zc(G,H0,12,*sorted((s*74,s*82))),6)
        d=U(d,zc(G,RS0,15.5,*sorted((s*38.5,s*51))),6)
        if s<0:
            for q in TABS[bool(AX0[1]<20)]:d=U(d,tube(G,q),7)
        d=cut(d,zc(G,AX0,8,-99,99),.6);d=cut(d,zc(G,H0,5,-99,99),.6);d=cut(d,zc(G,RS0,7,-99,99),.6)
    return mesh(G,d)
def mullet_stay(s,h):
    global AX0
    AX0=np.array([-435.,9.]);return stay('ss',s,h)
def rocker(s,h):
    G=grid((-235,225,min(s*50,s*64)),(-5,360,max(s*50,s*64)),h);z=s*57
    A=lambda a,b,ra,rb,m=None:tube(G,[(*a,z,ra,4.2),*( [(*m,z,(ra+rb)/2-1,4.2)] if m is not None else []),(*b,z,rb,4.2)],4)
    d=U(A(RS0,RF,12,16,(-145,261)),A(RF,SU0,15,11),12);d=U(d,A(RS0,SU0,8,8,(-120,322)),12)
    for c,r in((RS0,16.5),(RF,22),(SU0,14)):d=U(d,zc(G,c,r,*sorted((s*52.5,s*61.5))),4)
    for c,r in((RS0,7),(RF,8),(SU0,5)):d=cut(d,zc(G,c,r,-99,99),.6)
    return mesh(G,d)
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor as E
    h=float(sys.argv[1]);J={'front':(front,(h,))}
    for s,n in((1,'R'),(-1,'L')):
        J['cs'+n]=(stay,('cs',s,h*.75));J['ss'+n]=(stay,('ss',s,h*.75));J['rocker'+n]=(rocker,(s,h*.5));J['ss'+n+'m']=(mullet_stay,(s,h*.75))
    with E(3,max_tasks_per_child=1) as ex:   # a fresh process per part: mullet_stay moves AX0
        R={k:ex.submit(f,*a) for k,(f,a) in J.items()}
        out={}
        for k,r in R.items():v,f=r.result();out[k+'_v']=v.astype(np.float32);out[k+'_f']=f;print(k,len(f))
    np.savez(os.path.join(os.path.dirname(os.path.abspath(__file__)),'frame.npz'),**out)
