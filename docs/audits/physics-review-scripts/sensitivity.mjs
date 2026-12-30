/* eslint-disable @typescript-eslint/no-unused-vars -- one-off audit script */
import {P,max,min} from './half.mjs';
const f=(x,d=1)=>Number(x).toFixed(d);const T=(id,o={})=>({...P.getDefaultTuningForPlatform(id),...o});
const R=(id,sc,o={})=>P.runTrailSimulation(T(id,o),{scenarioId:sc,riderSpeed_mps:7.5});
const S=k=>`pk${f(k.peakTravelPct)} BO${k.bottomOutCount} pack${f(k.packingDriftPct)} g${f(k.peakChassisAccG)} rms${f(k.rmsChassisAccG,3)} tyre${f(k.peakTyreForce_N,0)} air${f(k.airborneTime_s,2)}`;
console.log('-- gamma');for(const id of ['fox38','floatX2'])for(const gm of [1,1.2,1.3,1.4]){P.SUSPENSION_MODELS[id].spring.gammaDynamic=gm;console.log(id,gm,'drop',S(R(id,'bigDrop').kpis),'| sq',S(R(id,'squareEdgeHits').kpis),'| berm',S(R(id,'bermsGOuts').kpis));P.SUSPENSION_MODELS[id].spring.gammaDynamic=1.2}
console.log('-- tyre k');const c=P.WHEEL_SETUP_CHASSIS_PROFILES['29er'];for(const k of [60000,85000,110000]){const a=c.tyreStiffnessFront_N_m,b=c.tyreStiffnessRear_N_m;c.tyreStiffnessFront_N_m=k;c.tyreStiffnessRear_N_m=k;for(const id of ['fox38','floatX2'])console.log(id,k,'sq',S(R(id,'squareEdgeHits').kpis),'| bb',S(R(id,'brakingBumps').kpis));c.tyreStiffnessFront_N_m=a;c.tyreStiffnessRear_N_m=b}
console.log('-- hbo/bumper');for(const h of [1,3,5]){const r=R('superDeluxeCoil','bigDrop',{hboPosition:h});const i=r.slab;console.log('HBO',h,S(r.kpis),'max HBO N',f(max(i.hboForce_N),0),'max spring+bumper N',f(max(i.springForce_N),0))}
console.log('-- 5 tokens');for(const n of [0,2,5])console.log(n,S(R('fox38','bigDrop',{volumeTokens:n}).kpis));
