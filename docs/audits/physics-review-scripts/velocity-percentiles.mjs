import {P} from './half.mjs';
for(const id of ['fox38','floatX2','superDeluxeCoil']){const r=P.runTrailSimulation(P.getDefaultTuningForPlatform(id),{scenarioId:'mixedEnduro',riderSpeed_mps:7.5});const S=P.SUSPENSION_MODELS[id].maxStroke_m;
const v=[...r.slab.shaftVel_mps].filter((x,i)=>r.slab.time_s[i]>1&&r.slab.time_s[i]<10);const p=(a,q)=>a.sort((x,y)=>x-y)[Math.floor(a.length*q)];
const c=v.filter(x=>x>.005).map(x=>x/S*100),b=v.filter(x=>x<-.005).map(x=>-x/S*100);console.log(id,'comp %/s median',p(c,.5).toFixed(0),'p95',p(c,.95).toFixed(0),'reb median',p(b,.5).toFixed(0),'p95',p(b,.95).toFixed(0))}
