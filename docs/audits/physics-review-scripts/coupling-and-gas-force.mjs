/* eslint-disable @typescript-eslint/no-unused-vars -- one-off audit script */
import {run,riderNom,max,min,P} from './half.mjs';
const f=(x,d=2)=>Number(x).toFixed(d);const T=(id,o={})=>({...P.getDefaultTuningForPlatform(id),...o});
// does tuning one end change the other? (reference model vs app)
const base=run({front:T('fox38'),rear:T('floatX2'),scenario:'squareEdgeHits',dur:4,rider:riderNom()});
for(const [n,fr,re] of [['rear LSR+HSR closed',T('fox38'),T('floatX2',{lsrClicksOut:0,hsrClicksOut:0})],['rear 225 psi',T('fox38'),T('floatX2',{airPsi:225})],['fork HSC+LSC closed',T('fox38',{hscClicksOut:0,lscClicksOut:0}),T('floatX2')],['fork 110 psi',T('fox38',{airPsi:110}),T('floatX2')]]){const r=run({front:fr,rear:re,scenario:'squareEdgeHits',dur:4,rider:riderNom()});const dm=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));console.log(n,'max change in fork stroke %',f(dm(r.sF,base.sF),1),'rear stroke %',f(dm(r.sR,base.sR),1),'peak F/R',f(max(r.sF),1),f(max(r.sR),1))}
console.log('base',f(max(base.sF),1),f(max(base.sR),1));
// IFP gas force on coil: sag shift
for(const [p,d] of [[200,10],[250,10],[300,10]]){const F=p*6894.76*Math.PI/4*(d/1000)**2;console.log('IFP',p,'psi',d,'mm rod',f(F,0),'N -> sag',f((1329-F)/61294*1000-2,1),'mm',f(((1329-F)/61.294-2)/65*100,1),'%')}
const ms=51.99*9.80665;for(const [n,lr,st] of [['app',2.606,65],['Nomad6 linear',3.05-.8*.3,65],['Enduro linear',3.3-.9*.3,60]])console.log(n,'LR@30%',f(lr),'shaft N',f(lr*ms,0),'lb/in for 30% with 2mm preload',f(lr*ms/(st*.3+2)/1e-3/175.1268,0));
// fork bushing: moment-arm amplified
const W=32.81*9.80665+0,Nn=(32.81+3.85)*9.80665*Math.cos(63.9*Math.PI/180);console.log('N perp',f(Nn,0),'app fric',f(.05*Nn,1),'with overhang 0.30-0.35/bush 0.13-0.15',f(.05*Nn*(2*.3+.15)/.15,0),f(.05*Nn*(2*.35+.13)/.13,0));
