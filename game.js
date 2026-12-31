"use strict";
// APEX RACING v3 — tory budowane z odcinków (prosta/łuk), model uszkodzeń, szybsze AI
const $=id=>document.getElementById(id),cv=$("scene"),ctx=cv.getContext("2d"),mini=$("minimap"),mc=mini.getContext("2d"),stc=$("status"),sc=stc.getContext("2d"),TAU=Math.PI*2;
let W=1100,H=680,DPR=1;
// Jednostki: 1 km/h na liczniku = 1,4737 px/s; V-max 300 km/h
const PX=1.4,KMH=.95/PX,VMAX=300/KMH,ACC=43.4;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// Modele aut — realne różnice w przyczepności, V-max, przyspieszeniu, skręcaniu, poślizgu i brzmieniu silnika
const CARS={
 formula:{id:"formula",name:"APEX F1-V10",tag:"Formuła · V10",color:"#79d9f4",shape:"open",engine:"v10",vmax:308,accel:1.08,grip:1.15,steer:1.12,slide:0.84,offCap:0.95,offGrip:0.92,desc:"Ekstremalna przyczepność, błyskawiczny skręt i wysokoobrotowe V10."},
 gt3:{id:"gt3",name:"GT3 Viper R",tag:"GT3 · V8",color:"#f97316",shape:"gt",engine:"v8",vmax:294,accel:0.98,grip:1.03,steer:0.99,slide:0.98,offCap:1.0,offGrip:1.0,desc:"Idealnie zbalansowany bolid torowy z głębokim rykiem V8."},
 hyper:{id:"hyper",name:"Valkyrie X",tag:"Hypercar · V12",color:"#a855f7",shape:"hyper",engine:"v12",vmax:322,accel:1.12,grip:0.94,steer:0.92,slide:1.10,offCap:0.92,offGrip:0.9,desc:"Król prędkości maksymalnej z operowym brzmieniem V12."},
 rally:{id:"rally",name:"Stratos WRC",tag:"Rally · Turbo B4",color:"#38bdf8",shape:"hatch",engine:"turbo4",vmax:270,accel:1.18,grip:1.08,steer:1.18,slide:1.20,offCap:1.28,offGrip:1.38,desc:"Niezrównane przyspieszenie z zakrętów, zwinność i świst turbo."},
 muscle:{id:"muscle",name:"Mustang V8 Drift",tag:"Muscle · V8 SC",color:"#ef4444",shape:"muscle",engine:"muscle",vmax:286,accel:1.04,grip:0.82,steer:0.88,slide:1.36,offCap:1.04,offGrip:0.96,desc:"Surowy moment obrotowy kompresora V8 i lekkie zarzucanie tyłu."}
};
const CAR_KEYS=Object.keys(CARS);
const CAR_STORE="apex_car_v1";
let selectedCarId="formula";
try{const saved=localStorage.getItem(CAR_STORE);if(saved&&CARS[saved])selectedCarId=saved}catch{}
const getCarModel=()=>CARS[selectedCarId]||CARS.formula;
// Przyspieszanie (km/h na s) w funkcji prędkości: do 120 km/h bazowe, 120–200 o 30% wolniej, 200–250 o 50% wolniej, 250–300 o 70% wolniej (skalowane pod V-max modelu)
const AOLD=v=>29.5*Math.max(0,1-(v/278)**2);
function accelKmh(v,vmaxKmh=300){const vs=v*(300/vmaxKmh);if(vs>=250)return AOLD(250)*.3*Math.max(0,1-(vs-250)/60);return AOLD(vs)*(vs<120?1:vs<200?.7:.5)}
const accelPx=(f,vmaxKmh=300)=>accelKmh(Math.max(0,f)*KMH,vmaxKmh)/KMH;
// Dopasowanie rozmiaru płótna do okna z uwzględnieniem DPR (ostry obraz na telefonach)
function fit(){const r=cv.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height),dpr=Math.min(window.devicePixelRatio||1,2);if(w>180&&h>120&&(w!==W||h!==H||dpr!==DPR)){W=w;H=h;DPR=dpr;cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr)}}
window.addEventListener("resize",fit);
window.addEventListener("orientationchange",()=>setTimeout(fit,180));
// Odcinki (metry): St prosta, Ad prosta korygująca domknięcie pętli, Rt/Lt łuk (promień, kąt°, nazwa), Fx łuk z kątem dopasowanym automatycznie
const St=l=>({t:"S",l}),Ad=(l,adj)=>({t:"S",l,adj}),Rt=(r,a,n)=>({t:"R",r,a,n}),Lt=(r,a,n)=>({t:"L",r,a,n}),Fx=(r,n)=>({t:"R",r,a:0,n,fix:1});
const tracks={
 monza:{name:"Monza",data:"monza",sc:6.202,width:99,run:62,style:"gravel"},
 silverstone:{name:"Silverstone",data:"silver",sc:6.214,width:99,run:78,style:"tarmac"},
 nordschleife:{name:"Nordschleife",data:"nord",sc:9.644,width:70,run:40,style:"armco"}};
let track=null,car=null,bots=[],particles=[],race=null,keys=new Set(),last=0,view={x:0,y:0},trackCanvas=null,tctx=null,frame=0;
const aiRange=()=>{const a=Number($("aimin").value)/100,b=Number($("aimax").value)/100;return[Math.min(a,b),Math.max(a,b)]};
const HINT="Dotyk lub WASD/Strzałki · Ręczny: drift · Naprawa w strefie BOX przy mecie (3,5 s).";
const newDmg=()=>({fw:1,rw:1,eng:1,body:1,t:[1,1,1,1],p:[0,0,0,0]}),FULLD=newDmg();

// ---------- budowa toru ----------
function walk(def,adj){const k=def.sc,pts=[[0,0]],u=[],ls=[],marks=[];let x=0,y=0,h=-Math.PI/2,dist=0;
 for(const g of def.seg){
  if(g.t==="S"){const len=g.l*(def.ls||k)+(g.adj&&adj[g.adj-1]||0),n=Math.max(1,Math.ceil(len/20));if(g.adj){u[g.adj-1]=[Math.cos(h),Math.sin(h)];ls[g.adj-1]=g.l*(def.ls||k)}for(let j=0;j<n;j++){x+=Math.cos(h)*len/n;y+=Math.sin(h)*len/n;pts.push([x,y])}dist+=len}
  else{const r=Math.max(g.r*k,50),a=g.a*Math.PI/180,sg=g.t==="R"?1:-1,len=r*a,n=Math.max(2,Math.ceil(len/5)),dh=sg*a/n;if(g.n)marks.push({n:g.n,d:dist+len/2});for(let j=0;j<n;j++){h+=dh/2;x+=Math.cos(h)*len/n;y+=Math.sin(h)*len/n;h+=dh/2;pts.push([x,y])}dist+=len}}
 return{pts,x,y,u,ls,marks}}
// 2× więcej szczegółów: łuki dzielone na wejście (szersze) i wyjście (ciaśniejsze), długie proste dostają łagodne kinki
function expand(seg){const o=[];let w=0;for(const g of seg){
 if((g.t==="R"||g.t==="L")&&!g.fix&&g.a>=14){const a1=Math.round(g.a*.45*10)/10;o.push({...g,r:g.r*1.2,a:a1},{t:g.t,r:g.r*.88,a:+(g.a-a1).toFixed(1)})}
 else if(g.t==="S"&&g.l>=260){const rt=w++%2===0;o.push({t:"S",l:g.l*.35},{t:rt?"R":"L",r:1500,a:2.5},{t:rt?"L":"R",r:1500,a:2.5},{t:"S",l:g.l*.65})}
 else o.push({...g})}return o}
function geomPts(def){const d=TRACKDATA[def.data],k=def.sc,n=d.pts.length/2,P=[],o=[];for(let i=0;i<n;i++)P.push([d.pts[2*i]*k,d.pts[2*i+1]*k]);
 for(let i=0;i<n;i++){const a=P[(i+n-1)%n],b=P[i],c=P[(i+1)%n],e=P[(i+2)%n],sub=Math.max(2,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/6));
  for(let j=0;j<sub;j++){const t=j/sub,t2=t*t,t3=t2*t,f=(p0,p1,p2,p3)=>.5*(2*p1+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t2+(-p0+3*p1-3*p2+p3)*t3);o.push([f(a[0],b[0],c[0],e[0]),f(a[1],b[1],c[1],e[1])])}}
 o.push(o[0]);return{pts:o,marks:d.marks.map(([n,f])=>({n,f}))}}
