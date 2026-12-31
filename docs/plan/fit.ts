// Fits SNOWPACK in powder-score.ts to Ontario winters and cross-validates by leaving out one season at a time.
// Data: NOAA GHCN-Daily, one CSV per station id below:
//   https://noaa-ghcn-pds.s3.amazonaws.com/csv/by_station/<ID>.csv
// Run: node --experimental-strip-types fit.ts <folder with the CSVs>   (about 1 minute)
import { readFileSync } from "node:fs";
import { newState, stepSnowpack } from "./powder-score.ts";
const names:any={CAN06111769:"Coldwater Warminster",CAN06117684:"Shanty Bay",CAN06115811:"Orillia Brain",CAN06114979:"Markdale",CAN06118240:"Thornbury",CAN06110556:"Barrie Landfill",CAN06119055:"Udora",CAN06142400:"Fergus Shand Dam",CAN06142402:"Fergus MOE",CAN06110480:"Baldwin",CAN0615S001:"Toronto North York",CAN06158731:"Toronto Pearson"};
const dir=process.argv[2]; const iso=(d:Date)=>d.toISOString().slice(0,10).replace(/-/g,"");
type Day={tx:number,tn:number,snow:number,rain:number,obs:number|null,i:number}; type Win={st:string,season:number,days:Day[]};
const wins:Win[]=[];
for(const st in names){const m=new Map<string,any>();
 for(const l of readFileSync(`${dir}/${st}.csv`,"utf8").split("\n")){const c=l.split(",");if(c[1]<"20071101"||c[5])continue;let o=m.get(c[1]);if(!o)m.set(c[1],o={});o[c[2]]=+c[3];}
 for(let y=2007;y<=2025;y++){const days:Day[]=[];let miss=0,no=0;
  for(let i=0;i<151;i++){const o=m.get(iso(new Date(Date.UTC(y,10,1+i))))??{};
   if(o.TMAX==null||o.TMIN==null||o.PRCP==null||o.SNOW==null)miss++;
   const snow=(o.SNOW??0)/10;const p=days[i-1];
   days.push({tx:(o.TMAX??(p?p.tx*10:0))/10,tn:(o.TMIN??(p?p.tn*10:0))/10,snow,rain:Math.max(0,(o.PRCP??0)/10-snow),obs:o.SNWD==null?null:o.SNWD/10,i});if(o.SNWD!=null)no++;}
  if(miss<=5&&no>=130)wins.push({st,season:y,days});}}
const run=(w:Win,p:any,from=0,h0=0)=>{const s=newState();s.natDepth=h0;s.natSwe=h0*2.2;const out:number[]=[];
 for(let k=from;k<w.days.length;k++){const d=w.days[k];const mid=(d.tx+d.tn)/2,a=(d.tx-d.tn)/2;
  for(let h=0;h<24;h++)stepSnowpack(s,mid+a*Math.cos((h-15)*Math.PI/12),d.snow/24,d.snow/24,p);out.push(s.natDepth);}return out;};
const met=(o:number[],m:number[])=>{const n=o.length,b=o.reduce((a,x)=>a+x,0)/n;let ae=0,se=0,st=0,bi=0;o.forEach((x,i)=>{ae+=Math.abs(m[i]-x);se+=(m[i]-x)**2;st+=(x-b)**2;bi+=m[i]-x});return{n,mae:+(ae/n).toFixed(2),rmse:+Math.sqrt(se/n).toFixed(2),bias:+(bi/n).toFixed(2),r2:+(1-se/st).toFixed(3)}};
const ev=(ws:Win[],p:any)=>{const o:number[]=[],m:number[]=[];for(const w of ws){const r=run(w,p);w.days.forEach((d,i)=>{if(d.obs!=null&&i>=30){o.push(d.obs);m.push(r[i])}})}return met(o,m)};

const lo=[1,-1,.001,120,0],hi=[12,2.5,.08,450,3];const P=(v:number[])=>({ddf:v[0],t0:v[1],settle:v[2],rhoMax:v[3],load:v[4]});
const fit=(tr:Win[])=>{let seed=11;const R=()=>(seed=(seed*16807)%2147483647)/2147483647;let b=[4,.5,.015,250,.5],e=ev(tr,P(b)).rmse,sc=1;
 for(let i=0;i<600;i++){if(i>200)sc=Math.max(.04,1-(i-200)/380);const c=b.map((x,j)=>{const w=(hi[j]-lo[j])*sc;return i<200?lo[j]+R()*(hi[j]-lo[j]):Math.min(hi[j],Math.max(lo[j],x+(R()-.5)*w*.6))});const q=ev(tr,P(c)).rmse;if(q<e){e=q;b=c}}return P(b)};
const seasons=[...new Set(wins.map(w=>w.season))].sort();
const O:number[]=[],M:number[]=[],C:number[]=[];const L:any={1:[[],[],[]],3:[[],[],[]],7:[[],[],[]]};const per:any={};
console.log("winters",wins.length,"stations",new Set(wins.map(w=>w.st)).size,"seasons",seasons.length);
for(const y of seasons){const tr=wins.filter(w=>w.season!==y),te=wins.filter(w=>w.season===y);const p=fit(tr);
 for(const w of te){const r=run(w,p);const same=tr.filter(x=>x.st===w.st);
  w.days.forEach((d,i)=>{if(d.obs==null||i<30)return;const c=same.map(x=>x.days[i].obs).filter(x=>x!=null) as number[];if(c.length<2)return;O.push(d.obs);M.push(r[i]);C.push(c.reduce((a,x)=>a+x,0)/c.length)});
  for(const l of [1,3,7])for(let k=30;k+l<w.days.length;k+=3){const x=w.days[k].obs,z=w.days[k+l].obs;if(x==null||z==null)continue;L[l][0].push(z);L[l][1].push(x);L[l][2].push(run({...w,days:w.days.slice(0,k+l+1)},p,k+1,x)[l-1])}}}
console.log("LOSO season-long: model",met(O,M),"\nseasonal average",met(O,C));
for(const l of [1,3,7])console.log("lead",l,"persistence",met(L[l][0],L[l][1]),"model",met(L[l][0],L[l][2]));
const F=fit(wins);console.log("FINAL",F,"in-sample",ev(wins,F));
for(const st in names){const t=wins.filter(w=>w.st===st);if(t.length)console.log(names[st],t.length,ev(t,F).mae)}
