/* eslint-disable @typescript-eslint/no-unused-vars -- one-off audit script */
// Independent coupled model: frame heave+pitch, front+rear unsprung, optional sprung rider (heave+pitch on legs/arms).
import * as P from './phys.mjs';
const g=9.80665,L=1.266,xR=-0.44,xF=0.826;
export function buildEnd(t){const m=P.SUSPENSION_MODELS[t.platformId],end=m.end,c=P.WHEEL_SETUP_CHASSIS_PROFILES['29er'];
 const kin=P.createKinematicsAdapterForPlatform(t.platformId,'inFrame','29er');
 return {t,end,Smax:m.maxStroke_m,kin,scr:P.createKinematicsScratch(),port:P.createSuspensionShaftPort(t),fs:P.createMutableShaftForceBreakdown(),mu:P.getUnsprungMass_kg(end),ms:P.computeSprungMass_kg(end,t.riderMass_kg),kt:end==='front'?c.tyreStiffnessFront_N_m:c.tyreStiffnessRear_N_m,ct:end==='front'?165:195,sag:P.solveStaticSag(t),x:end==='front'?xF:xR}}
export function run({front,rear,scenario,v=7.5,DI=null,rider=null,dur,h=1/8000,lag=true,rate=500,terr=null}){
 const F=buildEnd(front),R=buildEnd(rear);const M=F.ms+R.ms;const xc=(F.ms*xF+R.ms*xR)/M;const aF=xF-xc,aR=xR-xc;
 const mode=rider?'rider':'rigid';
 let mf,If,lF,lR,mr,Ir,xr,xfr,lleg,larm,rleg,rarm,kl,cl,ka,ca;
 if(!rider){mf=M;If=DI*M*(aF*-aR);lF=aF;lR=aR;}
 else{mr=rider.m;mf=M-mr;xfr=rider.xf;xr=(M*xc-mf*xfr)/mr;If=rider.If;Ir=rider.Ir;lF=xF-xfr;lR=xR-xfr;lleg=0-xfr;larm=rider.xh-xfr;rleg=0-xr;rarm=rider.xh-xr;({kl,cl,ka,ca}=rider);}
 const tau=L/v; const tf={elevation_m:0,velocity_mps:0,externalG:0},tr={...tf};
 const samp=(tt,end,o)=>{if(terr){const d=v*Math.max(0,tt);o.elevation_m=terr.z(d);o.velocity_mps=v*terr.dz(d);o.externalG=P.evaluateExternalG(scenario,Math.max(0,tt),v,end);return}P.sampleTerrainInto(scenario,Math.max(0,tt),v,end,"29er",o)};
 samp(0,'front',tf);const z0=tf.elevation_m;
 // state: zf,th,zuF,zuR,zr,phi + velocities; coordinates are displacement of frame at axle stations relative to quarter-bike equilibrium
 const n=6;const y=new Float64Array(12);
 y[0]=0;y[2]=z0+F.sag.eqUnsprungZ_m;y[3]=z0+R.sag.eqUnsprungZ_m;
 const off={F:z0+F.sag.eqSprungZ_m,R:z0+R.sag.eqSprungZ_m};
 let Fh0=0,Fl0=0; if(rider){Fh0=mr*g*(xr)/(rider.xh);Fl0=mr*g-Fh0;}
 const o={};
 // F-08: fork length used up when the wheel rises dz in the frame and the frame pitches th. Forces on the frame follow by virtual work.
 const H0=F.kin.hta_rad,a0=F.sag.staticSag_m*Math.cos(H0),S=(dz,th)=>(dz-a0*th)/Math.sin(H0-th),e=1e-6;
 // F-06: how far the rear axle moves forward per metre of travel, by differences of the exact pivots
 const axX=u=>P.solveHorstLinkFromWheelTravelExact(u*1e3).pivots_mm.axle.x/1e3,axS=Array.from({length:170},(_,i)=>(axX((i+1)/1e3)-axX(i/1e3))*1e3);
 const axleSlope=u=>{const k=Math.min(Math.max(u*1e3-0.5,0),168.999),i=Math.floor(k);return axS[i]+(k-i)*(axS[i+1]-axS[i])};
 function der(t,y,d){samp(t,'front',tf);samp(lag?t-tau:t,'rear',tr);tr.externalG=P.evaluateExternalG(scenario,Math.max(0,t),v,'rear'); // whole-bike load: no wheelbase delay (#161)
  for(let i=0;i<n;i++)d[i]=y[n+i];
  const end=(E,ter,lx,zu,vu,offE)=>{const zs=offE+y[0]+lx*y[1],vs=y[6]+lx*y[7];
   // F-06: the tyre is squeezed square to the ground, so on the way up it also pushes the axle back
   const a=Math.atan(ter.velocity_mps/v),ca=Math.cos(a),ft=ca*P.evaluateTyreForce((ter.elevation_m-zu)*ca,(ter.velocity_mps-vu)*ca,E.kt,E.ct),push=-ft*Math.tan(a);
   const dz=zu-zs,dv=vu-vs,th=y[1];E.ft=ft;
   if(E===F){const sz=(S(dz+e,th)-S(dz-e,th))/(2*e),st=(S(dz,th+e)-S(dz,th-e))/(2*e),H=H0-th;E.s=S(dz,th);E.v=sz*dv+st*y[7];
    const across=ft*Math.cos(H)+push*Math.sin(H),up=across*0.24/0.14;E.port.evaluateInto(E.s,E.v,Math.abs(up)+Math.abs(up+across),E.fs);
    E.fw=E.fs.total_N*sz+push/Math.tan(H);E.q=E.fw*st/sz;}
   else{E.kin.solveFromWheelCompressionInto(dz,dv,E.scr);E.s=E.scr.stroke_m;E.v=E.scr.shaftVel_mps;E.port.evaluateInto(E.s,E.v,0,E.fs);E.fw=E.fs.total_N/E.scr.motionRatio-push*axleSlope(dz);}
   return (ft-E.fw)/E.mu-g};
  d[8]=end(F,tf,lF,y[2],y[8],off.F);d[9]=end(R,tr,lR,y[3],y[9],off.R);
  const gF=F.ms*g*tf.externalG,gR=R.ms*g*tr.externalG; // same external load input as the app, per end
  let Fz=F.fw+R.fw-mf*g,Mz=F.fw*lF-F.q+R.fw*lR;
  if(!rider){Fz-=gF+gR;Mz-=gF*lF+gR*lR;}
  else{const leg=Math.max(-Infinity,Fl0-kl*((y[4]+rleg*y[5])-(y[0]+lleg*y[1]))-cl*((y[10]+rleg*y[11])-(y[6]+lleg*y[7])));const L1=Math.max(0,leg);
   const arm=Fh0-ka*((y[4]+rarm*y[5])-(y[0]+larm*y[1]))-ca*((y[10]+rarm*y[11])-(y[6]+larm*y[7]));
   const gT=gF+gR; const fr=mr/M; Fz-=L1+arm+gT*(1-fr);Mz-=L1*lleg+arm*larm; // braking/cornering load shared by mass
   if(gF||gR){const Mex=(gF*(xF-xc)+gR*(xR-xc));Mz-=Mex;}
   d[10]=(L1+arm-mr*g-gT*fr)/mr;d[11]=(L1*rleg+arm*rarm)/Ir;}
  // The fork wheel rolls back 1/tan(HTA) per metre it rises in the frame (F-07): 3x3 mass matrix, Cramer's rule
  const J=F.mu/Math.tan(F.kin.hta_rad)**2,A=[[mf+J,J*lF,-J],[J*lF,If+J*lF*lF,-J*lF],[-J,-J*lF,F.mu+J]],b=[Fz,Mz,d[8]*F.mu];
  const det3=m=>m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1])-m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0])+m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0]);
  const D=det3(A),sol=c=>det3(A.map((row,i)=>row.map((x,j)=>j===c?b[i]:x)))/D;d[6]=sol(0);d[7]=sol(1);d[8]=sol(2);
 }
 const N=Math.round(dur/h),k1=new Float64Array(12),k2=new Float64Array(12),k3=new Float64Array(12),k4=new Float64Array(12),yt=new Float64Array(12);
 const every=Math.round(1/(rate*h));const out={t:[],sF:[],sR:[],vF:[],vR:[],aF:[],aR:[],ar:[],th:[],tyF:[],tyR:[]};
 let pk={aF:0,aR:0,ar:0};
 for(let i=0;i<=N;i++){const t=i*h;der(t,y,k1);const accF=(k1[6]+lF*k1[7])/g,accR=(k1[6]+lR*k1[7])/g,ar=(k1[10]||0)/g;pk.aF=Math.max(pk.aF,Math.abs(accF));pk.aR=Math.max(pk.aR,Math.abs(accR));pk.ar=Math.max(pk.ar,Math.abs(ar));
  if(i%every===0){out.t.push(t);out.sF.push(F.s/F.Smax*100);out.sR.push(R.s/R.Smax*100);out.vF.push(F.v);out.vR.push(R.v);out.aF.push(accF);out.aR.push(accR);out.ar.push(ar);out.th.push(y[1]*180/Math.PI);out.tyF.push(F.ft);out.tyR.push(R.ft)}
  for(let j=0;j<12;j++)yt[j]=y[j]+h/2*k1[j];der(t+h/2,yt,k2);for(let j=0;j<12;j++)yt[j]=y[j]+h/2*k2[j];der(t+h/2,yt,k3);for(let j=0;j<12;j++)yt[j]=y[j]+h*k3[j];der(t+h,yt,k4);
  for(let j=0;j<12;j++)y[j]+=h/6*(k1[j]+2*k2[j]+2*k3[j]+k4[j]);}
 return {...out,pk,F,R};}
export const riderNom=(fz=2.75,zeta=0.37,If=0.9,Ir=8)=>{const m=74;const k=m*(2*Math.PI*fz)**2;return{m,xf:0.15,If,Ir,xh:0.5,kl:k*0.85,cl:2*zeta*Math.sqrt(k*m)*0.85,ka:k*0.15,ca:2*zeta*Math.sqrt(k*m)*0.15}};
export const max=a=>a.reduce((p,x)=>Math.max(p,x),-1e9),min=a=>a.reduce((p,x)=>Math.min(p,x),1e9);
export {P};