function build(def0){const isP=!!def0.data,def=isP?def0:{...def0,seg:expand(def0.seg)};let w,pts;if(isP){const g=geomPts(def);w={marks:g.marks};pts=g.pts}else{
 let sum=0;for(const g of def.seg)if(!g.fix)sum+=g.t==="R"?g.a:g.t==="L"?-g.a:0;for(const g of def.seg)if(g.fix)g.a=360-sum;
 let id=0;for(const g of def.seg)if(g.t==="S"&&g.l>=100)g.adj=++id;
 const w0=walk(def,[]);let a11=0,a12=0,a22=0;w0.u.forEach((u,i)=>{const l=w0.ls[i];a11+=l*u[0]*u[0];a12+=l*u[0]*u[1];a22+=l*u[1]*u[1]});
 const dt=a11*a22-a12*a12,mx=(-w0.x*a22+w0.y*a12)/dt,my=(-a11*w0.y+a12*w0.x)/dt,dd=w0.u.map((u,i)=>w0.ls[i]*(u[0]*mx+u[1]*my));w=walk(def,dd);pts=w.pts;
 if(Math.min(...dd.map((d,i)=>1+d/w0.ls[i]))<.2)console.warn("Tor "+def.name+": silne zniekształcenie prostych");}
 const cum=[0];for(let i=1;i<pts.length;i++)cum[i]=cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
 const len=cum[cum.length-1],N=Math.round(len/8),ds=len/N,X=new Float64Array(N),Y=new Float64Array(N);let j=0;
 for(let i=0;i<N;i++){const s=i*ds;while(cum[j+1]<s)j++;const t=(s-cum[j])/(cum[j+1]-cum[j]);X[i]=lerp(pts[j][0],pts[j+1][0],t);Y[i]=lerp(pts[j][1],pts[j+1][1],t)}
 const H_=new Float64Array(N),K=new Float64Array(N),NX=new Float64Array(N),NY=new Float64Array(N);
 for(let i=0;i<N;i++){const n=(i+1)%N;H_[i]=Math.atan2(Y[n]-Y[i],X[n]-X[i]);NX[i]=-Math.sin(H_[i]);NY[i]=Math.cos(H_[i])}
 const raw=new Float64Array(N);for(let i=0;i<N;i++)raw[i]=wrap(H_[i]-H_[(i+N-1)%N])/ds;
 const smooth=(a,r)=>{const o=new Float64Array(N);for(let i=0;i<N;i++){let s=0;for(let k=-r;k<=r;k++)s+=a[(i+k+N)%N];o[i]=s/(2*r+1)}return o},Ks=smooth(raw,3);
 for(let i=0;i<N;i++)K[i]=Ks[i];
 const hw=def.width/2,m=hw-18,off=new Float64Array(N);
 for(let it=0;it<1600;it++)for(let i=0;i<N;i++){const p=(i+N-2)%N,q=(i+2)%N,ax=(X[p]+NX[p]*off[p]+X[q]+NX[q]*off[q])/2,ay=(Y[p]+NY[p]*off[p]+Y[q]+NY[q]*off[q])/2;off[i]=clamp((ax-X[i])*NX[i]+(ay-Y[i])*NY[i],-m,m)}
 {const o2=smooth(off,10);for(let i=0;i<N;i++)off[i]=clamp(o2[i],-m,m)}
 const LX=new Float64Array(N),LY=new Float64Array(N),hl=new Float64Array(N),kl=new Float64Array(N);
 for(let i=0;i<N;i++){LX[i]=X[i]+NX[i]*off[i];LY[i]=Y[i]+NY[i]*off[i]}
 for(let i=0;i<N;i++){const n=(i+1)%N;hl[i]=Math.atan2(LY[n]-LY[i],LX[n]-LX[i])}
 for(let i=0;i<N;i++)kl[i]=Math.abs(wrap(hl[i]-hl[(i+N-1)%N]))/ds;
 const kls=smooth(kl,4),vp=new Float64Array(N);
 for(let i=0;i<N;i++)vp[i]=Math.min(VMAX,Math.sqrt(462/Math.max(kls[i],1e-5)));
 for(let r=0;r<2;r++)for(let i=N-1;i>=0;i--){const n=(i+1)%N;vp[i]=Math.min(vp[i],Math.sqrt(vp[n]*vp[n]+2*322*ds))}
 const gv=new Uint8Array(N);if(def.style!=="armco")for(let i=0;i<N;i++)if(Math.abs(K[i])>1/330)for(let k=-9;k<=9;k++)gv[(i+k+N)%N]=1;
 const xs=Array.from(X),ys=Array.from(Y);
 return{...def,N,ds,length:len,X,Y,H:H_,K,NX,NY,off,LX,LY,vp,gv,hw,D:hw+def.run,pw:Math.min(50,def.run-14),pa:len-360,pb:len-60,marks:w.marks.map(q=>({n:q.n,i:Math.round(q.f!==undefined?q.f*N:q.d/ds)%N})),minX:Math.min(...xs)-230,maxX:Math.max(...xs)+230,minY:Math.min(...ys)-230,maxY:Math.max(...ys)+230}}
function pointAt(s){const T=track,u=(((s%T.length)+T.length)%T.length)/T.ds,i=Math.floor(u)%T.N,j=(i+1)%T.N,t=u-Math.floor(u);return{x:lerp(T.X[i],T.X[j],t),y:lerp(T.Y[i],T.Y[j],t),angle:T.H[i]+wrap(T.H[j]-T.H[i])*t}}
function nearest(x,y,hint){const T=track,N=T.N,X=T.X,Y=T.Y;let best=1e18,bi=0,bt=0;
 const test=i=>{const j=i+1===N?0:i+1,dx=X[j]-X[i],dy=Y[j]-Y[i],t=clamp(((x-X[i])*dx+(y-Y[i])*dy)/(dx*dx+dy*dy),0,1),ex=x-X[i]-dx*t,ey=y-Y[i]-dy*t,d2=ex*ex+ey*ey;if(d2<best){best=d2;bi=i;bt=t}};
 if(hint===undefined)for(let i=0;i<N;i++)test(i);else{for(let k=-8;k<=20;k++)test((hint+k+N)%N);if(best>25600){best=1e18;for(let i=0;i<N;i++)test(i)}}
 const j=(bi+1)%N,fx=X[bi]+(X[j]-X[bi])*bt,fy=Y[bi]+(Y[j]-Y[bi])*bt;
 return{d:Math.sqrt(best),off:(x-fx)*T.NX[bi]+(y-fy)*T.NY[bi],s:((bi+bt)*T.ds)%T.length,i:bi,fx,fy}}
function path(g){g.beginPath();for(let i=0;i<track.N;i++)i?g.lineTo(track.X[i],track.Y[i]):g.moveTo(track.X[i],track.Y[i]);g.closePath()}
function seg(g,i,o,w,col){const T=track,n=(i+1)%T.N;g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.moveTo(T.X[i]+T.NX[i]*o,T.Y[i]+T.NY[i]*o);g.lineTo(T.X[n]+T.NX[n]*o,T.Y[n]+T.NY[n]*o);g.stroke()}
// Rysowanie toru kafelkami (1024 px) generowanymi na żądanie – tory są zbyt duże na jeden obraz
const TS=1024,tiles=new Map(),skids=[];
function paintTile(tx,ty){const T=track,N=T.N,x0=tx*TS,y0=ty*TS,M=T.D+120,c=document.createElement("canvas");c.width=c.height=TS;const g=c.getContext("2d");g.translate(-x0,-y0);
 const has=new Uint8Array(N);let vl=[];for(let i=0;i<N;i++)if(T.X[i]>x0-M&&T.X[i]<x0+TS+M&&T.Y[i]>y0-M&&T.Y[i]<y0+TS+M){has[i]=1;vl.push(i)}
 g.fillStyle=T.style==="armco"?"#20462f":"#294932";g.fillRect(x0,y0,TS,TS);
 let seed=((tx*73856093)^(ty*19349663))>>>0;const rnd=()=>(seed=(seed*1664525+1013904223)>>>0)/4294967296;
 for(let i=0;i<460;i++){g.fillStyle=rnd()>.5?"#30583a":"#21442e";g.beginPath();g.arc(x0+rnd()*TS,y0+rnd()*TS,2+rnd()*11,0,TAU);g.fill()}
 if(!vl.length)return c;
 const k0=vl.findIndex(i=>!has[(i+N-1)%N]);if(k0>0)vl=vl.slice(k0).concat(vl.slice(0,k0));
 const pv=(A,B)=>{g.beginPath();let p=-5;for(const i of vl){(p>=0&&(p+1)%N===i)?g.lineTo(A[i],B[i]):g.moveTo(A[i],B[i]);p=i}};
 g.lineJoin=g.lineCap="round";
 pv(T.X,T.Y);g.strokeStyle="#98a1aa";g.lineWidth=2*T.D+9;g.stroke();pv(T.X,T.Y);g.strokeStyle="#2c5036";g.lineWidth=2*T.D;g.stroke();
 for(let i=0,n=Math.min(170,vl.length*1.5|0);i<n;i++){const k=vl[Math.floor(rnd()*vl.length)],o=(rnd()<.5?-1:1)*(T.hw+10+rnd()*(T.D-T.hw-16));g.fillStyle=rnd()>.5?"#34603f":"#25492f";g.beginPath();g.arc(T.X[k]+T.NX[k]*o,T.Y[k]+T.NY[k]*o,2+rnd()*7,0,TAU);g.fill()}
 // szczegóły: opony przy bandach, trybuny, zaplecze boksów
 for(const i of vl)if(i%6===0)for(const sd of[-1,1]){const x=T.X[i]+T.NX[i]*sd*(T.D-3),y=T.Y[i]+T.NY[i]*sd*(T.D-3);if(nearest(x,y).d>T.D-4){g.fillStyle=(i/6|0)%2?"#d93b3b":"#f2f2f2";g.beginPath();g.arc(x,y,3.6,0,TAU);g.fill()}}
 const stand=(i0,i1,o)=>{for(let i=i0;i<=i1;i++){const k=(i+N)%N;if(!has[k])continue;seg(g,k,o,24,"#56667f");if(i%3==0)seg(g,k,o+(rnd()-.5)*14,3,["#e04848","#f0c35a","#5aa9ff","#ffffff","#6fe08f"][Math.floor(rnd()*5)])}};
 stand(-Math.round(520/T.ds),Math.round(260/T.ds),-(T.D+22));
 T.marks.forEach(m=>{if(Math.abs(T.K[m.i])>1/260)stand(m.i-Math.round(84/T.ds),m.i+Math.round(84/T.ds),(T.K[m.i]>0?-1:1)*(T.D+22))});
 for(let s=T.pa-80;s<T.pb+80;s+=T.ds){const i=Math.floor(((s%T.length)+T.length)%T.length/T.ds)%N;if(!has[i])continue;seg(g,i,T.D+16,24,"#8d97a6");if(i%6===0)seg(g,i,T.D+8,6,["#d93b3b","#2d7ff9","#f0c35a","#3bb66b"][(i/6|0)%4])}
 if(T.style!=="armco")for(const i of vl)if(T.gv[i])seg(g,i,0,2*(T.hw+(T.style==="gravel"?36:40)),T.style==="gravel"?"#c2b182":"#454c54");
 pv(T.X,T.Y);g.strokeStyle="#1b2930";g.lineWidth=T.width+16;g.stroke();
 for(let s=T.pa;s<T.pb;s+=T.ds){const i=Math.floor(s/T.ds)%N;if(has[i])seg(g,i,T.hw+6+T.pw/2,T.pw,"#4a5159")}
 g.fillStyle="#e9e9e7";g.font="bold 15px system-ui";g.textAlign="center";{const q=pointAt((T.pa+T.pb)/2);g.save();g.translate(q.x-Math.sin(q.angle)*(T.hw+6+T.pw/2),q.y+Math.cos(q.angle)*(T.hw+6+T.pw/2));g.rotate(q.angle);g.fillText("B O X",0,5);g.restore()}
 pv(T.X,T.Y);g.strokeStyle="#3b4249";g.lineWidth=T.width;g.stroke();
 g.globalAlpha=.16;pv(T.LX,T.LY);g.strokeStyle="#000";g.lineWidth=22;g.stroke();g.globalAlpha=1;
 for(const i of vl){seg(g,i,T.hw-3,2,"#d9d9d4");seg(g,i,-T.hw+3,2,"#d9d9d4");const k=Math.abs(T.K[i]);if(k>1/230){const col=(i/2|0)%2?"#d33a3f":"#f1f1ee",in_=T.K[i]>0?1:-1;seg(g,i,in_*(T.hw+4),7,col);if(k>1/110)seg(g,i,-in_*(T.hw+4),7,col)}}
 for(const k of[1,2]){const q=pointAt(T.length*k/3);g.save();g.translate(q.x,q.y);g.rotate(q.angle);g.fillStyle="#f0c35a";g.fillRect(-2,-T.hw,4,2*T.hw);g.fillStyle="#f0c35acc";g.font="bold 13px system-ui";g.textAlign="center";g.fillText("S"+(k+1),0,-T.hw-8);g.restore()}
 const st=pointAt(0);g.save();g.translate(st.x,st.y);g.rotate(st.angle);for(let i=-3;i<3;i++)for(let j2=0;j2<2;j2++){g.fillStyle=(i+j2)%2===0?"#fff":"#171e29";g.fillRect(-7+j2*7,i*14,7,14)}
 g.strokeStyle="#ffffff88";g.lineWidth=2;for(let r=1;r<=12;r++){g.strokeRect(-r*50-20,(r%2?-1:1)*16-8,34,16)}g.restore();
 g.fillStyle="#ffffffaa";g.font="bold 14px system-ui";T.marks.forEach((m,k)=>{const i=m.i;if(!has[i])return;const sd=T.K[i]>0?-1:1,o=sd*(T.D+20);g.fillText(T.data?m.n:(k+1)+" "+m.n,T.X[i]+T.NX[i]*o,T.Y[i]+T.NY[i]*o)});
 return c}
