"""Reads the donor bike (its STEP file converted to OBJ, one object per part) into spz.pkl:
    python parts.py donor.obj
Axes become +X forward, +Y up, +Z right, in mm. The donor files are not in the repository."""
import numpy as np,pickle,sys
P=[];V=[];F=[];name=None;off=0;tot=0
def end():
    global V,F,off
    if name is not None and F:
        v=np.array(V,np.float32);f=np.array(F,np.int64)-off-1
        P.append((name,np.c_[-v[:,2],v[:,1],v[:,0]].astype(np.float32),f.astype(np.int32)))
    off+=len(V);V=[];F=[]
for l in open(sys.argv[1]):
    c=l[0]
    if c=='v':V.append([float(x) for x in l.split()[1:]])
    elif c=='f':F.append([int(x) for x in l.split()[1:]])
    elif c=='o':end();name=l[2:].strip()
end();pickle.dump(P,open('spz.pkl','wb'));print(len(P))
