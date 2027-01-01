"""Fit a compact GameKit controller on procedural joint-drive demonstrations.
Run from repo root with Python and numpy, OPENBLAS_NUM_THREADS=1.
"""
import json
import numpy as np

rng=np.random.default_rng(7021)
rows=[]
for i in range(640):
    form=i%4
    load,charge,height,reach=rng.random(4)
    # phase from anticipation (-1) through contact (+1) to release (+2)
    pose=np.zeros(5)
    vel=np.zeros(5)
    for u in np.linspace(-1,2,61):
        def ramp(x):
            x=np.clip(x,0,1)
            return x*x*(3-2*x)
        draw=ramp(1+u)*(1-ramp((u+.1)/.65))
        extend=ramp((u+.18)/.9)*(1-ramp((u-1)/.92))
        drive=ramp(1+u)*(1-ramp(u-1))
        # retract, extend, torso shift, side sweep, lift
        goal=np.array([draw*(.48+.34*charge),drive,
            extend*([.61,.94,.53,.98][form]+.14*load+.15*reach)-draw*(.21+.12*charge),
            [0.12,.04,.52,.31][form]*(draw-.4*extend),
            (.34+.34*height)*draw+.08*extend])
        vel=.42*vel+(.28+.07*load)*(goal-pose)
        pose+=vel
        rows.append([u,load,charge,height,reach,*np.eye(4)[form],*pose])
data=np.array(rows).reshape(640,61,-1)
train=data[:560].reshape(-1,14)
test=data[560:].reshape(-1,14)
mean=train[:,:9].mean(0)
scale=train[:,:9].std(0)
def design(d):
    x=(d[:,:9]-mean)/scale
    return np.c_[x,np.ones(len(x))]
X=design(train)
Y=train[:,9:]
# tanh MLP, Adam then least squares on final readout
A=rng.normal(0,.35,(10,40))
B=rng.normal(0,.1,(41,5))
m=[0,0]
v=[0,0]
for step in range(1,4501):
    idx=rng.integers(len(X),size=256)
    x=X[idx]
    h=np.tanh(x@A)
    h1=np.c_[h,np.ones(len(h))]
    err=h1@B-Y[idx]
    for j,(p,g) in enumerate([(A,x.T@((err@B[:-1].T)*(1-h*h))),(B,h1.T@err)]):
        m[j]=.9*m[j]+.1*g
        v[j]=.999*v[j]+.001*g*g
        p-=.005*m[j]/(np.sqrt(v[j])+1e-7)
def layer(d):
    return np.c_[np.tanh(design(d)@A),np.ones(len(d))]
B=np.linalg.lstsq(layer(train),Y,rcond=None)[0]
pred=layer(test)@B
print('held out absolute error mean and max',np.abs(pred-test[:,9:]).mean(0),np.abs(pred-test[:,9:]).max(0))
net={k:val.round(7).tolist() for k,val in dict(mean=mean,scale=scale,hidden=A.T,weights=B.T).items()}
with open('src/drive.json','w') as f:json.dump(net,f,separators=(',',':'))