function getTile(tx,ty){const k=tx+","+ty;let t=tiles.get(k);if(t)tiles.delete(k);else t=paintTile(tx,ty);tiles.set(k,t);if(tiles.size>36)tiles.delete(tiles.keys().next().value);return t}
function setTrack(){track=build(tracks[$("track").value]);tiles.clear();skids.length=0;$("title").textContent=track.name;drawMap()}
function drawMap(){if(!track)return;mc.clearRect(0,0,300,210);mc.fillStyle="#10203680";mc.fillRect(0,0,300,210);const T=track,scale=Math.min(260/(T.maxX-T.minX),175/(T.maxY-T.minY)),ox=(300-(T.maxX-T.minX)*scale)/2,oy=(210-(T.maxY-T.minY)*scale)/2;mc.save();mc.translate(ox-T.minX*scale,oy-T.minY*scale);mc.scale(scale,scale);path(mc);mc.lineWidth=30/scale;mc.strokeStyle="#253a51";mc.stroke();path(mc);mc.lineWidth=3/scale;mc.strokeStyle="#93b6df";mc.stroke();
 for(const b of bots){mc.beginPath();mc.arc(b.x,b.y,4/scale,0,TAU);mc.fillStyle="#f18aa6";mc.fill()}
 if(car){mc.beginPath();mc.arc(car.x,car.y,6/scale,0,TAU);mc.fillStyle="#77e5ec";mc.fill()}mc.restore()}

// ---------- uszkodzenia ----------
const MSG=[["fw",.5,"Uszkodzony przedni spoiler"],["fw",0,"Oderwany przedni spoiler!"],["rw",.5,"Uszkodzony tylny spoiler"],["rw",0,"Oderwany tylny spoiler!"],["eng",.5,"Uszkodzony silnik"],["eng",.2,"Silnik na granicy awarii!"],["body",.4,"Poważne uszkodzenie nadwozia"]],WN=["lewy przód","prawy przód","lewy tył","prawy tył"];
function toast(t,ok){const e=document.createElement("div");e.textContent=t;if(ok)e.className="ok";$("toasts").appendChild(e);setTimeout(()=>e.remove(),2800)}
function check(c){const d=c.d;if(c!==car)return;for(const[k,th,t]of MSG)if(d[k]<=th&&!c.w[k+th]){c.w[k+th]=1;toast(t);if(window.APEX_AUDIO)APEX_AUDIO.playWarn()}
 for(let i=0;i<4;i++)if(d.p[i]&&!c.w["p"+i]){c.w["p"+i]=1;toast("Przebita opona: "+WN[i]);if(window.APEX_AUDIO)APEX_AUDIO.playWarn()}
 if(!c.dead&&(d.body<=0||d.eng<=0)){c.dead=true;end("WYCOFANY","Bolid zniszczony","Uszkodzenia uniemożliwiają dalszą jazdę. Spróbuj jeszcze raz — unikaj ścian i kontaktu z rywalami.")}}
function hit(c,imp,fx,side,sc=1){if(c===car&&imp>=18&&window.APEX_AUDIO)APEX_AUDIO.playCollision(imp);if(!race||!race.dm||imp<20)return;const f=Math.pow(clamp((imp-20)/210,0,1.8),1.4)*race.dm*sc,d=c.d,r=()=>.7+Math.random()*.6,wi=(fx>0?0:2)+(side>0?1:0);
 if(fx>.4){d.fw-=1.3*f*r();d.body-=.3*f;d.t[wi]-=.4*f*r()}else if(fx<-.4){d.rw-=1.3*f*r();d.eng-=.25*f;d.body-=.3*f;d.t[wi]-=.3*f*r()}else{d.body-=.5*f;d.t[side>0?1:0]-=.3*f;d.t[side>0?3:2]-=.25*f}
 if(f>.7)d.eng-=(f-.7)*.5;if(f>.3&&Math.random()<.45*f)d.p[wi]=1;
 for(const k of["fw","rw","eng","body"])d[k]=clamp(d[k],0,1);for(let i=0;i<4;i++)d.t[i]=clamp(d.t[i],0,1);
 if(f>.05)for(let i=0;i<8;i++)particles.push({x:c.x,y:c.y,r:2,life:.35,max:.35,vx:(Math.random()-.5)*220,vy:(Math.random()-.5)*220,c:"#ffcf6e"});check(c)}
const cond=d=>Math.round(100*(.3*d.body+.25*d.eng+.15*d.fw+.1*d.rw+.2*d.t.reduce((a,b)=>a+b,0)/4*(d.p.some(x=>x)?.6:1)));

// ---------- czasy okrążeń i międzyczasy ----------
const fmt=t=>isFinite(t)?`${Math.floor(t/60)}:${(t%60).toFixed(3).padStart(6,"0")}`:"-:--.---",CL={pu:"pu",gr:"gr",ye:"ye"};
function resetLaps(){for(let i=0;i<3;i++){const e=$("b"+i);e.className="";e.children[1].textContent="--";e.children[2].textContent=""}for(const id of["blast","bbest"]){$(id).className="";$(id).children[1].textContent="-:--.---"}$("lapsb").innerHTML=""}
function sectorTick(o,pl,pr){const T=track,k=Math.floor(pr/(T.length/3));if(k<=o.kmax)return;o.kmax=k;if(k===0){o.secT=race.time;o.cur=[];return}if(k<1)return;
 const i=(k-1)%3,t=race.time-o.secT,prev=race.best[i];o.secT=race.time;o.cur[i]=t;const cls=t<=prev+1e-9?"pu":pl&&t<=o.pb[i]+1e-9?"gr":"ye";race.best[i]=Math.min(prev,t);
 let lap=null,lc="ye";if(i===2&&o.cur.length===3){lap=o.cur[0]+o.cur[1]+o.cur[2];lc=lap<=race.bestLap+1e-9?"pu":pl&&lap<=o.pbLap+1e-9?"gr":"ye";race.bestLap=Math.min(race.bestLap,lap)}
 if(!pl){if(i===2)o.cur=[];return}
 o.pb[i]=Math.min(o.pb[i],t);const e=$("b"+i);e.className=cls;e.children[1].textContent=fmt(t);e.children[2].textContent=isFinite(prev)?(t-prev>=0?"+":"−")+Math.abs(t-prev).toFixed(3):"";
 if(lap!==null){const row={n:o.laps.length+1,c:o.cur.slice(),t:lap,lc,sc:(o.laps.cs||[]).slice()};o.pbLap=Math.min(o.pbLap,lap);o.laps.push(row);o.cur=[];
  $("blast").className=lc;$("blast").children[1].textContent=fmt(lap);$("bbest").className=lap<=race.bestLap+1e-9?"pu":"gr";$("bbest").children[1].textContent=fmt(o.pbLap);
  $("lapsb").innerHTML=o.laps.slice(-8).map(r=>`<tr><td>${r.n}</td>${r.c.map(x=>`<td>${fmt(x)}</td>`).join("")}<td class="${r.lc}">${fmt(r.t)}</td></tr>`).join("");toast(`Okrążenie ${o.laps.length}: ${fmt(lap)}`,lc!=="ye");if(window.APEX_AUDIO)APEX_AUDIO.playLapChime(lc!=="ye")}
 o.sc=(o.sc||[]);o.sc[i]=cls}
