import {run,riderNom,max,min,P} from './half.mjs';
const f=(x,d=1)=>Number(x).toFixed(d);const T=(id,o={})=>({...P.getDefaultTuningForPlatform(id),...o});
const which=process.argv[2];const rearId=process.argv[3]||'floatX2';
const sc=which;const dur=5.5;
const q={};for(const id of ['fox38',rearId]){const r=P.runTrailSimulation(T(id),{scenarioId:sc,riderSpeed_mps:7.5});const n=Math.floor(dur*500);q[id]={s:max([...r.slab.strokePct].slice(0,n)),v:max([...r.slab.shaftVel_mps].slice(0,n)),vr:min([...r.slab.shaftVel_mps].slice(0,n)),slab:r.slab}}
const pg=(id)=>max([...q[id].slab.sprungAccG].slice(0,2750).map(Math.abs));
console.log(sc,'APP quarter  front peak%',f(q.fox38.s),'v',f(q.fox38.v,2),f(q.fox38.vr,2),'pkG',f(pg('fox38')),'| rear',f(q[rearId].s),'v',f(q[rearId].v,2),f(q[rearId].vr,2),'pkG',f(pg(rearId)));
for(const [name,o] of [['DI=1 rigid (must equal app)',{DI:1}],['DI=0.35 rigid',{DI:.35}],['rider sprung 2.75Hz',{rider:riderNom()}],['rider sprung 1.5Hz',{rider:riderNom(1.5,.5)}],['rider sprung 5.5Hz',{rider:riderNom(5.5,.35)}]]){
 const r=run({front:T('fox38'),rear:T(rearId),scenario:sc,dur,...o});
 let e=0;if(o.DI===1){const s=q.fox38.slab;for(let i=0;i<r.t.length&&i<s.sampleCount;i++)e=Math.max(e,Math.abs(r.sF[i]-s.strokePct[i]))}
 console.log(sc,name.padEnd(28),'front',f(max(r.sF)),'v',f(max(r.vF),2),f(min(r.vF),2),'pkG',f(r.pk.aF),'| rear',f(max(r.sR)),'v',f(max(r.vR),2),f(min(r.vR),2),'pkG',f(r.pk.aR),'| riderG',f(r.pk.ar),'pitch',f(min(r.th)),f(max(r.th)),o.DI===1?'maxdiff front %stroke '+f(e,3):'');}
