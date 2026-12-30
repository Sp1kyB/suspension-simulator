/* eslint-disable @typescript-eslint/no-unused-vars -- one-off audit script */
import {run,max,min,P} from './half.mjs';
const f=(x,d=1)=>Number(x).toFixed(d);const T=(id,o={})=>({...P.getDefaultTuningForPlatform(id),...o});
// rigid-wheel rolling envelope on 1 mm grid
const Rw=.372,dx=.001;
function env(raw,len=26){const n=Math.round(len/dx),z=new Float64Array(n+1),e=new Float64Array(n+1);for(let i=0;i<=n;i++)z[i]=raw(i*dx);const w=370;const arc=[];for(let j=-w;j<=w;j++)arc.push(Math.sqrt(Rw*Rw-(j*dx)**2)-Rw);
 for(let i=0;i<=n;i++){let m=-1e9;for(let j=-w;j<=w;j++){const k=i+j;const h=(k<0?z[0]:k>n?z[n]:z[k])+arc[j+w];if(h>m)m=h}e[i]=m}
 // light 20 mm smoothing for tread compliance / finite derivative
 const s=new Float64Array(n+1);for(let i=0;i<=n;i++){let a=0,c=0;for(let j=-10;j<=10;j++){const k=i+j;if(k>=0&&k<=n){a+=e[k];c++}}s[i]=a/c}
 const z_=d=>{const u=Math.min(n-1e-6,Math.max(0,d/dx)),i=Math.floor(u);return s[i]+(s[i+1]-s[i])*(u-i)};const dz=d=>{const u=Math.min(n-2,Math.max(1,d/dx)),i=Math.floor(u),t=u-i;const g=k=>(s[Math.min(n,k+1)]-s[Math.max(0,k-1)])/(2*dx);return g(i)*(1-t)+g(i+1)*t};return{z:z_,dz}}
const trueStep=d=>{let z=0;for(const [o,h] of [[5,.055],[9.5,.085],[14.5,.115]]){const s=.75*Math.sqrt(2*Rw*h);const ce=o+1.5*s;if(d>=o&&d<=ce)z+=h;else if(d>ce&&d<ce+.8)z+=h*.5*(1+Math.cos(Math.PI*(d-ce)/.8))}return z};
for(const [sc,raw] of [['brakingBumps',d=>P.evaluateRawTerrainElevation_m('brakingBumps',d)],['squareEdgeHits',trueStep]]){const E=env(raw);
 let lo=1e9,hi=-1e9,sl=0,lo2=1e9,hi2=-1e9,sl2=0;const a=sc=='brakingBumps'?7:4,b=sc=='brakingBumps'?11:18;const o={};for(let d=a;d<b;d+=.001){const z=E.z(d);lo=Math.min(lo,z);hi=Math.max(hi,z);sl=Math.max(sl,E.dz(d));P.sampleTerrainInto(sc,d/7.5,7.5,'front','29er',o);lo2=Math.min(lo2,o.elevation_m);hi2=Math.max(hi2,o.elevation_m);sl2=Math.max(sl2,o.velocity_mps)}
 console.log(sc,'app p-p mm',f((hi2-lo2)*1e3),'max vert vel',f(sl2,2),'| rolling wheel p-p',f((hi-lo)*1e3),'vel',f(sl*7.5,2));
 for(const [n,terr] of [['app input',null],['rolling-wheel input',E]]){const r=run({front:T('fox38'),rear:T('floatX2'),scenario:sc,dur:4,DI:1,terr});const pk=(s,S)=>{const w=r.t.map((t,i)=>[t,s[i]]).filter(([t])=>t>.6&&t<1.85).map(x=>x[1]);return w.reduce((a,b)=>a+b)/w.length-S};
 console.log('  ',n,'front peak',f(max(r.sF)),'v',f(max(r.vF),2),'pack',f(pk(r.sF,19.32)),'gpk',f(r.pk.aF),'| rear peak',f(max(r.sR)),'v',f(max(r.vR),2),'gpk',f(r.pk.aR))}}