// ---------- wyścig ----------
function start(){setTrack();const m=getCarModel(),count=Number($("opponents").value),air=aiRange(),dm=Number($("damage").value)/100;
 const ps0=-(count*50+12),g0=pointAt(ps0),gl=(count%2?1:-1)*16;
 car={x:g0.x-Math.sin(g0.angle)*gl,y:g0.y+Math.cos(g0.angle)*gl,vx:0,vy:0,a:g0.angle,spin:0,gear:1,lap:0,lastS:(ps0+track.length)%track.length,progress:ps0,smoke:0,hint:undefined,d:newDmg(),w:{},dead:false,hc:0,s:0,off:0,st:0,kmax:-9,cur:[],secT:0,pb:[1/0,1/0,1/0],pbLap:1/0,laps:[],model:m};
 const sk=Array.from({length:count},(_,i)=>lerp(air[1],air[0],count>1?i/(count-1):0)).sort(()=>Math.random()-.5);
 const botColors=["#faac8c","#b69dff","#8fe2b3","#f6cf83","#f18aa6"];
 bots=Array.from({length:count},(_,i)=>{const s=-(i*50+12),q=pointAt(s),bm=CARS[CAR_KEYS[(i+1)%CAR_KEYS.length]];return{s:(s+track.length)%track.length,lap:-1,pace:0,skill:sk[i],ot:0,side:i%2?1:-1,seed:i*1.9,lane:(i%2?1:-1)*16,dmg:0,rb:1,st:0,kmax:-9,cur:[],secT:0,color:botColors[i%5],shape:bm.shape,x:q.x,y:q.y,a:q.angle}});
 particles=[];race={state:"running",time:0,laps:Number($("laps").value),place:count+1,dm,pit:0,cd:5,go:0,slide:clamp(Number($("hd").value)/100,0,1),best:[1/0,1/0,1/0],bestLap:1/0};resetLaps();
 $("overlay").classList.add("hidden");$("pause").disabled=false;if($("mPause"))$("mPause").disabled=false;if($("mReset"))$("mReset").disabled=false;$("state").textContent="WYŚCIG";$("hint").textContent=HINT;keys.clear();clearTouchInputs();document.body.classList.add("racing");document.body.classList.remove("sheet-open","show-settings","show-laps");view.x=car.x;view.y=car.y;view.sp=0;view.zoom=baseZoom(0);requestWakeLock();if(window.APEX_AUDIO){APEX_AUDIO.unlock();APEX_AUDIO.setEngine(m.engine)}hud()}
