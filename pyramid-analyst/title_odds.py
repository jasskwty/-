"""Rough title odds for the Kuwait Premier League: Poisson goals, team strength shrunk to the league average.
Update T after each round. No home advantage, injuries or line-ups. Needs numpy."""
import numpy as np
R=np.random.default_rng(7)
# after 11 of 22: name:(W,D,L,GF,GA); Futbol24 table + Kuwait 3-2 Kazma, Qadsia 4-2 Sahel (18 Dec)
T=dict(Kuwait=(10,1,0,39,9),Qadsia=(8,1,2,22,10),Arabi=(6,3,2,22,11),Kazma=(6,2,3,21,14),Nasr=(6,1,4,18,20),Salmiya=(4,3,4,12,13),Fahaheel=(3,2,6,17,21),Tadamon=(3,2,6,13,23),Shabab=(2,3,6,12,24),Sahel=(2,2,7,8,21),Jahra=(2,2,7,9,15),Sulaib=(0,6,5,11,23))
names=list(T);A=np.array([T[n] for n in names],float)
assert (A[:,:3].sum(1)==11).all();print('W-L',A[:,0].sum()-A[:,2].sum(),'GF-GA',A[:,3].sum()-A[:,4].sum(),'draws',A[:,1].sum())
pts=A[:,0]*3+A[:,1]
mu=A[:,3].sum()/132
def run(boost=1.0,k=5,N=60000,h2h=True):
    # gamma posterior on attack and defence rates, prior worth k matches at league average; adjust for not playing yourself is ignored
    att=R.gamma(k+A[:,3]/mu,1/(k+11),(N,12));de=R.gamma(k+A[:,4]/mu,1/(k+11),(N,12))
    K,Q=0,1; att[:,Q]*=boost; de[:,Q]/=boost
    P=np.tile(pts,(N,1)); GD=np.tile(A[:,3]-A[:,4],(N,1)); w=None
    for i in range(12):
        for j in range(i+1,12):
            x=R.poisson(mu*att[:,i]*de[:,j]);y=R.poisson(mu*att[:,j]*de[:,i])
            P[:,i]+=np.where(x>y,3,x==y);P[:,j]+=np.where(y>x,3,x==y);GD[:,i]+=x-y;GD[:,j]+=y-x
            if (i,j)==(K,Q): w=(y>x,x==y,x>y); m=y-x
    S=P*1000+GD+R.random((N,12))*.5
    # tie with Kuwait: head-to-head points then goal difference; Kuwait won the first match 1-0
    tie=P[:,K]==P[:,Q]; S[:,Q]+=np.where(tie&(m>1),500,np.where(tie&(m<1),-500,0)); c=S.argmax(1)
    qw=c==Q
    return dict(title=qw.mean(),kuw=(c==K).mean(),arabi=(c==2).mean(),beat=w[0].mean(),draw=w[1].mean(),given_win=qw[w[0]].mean(),given_draw=qw[w[1]].mean(),given_loss=qw[w[2]].mean(),Kp=P[:,K].mean(),Qp=P[:,Q].mean(),tie=(P[:,K]==P[:,Q]).mean())
if __name__=='__main__':
    for b in (1,1.1,1.2,1.35): r_=run(b,5,150000);print(b,{a:round(float(v),3) for a,v in r_.items()})
