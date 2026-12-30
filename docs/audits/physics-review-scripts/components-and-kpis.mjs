/* eslint-disable @typescript-eslint/no-unused-vars -- one-off audit script */
import * as P from './phys.mjs';
const g=9.80665, lin=(a,b,n)=>Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1)), f=(x,d=2)=>Number(x).toFixed(d);
const T=(id,o={})=>({...P.getDefaultTuningForPlatform(id),...o});
console.log('== kinematics independent FD LR');
for(const w of ['29er','mullet']){const G=P.getFrameGeometry(w);
 const at=s=>P.solveHorstLinkFromStrokeExact(s,G);
 for(const s of [0,6.5,13,19.5,26,32.5,45.5,52,58.5,65]){const a=at(s),e=1e-3;const fd=(at(s+e).wheelTravel_mm-at(s-e).wheelTravel_mm)/(2*e);
  const p=a.pivots_mm; // instant centre: lines main-horst & rf-rss
  const x1=p.main.x,y1=p.main.y,x2=p.horst.x,y2=p.horst.y,x3=p.rockerFrame.x,y3=p.rockerFrame.y,x4=p.rockerSeatstay.x,y4=p.rockerSeatstay.y;
  const D=(x1-x2)*(y3-y4)-(y1-y2)*(x3-x4);const A=x1*y2-y1*x2,B=x3*y4-y3*x4;const icx=(A*(x3-x4)-(x1-x2)*B)/D, icy=(A*(y3-y4)-(y1-y2)*B)/D;
  // anti-squat: chain 32t/ (12.7*32/2pi=64.7mm) & cogs 24t (48.5mm); CoG height 1100 mm above ground; CoG height/wheelbase line
  const R=G.rearWheelRadius_mm; const gy=p.axle.y-R; const rc=64.7, rs=12.7*21/(2*Math.PI);
  // upper chain line tangent: from (0,0) radius rc to axle radius rs, both on top
  const dx=p.axle.x,dy=p.axle.y,L=Math.hypot(dx,dy);const base=Math.atan2(-dy,-dx); // direction axle->bb
  const phi=Math.asin((rc-rs)/L); const ang=base+phi; // slope of chain
  const nx=-Math.sin(ang),ny=Math.cos(ang); const cxp=rc*nx, cyp=rc*ny; const slope=Math.tan(ang);
  // axle-IC line intersect chain line => IFC; anti-squat line from contact patch through IFC to front axle vertical
  const m1=(icy-p.axle.y)/(icx-p.axle.x);
  const ix=(cyp-slope*cxp-p.axle.y+m1*p.axle.x)/(m1-slope), iy=p.axle.y+m1*(ix-p.axle.x);
  const frontX=p.axle.x+1266; const sq=(iy-gy)/(ix-p.axle.x)*(1266); const AS=sq/1100*100;
  const ar=(icy-gy)/(icx-p.axle.x)*1266/1100*100;
  console.log(w,s,'wt',f(a.wheelTravel_mm,1),'LR',f(a.leverageRatio,3),'FD',f(fd,3),'dx',f(a.axleShiftX_mm,1),'IC',f(icx,0),f(icy,0),'AS%',f(AS,0),'brakeAR%',f(ar,0));}}
console.log('== air spring');
for(const [id,Smax] of [['fox38',.170],['floatX2',.065]]){const m=P.SUSPENSION_MODELS[id];
 for(const tok of [0,id=='fox38'?2:1,3,m.spring.maxTokens]){const t=T(id,{volumeTokens:tok});const sag=P.solveStaticSag(t);
  const mod=P.createSuspensionShaftPort(t).airSpringModel;const row=[0,.1,.2,.3,.5,.7,.8,.9,.95,.99].map(u=>f(mod.evaluate(u*Smax,'dynamic'),0));
  const row14=[.5,.8,.9,.95,.99].map(u=>f(mod.evaluateWithGamma(u*Smax,1.4),0)), row1=[.5,.8,.9,.95,.99].map(u=>f(mod.evaluate(u*Smax,'static'),0));
  const v=(m.spring.basePosVolume_cc-tok*m.spring.tokenVolume_cc);console.log(id,'tok',tok,'sag%',f(sag.staticSagPct),'CR',f(v/(v-m.spring.posArea_mm2*Smax)),'dyn',row.join(' '),'| g1.4',row14.join(' '),'| iso',row1.join(' '));}}