function resetCar(){if(!car||!race||race.state==="finished")return;const n=nearest(car.x,car.y),q=pointAt(n.s);car.x=q.x;car.y=q.y;car.a=q.angle;car.vx=car.vy=car.spin=0;car.lastS=n.s;car.hint=n.i;particles=[];view.x=car.x;view.y=car.y}
function show(eye,title,detail,button){$("eyebrow").textContent=eye;$("message").textContent=title;$("detail").textContent=detail;$("action").textContent=button;$("overlay").classList.remove("hidden")}
function end(eye,title,detail){race.state="finished";$("pause").disabled=true;if($("mPause"))$("mPause").disabled=true;if($("mReset"))$("mReset").disabled=true;document.body.classList.remove("racing");releaseWakeLock();$("state").textContent=eye==="META"?"META":"WYCOFANY";show(eye,title,detail,"▶ Jeszcze raz")}
function toggle(){if(!race||race.state==="finished")return;if(race.state==="running"){race.state="paused";keys.clear();clearTouchInputs();document.body.classList.remove("racing");releaseWakeLock();show("PAUZA","Wyścig wstrzymany","Naciśnij P albo przycisk poniżej, by wrócić na tor.","▶ Wznów")}else{race.state="running";document.body.classList.add("racing");document.body.classList.remove("sheet-open","show-settings","show-laps");$("overlay").classList.add("hidden");requestWakeLock()}$("pause").textContent=race.state==="paused"?"▶ Wznów":"Ⅱ Pauza";if($("mPause"))$("mPause").textContent=race.state==="paused"?"▶":"Ⅱ";$("state").textContent=race.state==="paused"?"PAUZA":"WYŚCIG"}
function hud(){if(!car||!race)return;const lapTxt=`${Math.min(car.lap+1,race.laps)} / ${race.laps}`,posTxt=`${race.place} / ${bots.length+1}`,spdTxt=`${Math.round(Math.hypot(car.vx,car.vy)*KMH)} km/h`,condTxt=cond(car.d)+"%",t=race.time,timeTxt=`${String(Math.floor(t/60)).padStart(2,"0")}:${String(Math.floor(t%60)).padStart(2,"0")}.${Math.floor(t%1*10)}`;$("lap").textContent=lapTxt;$("position").textContent=posTxt;$("speed").textContent=spdTxt;$("gear").textContent=car.gear;$("cond").textContent=condTxt;$("time").textContent=timeTxt;if($("mSpeed"))$("mSpeed").textContent=Math.round(Math.hypot(car.vx,car.vy)*KMH);if($("mGear"))$("mGear").textContent=car.gear;if($("mLap"))$("mLap").textContent=lapTxt;if($("mPos"))$("mPos").textContent=posTxt;if($("mCond"))$("mCond").textContent=condTxt;if($("mTime"))$("mTime").textContent=timeTxt}
// Kamera: auto zawsze dokładnie na środku pola gry, płynne oddalanie przy większych prędkościach
const CAM={z0:1.30,z1:0.78,zoomRate:2.2};
const fitScale=()=>clamp(Math.min(W,H)/600,0.62,1.12);
const baseZoom=sp=>lerp(CAM.z0,CAM.z1,Math.pow(clamp(sp,0,1),0.85))*fitScale();
function cam(dt){const v=Math.hypot(car.vx,car.vy),sp=clamp(v/VMAX,0,1);view.sp=lerp(view.sp??sp,sp,clamp(dt*CAM.zoomRate,0,1));view.zoom=baseZoom(view.sp);view.x=car.x;view.y=car.y}
function update(dt){if(!race||race.state!=="running")return;if(race.cd>0){race.cd-=dt;if(race.cd<=0){race.cd=0;race.go=1.6}cam(dt);return}
 race.go=Math.max(0,race.go-dt);race.time+=dt;car.hc-=dt;
 const T=track,hw=T.hw,d=car.d,n=nearest(car.x,car.y,car.hint);car.hint=n.i;car.s=n.s;car.off=n.off;
 const c0=Math.cos(car.a),s0=Math.sin(car.a);let fwd=c0*car.vx+s0*car.vy,lat=-s0*car.vx+c0*car.vy;
 const inPit=n.s>T.pa&&n.s<T.pb&&n.off>hw*.9&&n.off<hw+T.pw+8,tar=T.style==="tarmac"&&T.gv[n.i]&&n.d<hw+40;
 const grass=n.d>hw+12&&!inPit&&!tar,gravel=grass&&T.style==="gravel"&&T.gv[n.i]&&n.d<hw+36;
 const kbSteer=((keys.has("arrowright")||keys.has("d"))?1:0)-((keys.has("arrowleft")||keys.has("a"))?1:0);
 const gas=!car.dead&&(keys.has("arrowup")||keys.has("w")||touchKeys.has("w")),brake=keys.has("arrowdown")||keys.has("s")||touchKeys.has("s");
 const mCar=car.model||getCarModel(),carVmax=mCar.vmax/KMH;
 const steerIn=analogActive?analogSteer:kbSteer,rate=analogActive?22:(steerIn===0||steerIn*car.st<0)?9:4.5,steer=(car.st+=clamp(steerIn-car.st,-rate*dt,rate*dt)),hb=!car.dead&&(keys.has(" ")||touchKeys.has(" ")),sl=clamp(race.slide*mCar.slide,0,1.15);
 const tg=i=>(.6+.4*d.t[i])*(d.p[i]?.3:1),gF=(tg(0)+tg(1))/2,gR=(tg(2)+tg(3))/2,pw=.3+.7*d.eng,cap=grass?(gravel?112*mCar.offCap:147*mCar.offCap):carVmax*(.65+.35*pw),spd=Math.abs(fwd),q2=(spd/carVmax)**2,gFe=gF*(1+.3*q2*d.fw),gRe=gR*(1+.3*q2*d.rw);
 let acc=gas?accelPx(fwd,mCar.vmax)*pw*mCar.accel:0;if(brake)acc-=fwd>6?378:105;if(hb&&fwd>28)acc-=154;
 fwd+=acc*dt;fwd-=fwd*(gravel?3.2:grass?1.65:gas?.0015:.19)*dt;fwd-=fwd*.22*d.p.reduce((a,b)=>a+b,0)*dt;fwd=clamp(fwd,-67,cap);
 let grip=grass?(gravel?2:2.4)*mCar.offGrip:clamp(7.2-Math.max(0,spd-189)*.0243,3,7.2)*mCar.grip;grip*=clamp(gRe,.3,1.4);const ps=clamp(Math.abs(steer)*spd/210,0,1),rg=hb?.2:clamp(1-sl*.6*clamp((ps-.35)/.65,0,1)*(gas?1:brake?.7:.25),.25,1);if(!grass)grip*=rg*(1+2.5*(1-sl));lat*=Math.exp(-grip*dt);
 const om=Math.min(1.9*mCar.steer,462*mCar.steer*gFe/Math.max(spd,1))*(1+.5*(1-rg)),pull=-(((1-tg(0))+.4*(1-tg(2)))-((1-tg(1))+.4*(1-tg(3))))*.5,dev=Math.max(0,(gFe-gRe)/gFe-.15)+(1-rg)*.6;
 car.spin+=-lat*dev*(.07+.07*sl)*dt;car.spin*=Math.exp(-(3+2.5*(1-sl))*dt);
 car.a+=(steer*clamp(spd/77,0,1)*om*(fwd>=0?1:-1)*(grass?.7:1)*(hb?1.35:1)+car.spin+pull*clamp(spd/140,0,1))*dt;
 const cs=Math.cos(car.a),sn=Math.sin(car.a);car.vx=c0*fwd-s0*lat;car.vy=s0*fwd+c0*lat;car.x+=car.vx*dt;car.y+=car.vy*dt;
 if(!grass&&((Math.abs(lat)>22&&spd>77)||(brake&&spd>210))){for(const sx of[-9,9])skids.push(car.x-cs*14-sn*sx-1,car.y-sn*14+cs*sx-1);while(skids.length>3600)skids.splice(0,2)}
 // zużycie opon
 if(race.dm){const wf=lat<0?[1.3,.8,1.3,.8]:[.8,1.3,.8,1.3],w=(.0006+Math.abs(lat)*.0000357+(brake?.0004*spd/VMAX:0)+(grass?.002:0))*dt;for(let i=0;i<4;i++)d.t[i]=Math.max(0,d.t[i]-w*wf[i])}
 // bariery
 for(const k of[0,-20,20]){const px=car.x+Math.cos(car.a)*k,py=car.y+Math.sin(car.a)*k,q=nearest(px,py,n.i);
  if(q.d>T.D){const ix=(q.fx-px)/q.d,iy=(q.fy-py)/q.d,pen=q.d-T.D;car.x+=ix*pen;car.y+=iy*pen;const vn=car.vx*ix+car.vy*iy;
   if(vn<0){const imp=-vn,ws=Math.sign(-ix*-Math.sin(car.a)-iy*Math.cos(car.a))||1;car.vx-=1.25*vn*ix;car.vy-=1.25*vn*iy;car.vx*=.93;car.vy*=.93;car.spin+=-(k/20)*ws*imp*.007;
    if(car.hc<=0){car.hc=.15;hit(car,imp,k/20,ws)}}
   if(race.dm)d.body=Math.max(0,d.body-.01*dt*(spd/VMAX));if(Math.random()<dt*30)particles.push({x:px,y:py,r:2,life:.3,max:.3,vx:(Math.random()-.5)*160,vy:(Math.random()-.5)*160,c:"#ffcf6e"})}}
 if(race.state!=="running")return;
 car.gear=fwd<-6?"R":spd<4?"N":spd<carVmax*.168?"1":spd<carVmax*.333?"2":spd<carVmax*.50?"3":spd<carVmax*.667?"4":spd<carVmax*.833?"5":"6";
 if((Math.abs(lat)>22&&spd>77)||grass&&spd>70){car.smoke-=dt;if(car.smoke<=0){particles.push({x:car.x-cs*17,y:car.y-sn*17,r:5,life:.8,max:.8});car.smoke=.045}}else car.smoke=0;
 if(d.eng<.45&&Math.random()<dt*18)particles.push({x:car.x-cs*10,y:car.y-sn*10,r:4,life:1,max:1,vx:0,vy:-10,c:d.eng<.25?"#222":"#aaa"});
 if(d.p.some(x=>x)&&spd>56&&Math.random()<dt*25)particles.push({x:car.x,y:car.y,r:2,life:.25,max:.25,vx:(Math.random()-.5)*120,vy:(Math.random()-.5)*120,c:"#ffcf6e"});
 for(const q of particles){q.life-=dt;q.r+=(q.c==="#ffcf6e"?0:20*dt);if(q.vx!==undefined){q.x+=q.vx*dt;q.y+=q.vy*dt}}particles=particles.filter(q=>q.life>0).slice(-200);
 // postęp i okrążenia
 const nx=nearest(car.x,car.y,n.i);let delta=nx.s-car.lastS;if(delta<-T.length*.5)delta+=T.length;if(delta>T.length*.5)delta-=T.length;
 if(nx.d<T.D&&Math.abs(delta)<90){car.progress=Math.max(-2500,car.progress+delta);if(delta>0&&car.progress>=T.length*(car.lap+1)){car.lap++;if(car.lap>=race.laps){end("META","Wyścig ukończony!",`Tor: ${T.name} · czas: ${$("time").textContent} · pozycja: ${race.place}/${bots.length+1} · najlepsze okrążenie: ${fmt(car.pbLap)} · stan bolidu: ${cond(d)}%.`);return}}}car.lastS=nx.s;
 sectorTick(car,true,car.progress);
 // serwis
 if(inPit&&spd<8&&!car.dead){race.pit+=dt;$("hint").textContent=`SERWIS… ${Math.max(0,3.5-race.pit).toFixed(1)} s`;if(race.pit>=3.5){car.d=newDmg();car.w={};race.pit=0;$("hint").textContent=HINT;toast("Serwis zakończony: naprawa i nowe opony",1);if(window.APEX_AUDIO)APEX_AUDIO.playPitDone()}}else{if(race.pit>0)$("hint").textContent=HINT;race.pit=0}
 // rywale (AI): profil prędkości z linii wyścigowej, hamowanie przed zakrętami, omijanie
 const m=hw-18,pSpd=Math.hypot(car.vx,car.vy);
 for(const b of bots){
  const idx=Math.floor(b.s/T.ds)%T.N,look=Math.ceil(b.pace*.14/T.ds),behind=((b.s+b.lap*T.length)-car.progress);b.rb=behind>700?.98:behind<-560?1.02:1;
  let tgt=T.vp[(idx+look)%T.N]*b.skill*(1-.45*b.dmg)*b.rb,lt=T.off[idx]*.9+((b.seed|0)%3-1)*4;
  b.ot-=dt;const others=bots.map(o=>({s:o.s,l:o.lane,v:o.pace,o})).concat([{s:car.s,l:car.off,v:pSpd}]);let blk=null,bd=1e9,bes=null;
  for(const o of others){if(o.o===b)continue;const d=((o.s-b.s+T.length*1.5)%T.length)-T.length/2,dl=b.lane-o.l;if(d>0&&d<280&&Math.abs(dl)<34&&d<bd){bd=d;blk=o}else if(d<=0&&d>-56&&Math.abs(dl)<32&&!bes)bes=o}
  if(blk){const dl=b.lane-blk.l;if(b.ot<=0){b.side=m-blk.l>=m+blk.l?1:-1;b.ot=2.5}const room=b.side>0?m-blk.l:m+blk.l;if(room>=22)lt=blk.l+b.side*Math.min(36,room);
   if(bd<154&&Math.abs(dl)<20)tgt*=1.03;if(bd<70&&Math.abs(dl)<28)tgt=Math.min(tgt,blk.v*.95)}
  else if(bes){const sg=b.lane-bes.l>=0?1:-1,room=sg>0?m-bes.l:m+bes.l;if(room>=20)lt=bes.l+sg*Math.min(34,room)}
  b.pace=clamp(b.pace+(tgt>b.pace?Math.max(.5,accelPx(b.pace))*b.skill:-364)*dt,0,520);b.s+=b.pace*dt;if(b.s>=T.length){b.s-=T.length;b.lap++}
  sectorTick(b,false,b.lap*T.length+b.s);
  const q=pointAt(b.s),bx=-Math.sin(q.angle),by=Math.cos(q.angle);b.ltS=b.ltS===undefined?lt:b.ltS+(lt-b.ltS)*clamp(dt*3,0,1);b.lane+=clamp((clamp(b.ltS,-m,m)-b.lane)*clamp(dt*2.5,0,1),-63*dt,63*dt);const nxp=q.x+bx*b.lane,nyp=q.y+by*b.lane,a0=b.a;if(Math.hypot(nxp-b.x,nyp-b.y)>.05*dt*60)b.a+=wrap(Math.atan2(nyp-b.y,nxp-b.x)-b.a)*clamp(dt*12,0,1);b.st=lerp(b.st,clamp(Math.atan(wrap(b.a-a0)/dt*28/Math.max(b.pace,30)),-.5,.5),clamp(dt*8,0,1));b.x=nxp;b.y=nyp;
  const dist=Math.hypot(car.x-b.x,car.y-b.y);
  if(dist<29&&dist>1){const ux=(b.x-car.x)/dist,uy=(b.y-car.y)/dist,cl=(car.vx-Math.cos(b.a)*b.pace)*ux+(car.vy-Math.sin(b.a)*b.pace)*uy;car.x-=ux*(29-dist)*.6;car.y-=uy*(29-dist)*.6;
   if(cl>0){car.vx-=ux*cl*.7;car.vy-=uy*cl*.7;b.pace*=1-clamp(cl/560,0,.25)}
   if(cl>20&&car.hc<=0){car.hc=.3;const fx=ux*Math.cos(car.a)+uy*Math.sin(car.a),sd=-ux*Math.sin(car.a)+uy*Math.cos(car.a);car.spin+=-fx*sd*cl*.0086;hit(car,cl,fx,sd>0?1:-1);b.dmg=Math.min(.7,b.dmg+Math.pow(clamp((cl-20)/210,0,1.8),1.4)*.5*race.dm)}}}
 if(race.state!=="running")return;
 race.place=1+bots.filter(b=>b.lap*T.length+b.s>car.progress).length;
 let nearD=9999,nearV=0;for(const b of bots){const bd=Math.hypot(car.x-b.x,car.y-b.y);if(bd<nearD){nearD=bd;nearV=b.pace*KMH}}
 audioState.running=true;audioState.cd=0;audioState.go=race.go;audioState.speedKmh=spd*KMH;audioState.vmaxKmh=mCar.vmax;audioState.engineType=mCar.engine;audioState.gas=gas;audioState.brake=brake;audioState.gear=car.gear;audioState.slip=grass?0:clamp((Math.abs(lat)-18)/95,0,1);audioState.offRoad=gravel?2:grass?1:0;audioState.dead=car.dead;audioState.nearestBotDist=nearD;audioState.nearestBotKmh=nearV;
 cam(dt);hud()}

// ---------- rysowanie ----------
function drawCar(g,x,y,a,color,pl,d,st,shape){d=d||FULLD;shape=shape||"open";g.save();g.translate(x,y);g.rotate(a+Math.PI/2);g.shadowColor="#000";g.shadowBlur=13;g.shadowOffsetY=5;
 const wxOff=shape==="open"?12:shape==="hatch"?11:11.5;
 [[-wxOff,-13,0],[wxOff,-13,1],[-wxOff,14,2],[wxOff,14,3]].forEach(([wx,wy,i])=>{g.save();g.translate(wx,wy);if(i<2)g.rotate(st||0);g.fillStyle=d.p[i]?"#6b3a1e":"#0b121b";g.fillRect(-4,-6+(d.p[i]?3:0),8,d.p[i]?9:12);g.restore()});
 if(shape==="open"){
  if(d.rw>0){g.fillStyle="#1d2733";g.fillRect(-13+(1-d.rw)*7,19,26*(.5+.5*d.rw),5)}
  g.fillStyle=color;g.beginPath();g.roundRect(-9,-18,18,38,6);g.fill();g.fillRect(-3,-26,6,10);g.shadowBlur=0;g.shadowOffsetY=0;
  if(d.fw>0){g.fillStyle="#1d2733";g.fillRect(-16+(1-d.fw)*9,-27,32*(.45+.55*d.fw),5)}
  g.fillStyle="#152b42";g.fillRect(-6,-6,12,12);g.fillStyle=pl?"#e1f9ff":"#fff5d8";g.fillRect(-2,-4,4,5);
 }else if(shape==="gt"){
  if(d.rw>0){g.fillStyle="#17202b";g.fillRect(-14+(1-d.rw)*7,19,28*(.5+.5*d.rw),4.5)}
  g.fillStyle=color;g.beginPath();g.roundRect(-12,-23,24,46,6);g.fill();g.shadowBlur=0;g.shadowOffsetY=0;
  if(d.fw>0){g.fillStyle="#141c27";g.fillRect(-13+(1-d.fw)*6,-25,26*(.5+.5*d.fw),3.5)}
  g.fillStyle="#ffffff30";g.fillRect(-2,-22,4,44);
  g.fillStyle="#0f2236";g.beginPath();g.roundRect(-9,-10,18,18,3);g.fill();
  g.fillStyle=color;g.beginPath();g.roundRect(-7,-3,14,9,2);g.fill();
  g.fillStyle="#fff8d6";g.fillRect(-10,-22,4,2.5);g.fillRect(6,-22,4,2.5);
 }else if(shape==="hyper"){
  if(d.rw>0){g.fillStyle="#111827";g.fillRect(-14+(1-d.rw)*7,20,28*(.5+.5*d.rw),4)}
  g.fillStyle=color;g.beginPath();g.moveTo(0,-27);g.quadraticCurveTo(13,-14,13,22);g.lineTo(-13,22);g.quadraticCurveTo(-13,-14,0,-27);g.closePath();g.fill();g.shadowBlur=0;g.shadowOffsetY=0;
  if(d.fw>0){g.fillStyle="#111827";g.fillRect(-11+(1-d.fw)*5,-25,22*(.5+.5*d.fw),2.5)}
  g.fillStyle="#0d1b2a";g.beginPath();g.ellipse(0,-2,7,11,0,0,TAU);g.fill();
  g.fillStyle="#a5f3fc44";g.beginPath();g.ellipse(0,-5,4.2,5.5,0,0,TAU);g.fill();
  g.fillStyle="#1f2937";g.fillRect(-6,20,4,3);g.fillRect(2,20,4,3);
 }else if(shape==="hatch"){
  if(d.rw>0){g.fillStyle="#1d2733";g.fillRect(-12+(1-d.rw)*6,16,24*(.5+.5*d.rw),4.5)}
  g.fillStyle=color;g.beginPath();g.roundRect(-12,-20,24,40,5);g.fill();g.shadowBlur=0;g.shadowOffsetY=0;
  g.fillStyle="#facc15";g.fillRect(-12,-8,24,3.5);g.fillRect(-10,-20,4,3);g.fillRect(6,-20,4,3);
  g.fillStyle="#12263a";g.beginPath();g.roundRect(-9,-11,18,22,3);g.fill();
  g.fillStyle=color;g.beginPath();g.roundRect(-7.5,-3,15,12,2);g.fill();
  g.fillStyle="#0b121b";g.fillRect(-2.5,-1,5,4);
 }else{ // muscle
  if(d.rw>0){g.fillStyle="#17202b";g.fillRect(-12+(1-d.rw)*6,20,24*(.5+.5*d.rw),3.5)}
  g.fillStyle=color;g.beginPath();g.roundRect(-12.5,-24,25,47,4);g.fill();g.shadowBlur=0;g.shadowOffsetY=0;
  g.fillStyle="#111827cc";g.fillRect(-4.5,-24,3.2,47);g.fillRect(1.3,-24,3.2,47);
  g.fillStyle="#112233";g.beginPath();g.roundRect(-9.5,-5,19,16,2);g.fill();
  g.fillStyle=color;g.beginPath();g.roundRect(-8,1,16,7,1.5);g.fill();
  g.fillStyle="#fde68a";g.fillRect(-10.5,-23,4.5,2.5);g.fillRect(6,-23,4.5,2.5);
 }
 if(d.body<.75){g.strokeStyle="#0009";g.lineWidth=1.5;for(let i=0;i<Math.ceil((1-d.body)*8);i++){const k=i*2.7;g.beginPath();g.moveTo(-8+(k*3)%16,-16+(k*7)%30);g.lineTo(-5+(k*5)%12,-9+(k*7)%30);g.stroke()}}
 g.restore()}
function drawStatus(){const d=car?car.d:FULLD,c=h=>h>.66?"#6fe08f":h>.33?"#f0c35a":"#ef6a6a";sc.clearRect(0,0,270,176);sc.save();sc.translate(58,88);sc.scale(2.3,2.3);
 [[-17,-14,0],[17,-14,1],[-17,15,2],[17,15,3]].forEach(([x,y,i])=>{sc.fillStyle=d.p[i]?"#ef6a6a":c(d.t[i]);sc.fillRect(x-4,y-6,8,12)});
 sc.fillStyle=c(d.fw);sc.fillRect(-15,-27,30,5);sc.fillStyle=c(d.rw);sc.fillRect(-13,21,26,5);sc.fillStyle=c(d.body);sc.fillRect(-8,-22,16,42);sc.fillStyle=c(d.eng);sc.fillRect(-5,4,10,14);sc.restore();
 sc.font="12px system-ui";sc.textAlign="left";const T=d.t.map(x=>Math.round(x*100));
 [["Spoiler przód",d.fw],["Spoiler tył",d.rw],["Silnik",d.eng],["Nadwozie",d.body]].forEach(([n,h],i)=>{sc.fillStyle="#c7d7ef";sc.fillText(n,118,24+i*22);sc.fillStyle=c(h);sc.fillText(Math.round(h*100)+"%",222,24+i*22)});
 sc.fillStyle="#c7d7ef";sc.fillText("Opony przód",118,118);sc.fillText("Opony tył",118,140);sc.fillStyle=c(Math.min(d.t[0],d.t[1]));sc.fillText(`${T[0]}% / ${T[1]}%`+(d.p[0]||d.p[1]?" ✖":""),118,132);sc.fillStyle=c(Math.min(d.t[2],d.t[3]));sc.fillText(`${T[2]}% / ${T[3]}%`+(d.p[2]||d.p[3]?" ✖":""),118,154)}