console.log('== sag vs mass / recommended');
for(const id of ['fox38','floatX2','superDeluxeCoil'])for(const kg of [55,65,75,85,95,110]){const o={riderMass_kg:kg};if(id=='superDeluxeCoil')o.coilRate_lbIn=P.recommendCoilRateForRider(kg);else o.airPsi=P.recommendAirPsiForRider(id,kg);const s=P.solveStaticSag(T(id,o));console.log(id,kg,o.airPsi??o.coilRate_lbIn,f(s.staticSagPct,1),f(s.eqShaftForce_N,0))}
console.log('== damper forces N');
for(const [id,v] of [['fox38','grip2'],['fox38','gripX2'],['floatX2'],['superDeluxeCoil']]){for(const mode of ['open','base','closed']){let t=P.getDefaultTuningForPlatform(id,75,v);const d=P.getDamperSpec(id,v).damper;if(mode!='base'){const q=(x)=>x?(mode=='open'?x.maxClicksOut:0):0;t={...t,lscClicksOut:q(d.lsc),hscClicksOut:q(d.hsc),lsrClicksOut:q(d.lsr),hsrClicksOut:q(d.hsr)}}
 const m=P.createDamperModel(d,t);console.log(id,v??'',mode,[.05,.1,.25,.5,1,2,3,4].map(x=>`${x}:${f(m.evaluate(x),0)}/${f(m.evaluate(-x),0)}`).join('  '));}}
console.log('== modal');
for(const id of ['fox38','floatX2','superDeluxeCoil']){const t=T(id),s=P.solveStaticSag(t),p=P.createSuspensionShaftPort(t),end=P.SUSPENSION_MODELS[id].end;const ms=P.computeSprungMass_kg(end,75),mu=P.getUnsprungMass_kg(end);const kin=P.createKinematicsAdapterForPlatform(id,'inFrame');
 const Fw=z=>{const k=kin.solveFromWheelCompression(z,0);return p.evaluateSpringOnly(k.stroke_m)/k.motionRatio};const e=1e-4;const k=(Fw(s.wheelSag_m+e)-Fw(s.wheelSag_m-e))/(2*e);const c=P.WHEEL_SETUP_CHASSIS_PROFILES['29er'];const kt=end=='front'?c.tyreStiffnessFront_N_m:c.tyreStiffnessRear_N_m;const ct=end=='front'?165:195;
 const MR=s.motionRatioAtSag;const D=p.damperModel.coeffs;const kr=k*kt/(k+kt);
 console.log(id,'ms',f(ms),'mu',mu,'sag%',f(s.staticSagPct),'wheelsag',f(s.wheelSag_m*1e3,1),'k_wheel dyn',f(k,0),'fs',f(Math.sqrt(kr/ms)/2/Math.PI),'Hz fu',f(Math.sqrt((k+kt)/mu)/2/Math.PI),'zc',f(D.cLsc_Ns_m/MR**2/2/Math.sqrt(k*ms)),'zr',f(D.cLsr_Ns_m/MR**2/2/Math.sqrt(k*ms)),'z hs c',f(D.cHscEff_Ns_m/MR**2/2/Math.sqrt(k*ms)),'z hs r',f(D.cHsr_Ns_m/MR**2/2/Math.sqrt(k*ms)),'wheelhop z rebound',f((D.cLsr_Ns_m/MR**2+ct)/2/Math.sqrt((k+kt)*mu)),'zt',f(ct/2/Math.sqrt(kt*mu)), 'tyre defl',f((ms+mu)*g/kt*1e3,1));}
console.log('== scenario KPIs');
for(const id of ['fox38','floatX2','superDeluxeCoil'])for(const sc of Object.keys(P.TRAIL_SCENARIOS)){const r=P.runTrailSimulation(T(id),{scenarioId:sc,riderSpeed_mps:7.5});const k=r.kpis;const v=r.slab.shaftVel_mps;let a=0,b=0;for(const x of v){a=Math.max(a,x);b=Math.min(b,x)}const w=P.getScenarioHitWindows(sc,7.5);console.log(id,sc,'peak%',f(k.peakTravelPct,1),'BO',k.bottomOutCount,'pack',f(k.packingDriftPct,1),'pkG',f(k.peakChassisAccG,1),'rms',f(k.rmsChassisAccG),'tyre',f(k.peakTyreForce_N,0),'air',f(k.airborneTime_s),'vmax',f(a),'vmin',f(b));}