function draw(){ctx.setTransform(DPR,0,0,DPR,0,0);ctx.clearRect(0,0,W,H);ctx.fillStyle="#24432e";ctx.fillRect(0,0,W,H);if(!track)return;const tg=car||pointAt(0),cx=car?car.x:tg.x,cy=car?car.y:tg.y,zoom=car?(view.zoom||baseZoom(0)):baseZoom(0);
 ctx.save();ctx.translate(W/2,H/2);ctx.scale(zoom,zoom);ctx.translate(-cx,-cy);{const hx=W/2/zoom+10,hy=H/2/zoom+10;for(let ty=Math.floor((cy-hy)/TS);ty<=Math.floor((cy+hy)/TS);ty++)for(let tx=Math.floor((cx-hx)/TS);tx<=Math.floor((cx+hx)/TS);tx++)ctx.drawImage(getTile(tx,ty),tx*TS,ty*TS,TS+.7,TS+.7)}
 ctx.fillStyle="rgba(0,0,0,.22)";for(let i=0;i<skids.length;i+=2)ctx.fillRect(skids[i],skids[i+1],2.5,2.5);
 for(const q of particles){ctx.globalAlpha=q.life/q.max*(q.c?.85:.38);ctx.fillStyle=q.c||"#e1e7eb";ctx.beginPath();ctx.arc(q.x,q.y,q.r,0,TAU);ctx.fill()}ctx.globalAlpha=1;
 ctx.font="bold 11px system-ui";ctx.textAlign="center";for(const b of bots){ctx.fillStyle="#ffffffaa";ctx.fillText(Math.round(b.skill*100)+"%",b.x,b.y-30)}
 for(const b of bots)drawCar(ctx,b.x,b.y,b.a,b.color,false,b.dmg>.15?{fw:1-b.dmg,rw:1,body:1-b.dmg*.8,p:[0,0,0,0]}:null,b.st,b.shape);
 const pm=car?car.model||getCarModel():getCarModel();
 if(car)drawCar(ctx,car.x,car.y,car.a,pm.color,true,car.d,car.st*.5,pm.shape);ctx.restore();
 if(race&&(race.cd>0||race.go>0)){const on=race.cd>0?clamp(Math.floor(5-race.cd)+1,1,5):0,lightScale=clamp(W/520,0.62,1),bw=236*lightScale,bh=64*lightScale,y0=clamp(H*0.04,8,22);ctx.save();ctx.translate(W/2,y0);ctx.scale(lightScale,lightScale);ctx.fillStyle="#0b121bdd";ctx.beginPath();ctx.roundRect(-118,0,236,64,14);ctx.fill();
  for(let i=0;i<5;i++){ctx.beginPath();ctx.arc(-100+i*50,32,19,0,TAU);ctx.fillStyle=race.cd>0?(i<on?"#ff2d2d":"#3a1215"):"#2cff6b";if(race.cd>0?i<on:true){ctx.shadowColor=race.cd>0?"#ff2d2d":"#2cff6b";ctx.shadowBlur=18}ctx.fill();ctx.shadowBlur=0}
  ctx.fillStyle=race.cd>0?"#fff":"#2cff6b";ctx.font="bold 54px system-ui";ctx.textAlign="center";ctx.fillText(race.cd>0?String(Math.ceil(race.cd)):"GO!",0,124);ctx.restore()}}
function prefetch(){if(!car||!track)return;const cx=Math.floor(view.x/TS),cy=Math.floor(view.y/TS);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(!tiles.has((cx+dx)+","+(cy+dy))){getTile(cx+dx,cy+dy);return}}
const audioState={running:false,cd:0,go:0,speedKmh:0,vmaxKmh:308,engineType:"v10",gas:false,brake:false,gear:"N",slip:0,offRoad:0,dead:false,nearestBotDist:9999,nearestBotKmh:0};
function loop(t){const dt=Math.min((t-last)/1000||0,.035);last=t;if(frame%15===0)fit();if(race&&race.state==="running"&&race.cd>0){const cm=car?car.model||getCarModel():getCarModel();audioState.running=true;audioState.cd=race.cd;audioState.go=0;audioState.speedKmh=0;audioState.vmaxKmh=cm.vmax;audioState.engineType=cm.engine;audioState.gas=keys.has("arrowup")||keys.has("w")||touchKeys.has("w");audioState.brake=false;audioState.gear="1";audioState.slip=0;audioState.offRoad=0;audioState.dead=false;audioState.nearestBotDist=9999}else if(!race||race.state!=="running"){audioState.running=false}update(dt);if(window.APEX_AUDIO)APEX_AUDIO.update(audioState);draw();prefetch();frame++;if(frame%3===0){if(car)drawMap();drawStatus()}requestAnimationFrame(loop)}

// ---------- sterowanie dotykowe i wirtualny drążek analogowy ----------
const touchKeys=new Set(),activePointers=new Map();
let analogSteer=0,analogActive=false,steerPointerId=null;
function updateSteerVisual(val,px){
 const pad=$("steerPad"),knob=$("steerKnob"),fill=$("steerFill");
 if(!pad||!knob)return;
 knob.style.transform=`translateX(${px.toFixed(1)}px)`;
 pad.setAttribute("aria-valuenow",String(Math.round(val*100)));
 if(fill){
  const pct=Math.abs(val)*42;
  fill.style.width=`${pct.toFixed(1)}%`;
  fill.style.left=val>=0?"50%":`${(50-pct).toFixed(1)}%`;
 }
}
function resetAnalogSteer(){
 steerPointerId=null;analogActive=false;analogSteer=0;
 const pad=$("steerPad");if(pad)pad.classList.remove("active");
 updateSteerVisual(0,0);
}
function syncTouchButtons(){document.querySelectorAll("[data-key]").forEach(btn=>btn.classList.toggle("active",touchKeys.has(btn.dataset.key)))}
function recomputeTouchKeys(){touchKeys.clear();for(const k of activePointers.values())touchKeys.add(k);syncTouchButtons()}
function clearTouchInputs(){activePointers.clear();touchKeys.clear();syncTouchButtons();resetAnalogSteer()}
function bindTouchControls(){
 document.querySelectorAll("[data-key]").forEach(btn=>{
  const key=btn.dataset.key;
  const down=e=>{e.preventDefault();if(window.APEX_AUDIO)APEX_AUDIO.unlock();if(btn.setPointerCapture)try{btn.setPointerCapture(e.pointerId)}catch{}activePointers.set(e.pointerId,key);recomputeTouchKeys();if(navigator.vibrate)try{navigator.vibrate(10)}catch{}};
  const up=e=>{if(activePointers.has(e.pointerId)){activePointers.delete(e.pointerId);recomputeTouchKeys()}};
  btn.addEventListener("pointerdown",down,{passive:false});
  btn.addEventListener("pointerup",up);
  btn.addEventListener("pointercancel",up);
  btn.addEventListener("lostpointercapture",up);
  btn.addEventListener("contextmenu",e=>e.preventDefault());
 });
 const pad=$("steerPad"),knob=$("steerKnob");
 if(pad&&knob){
  const apply=e=>{
   const r=pad.getBoundingClientRect();
   const kw=knob.offsetWidth||74;
   const maxDx=Math.max(24,(r.width-kw)*0.48);
   const raw=clamp((e.clientX-(r.left+r.width/2))/maxDx,-1,1);
   const dz=0.04,a=Math.abs(raw);
   analogSteer=a<=dz?0:Math.sign(raw)*Math.pow((a-dz)/(1-dz),1.15);
   updateSteerVisual(analogSteer,raw*maxDx);
  };
  pad.addEventListener("pointerdown",e=>{
   e.preventDefault();
   if(window.APEX_AUDIO)APEX_AUDIO.unlock();
   if(steerPointerId!==null)return;
   steerPointerId=e.pointerId;analogActive=true;
   pad.classList.add("active");
   if(pad.setPointerCapture)try{pad.setPointerCapture(e.pointerId)}catch{}
   apply(e);
   if(navigator.vibrate)try{navigator.vibrate(8)}catch{}
  },{passive:false});
  pad.addEventListener("pointermove",e=>{
   if(e.pointerId!==steerPointerId)return;
   e.preventDefault();
   apply(e);
  },{passive:false});
  const endSteer=e=>{if(e.pointerId===steerPointerId)resetAnalogSteer()};
  pad.addEventListener("pointerup",endSteer);
  pad.addEventListener("pointercancel",endSteer);
  pad.addEventListener("lostpointercapture",endSteer);
  pad.addEventListener("contextmenu",e=>e.preventDefault());
 }
}
let wakeLock=null;
async function requestWakeLock(){if("wakeLock" in navigator&&document.visibilityState==="visible")try{wakeLock=await navigator.wakeLock.request("screen")}catch{}}
function releaseWakeLock(){if(wakeLock)try{wakeLock.release();wakeLock=null}catch{}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&race?.state==="running")requestWakeLock();else if(document.visibilityState==="hidden"){clearTouchInputs();keys.clear();if(race?.state==="running")toggle()}});

function openSheet(mode){
 document.body.classList.remove("show-settings","show-laps");
 if(mode){document.body.classList.add("sheet-open",mode==="settings"?"show-settings":"show-laps");if(race?.state==="running")toggle()}
 else document.body.classList.remove("sheet-open");
}
const closeSheets=()=>openSheet(null);
window.APEX_ANDROID_BACK=()=>{if(document.body.classList.contains("sheet-open")){closeSheets();return true}if(race?.state==="running"){toggle();return true}return false};

async function toggleFullscreen(){
 try{
  if(!document.fullscreenElement){await document.documentElement.requestFullscreen();if(screen.orientation?.lock)screen.orientation.lock("landscape").catch(()=>{})}
  else await document.exitFullscreen();
 }catch{}
 setTimeout(fit,180);
}

// ---------- PWA: instalacja i bezpieczne aktualizacje wersji ----------
let deferredInstallPrompt=null;
const installBtn=$("installBtn");
const isStandalone=()=>window.matchMedia("(display-mode: standalone)").matches||window.matchMedia("(display-mode: fullscreen)").matches||window.navigator.standalone===true;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredInstallPrompt=e;if(installBtn&&!isStandalone())installBtn.hidden=false});
window.addEventListener("appinstalled",()=>{deferredInstallPrompt=null;if(installBtn)installBtn.hidden=true;toast("Zainstalowano APEX Racing!",1)});
if(installBtn){
 if(isStandalone())installBtn.hidden=true;
 installBtn.addEventListener("click",async()=>{
  if(deferredInstallPrompt){await deferredInstallPrompt.prompt();try{await deferredInstallPrompt.userChoice}catch{}deferredInstallPrompt=null;installBtn.hidden=true}
 });
}
if("serviceWorker" in navigator&&location.protocol.startsWith("http")){
 window.addEventListener("load",()=>{
  navigator.serviceWorker.register("/sw.js").then(reg=>{
   reg.addEventListener("updatefound",()=>{
    const sw=reg.installing;if(!sw)return;
    sw.addEventListener("statechange",()=>{
     if(sw.state==="installed"&&navigator.serviceWorker.controller){
      toast("Dostępna nowa wersja gry — zostanie wczytana przy starcie",1);
     }
    });
   });
  }).catch(()=>{});
 });
}
fetch("/version.json").then(r=>r.ok?r.json():null).then(v=>{if(v&&$("verChip"))$("verChip").textContent=`◉ ${v.label} (${v.versionName})`}).catch(()=>{});

// ---------- zdarzenia UI ----------
$("track").addEventListener("change",()=>{if(!race||race.state==="finished"){car=null;bots=[];setTrack()}});
for(const id of["opponents","laps"])$(id).addEventListener("input",()=>{$(id==="laps"?"lapValue":"opponentValue").textContent=$(id).value});
const PRE={easy:[55,0,85,98],normal:[100,50,95,110],hard:[100,80,100,114]},SL=["hd","damage","aimin","aimax","opponents","laps"],showSl=id=>{const e=$(id==="laps"?"lapValue":id==="opponents"?"opponentValue":id+"Value");if(e)e.textContent=$(id).value+(id==="opponents"||id==="laps"?"":"%")};
$("preset").addEventListener("change",()=>{const p=PRE[$("preset").value];if(p)["damage","hd","aimin","aimax"].forEach((id,i)=>{$(id).value=p[i];showSl(id)})});
for(const id of["damage","hd","aimin","aimax"])$(id).addEventListener("input",()=>{showSl(id);$("preset").value="custom"});
$("start").addEventListener("click",()=>{closeSheets();start()});$("action").addEventListener("click",()=>race?.state==="paused"?toggle():start());$("pause").addEventListener("click",toggle);
if($("mPause"))$("mPause").addEventListener("click",toggle);
if($("mReset"))$("mReset").addEventListener("click",resetCar);
if($("mSettings"))$("mSettings").addEventListener("click",()=>openSheet("settings"));
if($("mLaps"))$("mLaps").addEventListener("click",()=>openSheet("laps"));
if($("mFull"))$("mFull").addEventListener("click",toggleFullscreen);
if($("sheetBackdrop"))$("sheetBackdrop").addEventListener("click",closeSheets);
document.querySelectorAll("[data-close-sheet]").forEach(b=>b.addEventListener("click",closeSheets));
// ---------- audio UI (silnik i 5 utworów wyścigowych) ----------
function setupAudioUI(){
 const A=window.APEX_AUDIO;if(!A)return;
 const sel=$("songSelect"),mv=$("musicVol"),sv=$("sfxVol"),mvVal=$("musicVolValue"),svVal=$("sfxVolValue");
 const syncMute=()=>{const m=A.getPrefs().muted,icon=m?"🔇":"🔊";if($("muteBtn")){$("muteBtn").textContent=icon;$("muteBtn").classList.toggle("muted",m)}if($("mMute"))$("mMute").textContent=icon};
 const syncSong=(song,idx)=>{if(sel)sel.value=String(idx);if($("nextSongBtn"))$("nextSongBtn").textContent=`♪ ${song.name}`};
 if(sel){sel.innerHTML=A.songs.map((s,i)=>`<option value="${i}">${i+1}. ${s.name} (${s.bpm} BPM)</option>`).join("");sel.value=String(A.getPrefs().trackIndex);sel.addEventListener("change",()=>{A.unlock();const s=A.setTrack(Number(sel.value));toast(`♪ ${s.name}`,1)})}
 const doNext=()=>{const s=A.nextTrack();toast(`♪ ${s.name}`,1)};
 const doPrev=()=>{A.unlock();const s=A.prevTrack();toast(`♪ ${s.name}`,1)};
 const doMute=()=>{A.unlock();const m=A.toggleMute();syncMute();toast(m?"Dźwięk wyciszony":"Dźwięk włączony",1)};
 if($("nextSong"))$("nextSong").addEventListener("click",doNext);
 if($("prevSong"))$("prevSong").addEventListener("click",doPrev);
 if($("nextSongBtn"))$("nextSongBtn").addEventListener("click",doNext);
 if($("mNextSong"))$("mNextSong").addEventListener("click",doNext);
 if($("muteBtn"))$("muteBtn").addEventListener("click",doMute);
 if($("mMute"))$("mMute").addEventListener("click",doMute);
 if(mv){mv.value=String(Math.round(A.getPrefs().musicVol*100));if(mvVal)mvVal.textContent=mv.value+"%";mv.addEventListener("input",()=>{A.unlock();A.setMusicVol(Number(mv.value)/100);if(mvVal)mvVal.textContent=mv.value+"%"})}
 if(sv){sv.value=String(Math.round(A.getPrefs().sfxVol*100));if(svVal)svVal.textContent=sv.value+"%";sv.addEventListener("input",()=>{A.unlock();A.setSfxVol(Number(sv.value)/100);if(svVal)svVal.textContent=sv.value+"%"})}
 A.onTrackChange(syncSong);
 syncSong(A.getCurrentSong(),A.getPrefs().trackIndex);
 syncMute();
}
document.addEventListener("pointerdown",()=>{if(window.APEX_AUDIO)APEX_AUDIO.unlock()},{once:true,passive:true});
document.addEventListener("keydown",e=>{if(window.APEX_AUDIO)APEX_AUDIO.unlock();const k=e.key.toLowerCase();if(e.target.tagName==="SELECT"||e.target.tagName==="INPUT")return;if(["arrowup","arrowdown","arrowleft","arrowright"," "].includes(k))e.preventDefault();if(k==="p"&&!e.repeat)toggle();else if(k==="r"&&!e.repeat)resetCar();else if(k==="m"&&!e.repeat&&window.APEX_AUDIO){const m=APEX_AUDIO.toggleMute(),icon=m?"🔇":"🔊";if($("muteBtn")){$("muteBtn").textContent=icon;$("muteBtn").classList.toggle("muted",m)}if($("mMute"))$("mMute").textContent=icon}else if(k==="escape")closeSheets();else keys.add(k)});
document.addEventListener("keyup",e=>keys.delete(e.key.toLowerCase()));window.addEventListener("blur",()=>{keys.clear();clearTouchInputs();if(race?.state==="running")toggle()});
// ---------- wybór modelu auta i podgląd parametrów ----------
function renderCarStats(m){
 const box=$("carStats");if(!box)return;
 const bar=(label,pct,val,col)=>`<div class="cs-row"><span>${label}</span><div class="cs-bar"><i style="width:${clamp(pct,10,100)}%;background:${col}"></i></div><strong>${val}</strong></div>`;
 box.innerHTML=`<div class="cs-head"><span class="cs-dot" style="background:${m.color}"></span><b>${m.name}</b><small>${m.tag}</small></div>`
  +bar("V-max",((m.vmax-230)/105)*100,`${m.vmax} km/h`,"#60a5fa")
  +bar("Przysp.",((m.accel-0.8)/0.45)*100,`${Math.round(m.accel*100)}%`,"#4ade80")
  +bar("Przyczep.",((m.grip-0.65)/0.58)*100,`${Math.round(m.grip*100)}%`,"#c084fc")
  +bar("Skręcanie",((m.steer-0.72)/0.52)*100,`${Math.round(m.steer*100)}%`,"#fbbf24")
  +`<p class="cs-desc">${m.desc}</p>`;
}
function setupCarUI(){
 const sels=[$("carModel"),$("carModelQuick")].filter(Boolean);
 const opts=CAR_KEYS.map(k=>`<option value="${k}">${CARS[k].name} · ${CARS[k].tag}</option>`).join("");
 sels.forEach(s=>{s.innerHTML=opts;s.value=selectedCarId});
 const applyCar=id=>{
  if(!CARS[id])return;
  selectedCarId=id;
  try{localStorage.setItem(CAR_STORE,id)}catch{}
  sels.forEach(s=>s.value=id);
  const m=getCarModel();
  renderCarStats(m);
  if(window.APEX_AUDIO)APEX_AUDIO.setEngine(m.engine);
  if(car&&(!race||race.state!=="running")){car.model=m}
  else if(car&&race&&race.state==="paused"){car.model=m}
 };
 sels.forEach(s=>s.addEventListener("change",()=>{applyCar(s.value);const m=getCarModel();toast(`Wybrano: ${m.name} (${m.tag})`,1)}));
 renderCarStats(getCarModel());
}
setupCarUI();setupAudioUI();bindTouchControls();fit();setTrack();requestAnimationFrame(loop);
