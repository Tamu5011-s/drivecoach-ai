/* フリー走行（AIコーチつき）。街の道路・信号・標識・まわりの車（AI）・運転のチェック・診断はここ。
   座標：x=東、z=南（マイナスが北）。車は th=0 で北向き、th が増えると右に回る。
   道路は G の位置に縦横に通っていて、日本と同じ左側通行です。
   交差点の種類：まん中の4つ＝信号、外周の丁字路＝つき当たる側に「止まれ」、四すみ＝カーブ。
   制限速度：ふつうは40km/h（標識なし）。まん中の公園をかこむ道だけ30km/hで、入口に標識がある（速度の横の丸い表示は、今の道の制限速度）。 */
const FD={
  G:[-1050,-350,350,1050], // 道路の中心線の位置（縦も横も同じ）。間を広くすると直線が長くなり、追い越ししやすい
  SP:700,                  // 交差点と交差点の間の長さ（G の間隔と同じにする）
  HALF:60,                 // 道路の半分の幅（片側1車線）
  LANE:30,                 // 車線の中心までの距離
  EDGE:1110,               // 街の端
  LIM:40,                  // ふつうの制限速度 km/h（標識なし）
  LIM_ZONE:30,             // 公園のまわり（4区間）だけの制限速度。ここには標識を立てる
  NPC:10,                  // まわりの車の台数
  CYC:[9,2.5,2.5],         // 信号の長さ（秒）：青・黄・両方赤
  MIN_TIME:60,             // コインがもらえる最低走行時間（秒）
  // 街の駐車場（parking.js）。道路わきのブロックに作る。in：入口がある側（道路がある側）。0番目は AIコーチの練習のゴール
  PARKS:[
    {x0:-610,x1:-410,z0:600,z1:800,in:'e'},     // スタート地点の左（西）。AIコーチのゴール
    {x0:410,x1:610,z0:-800,z1:-600,in:'w'},     // 北東のブロック
    {x0:-800,x1:-600,z0:-290,z1:-90,in:'n'}     // 西のブロック
  ],
  clock:0
};
const wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a));
const nearG=v=>FD.G.reduce((p,g)=>Math.abs(v-g)<Math.abs(v-p)?g:p,FD.G[0]);
const gIdx=v=>FD.G.indexOf(nearG(v));
/* 道路の区間ごとの制限速度。g＝その道路の位置、p＝道路にそった位置。まん中の公園をかこむ4区間だけ LIM_ZONE */
const limAt=(g,p)=>(g===FD.G[1]||g===FD.G[2])&&p>FD.G[1]&&p<FD.G[2]?FD.LIM_ZONE:FD.LIM;
const isEdge=i=>i===0||i===FD.G.length-1;
/* 交差点の種類：'sig'＝信号、'T'＝丁字路（止まれ）、'corner'＝四すみ */
const kindOf=(i,j)=>isEdge(i)&&isEdge(j)?'corner':!isEdge(i)&&!isEdge(j)?'sig':'T';
/* 丁字路で「止まれ」がある向き（'h'＝東西に走る車、'v'＝南北に走る車） */
const stopAxis=(i,j)=>isEdge(i)?'h':'v';
/* 信号の色：'g' 青、'y' 黄、'r' 赤。ax は走る向き（'v' 南北／'h' 東西） */
const PER=2*(FD.CYC[0]+FD.CYC[1]+FD.CYC[2]);
function light(i,j,ax){
  let p=(FD.clock+((i+j)%2)*PER/4)%PER;          // 交差点ごとに少しずらす
  if(ax==='h')p=(p+PER/2)%PER;
  return p<FD.CYC[0]?'g':p<FD.CYC[0]+FD.CYC[1]?'y':'r';
}
const DIRS=[[1,0],[-1,0],[0,1],[0,-1]];
/* 車の大きさ（上から見た四角の半分の幅 hw・半分の長さ hl）。車ごとに1回だけ形から測る */
const DIM={};
function carDim(def){
  if(DIM[def.id])return DIM[def.id];
  const g=new THREE.Group();def.build(g,{'-1':[],'1':[]});
  const b=new THREE.Box3().setFromObject(g);
  return DIM[def.id]={hw:(b.max.x-b.min.x)/2,hl:(b.max.z-b.min.z)/2};
}
/* 2台の車（上から見た向きつきの四角）が重なっているか。a,b={x,z,th,hw,hl} */
function hitBox(a,b){
  const ax=[[Math.sin(a.th),-Math.cos(a.th)],[Math.cos(a.th),Math.sin(a.th)]],bx=[[Math.sin(b.th),-Math.cos(b.th)],[Math.cos(b.th),Math.sin(b.th)]];
  const dx=b.x-a.x,dz=b.z-a.z;
  const r=(o,f,u)=>o.hl*Math.abs(f[0][0]*u[0]+f[0][1]*u[1])+o.hw*Math.abs(f[1][0]*u[0]+f[1][1]*u[1]);   // 軸 u に映した半分の長さ
  return[...ax,...bx].every(u=>Math.abs(dx*u[0]+dz*u[1])<=r(a,ax,u)+r(b,bx,u));
}

/* ---- 街をつくる ---- */
const gF=new THREE.Group();scene.add(gF);gF.visible=false;
box(4000,1,4000,M_GRASS,0,-.5,0,gF);
const M_POLE=mat(0x7b8590),M_HOUSE=mat(0x2b3137);
function signMat(draw){
  const c=document.createElement('canvas');c.width=c.height=128;draw(c.getContext('2d'));
  return new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true});
}
const M_STOP=signMat(x=>{   // 止まれ（赤い逆三角）
  x.fillStyle='#d21f1f';x.strokeStyle='#fff';x.lineWidth=7;x.lineJoin='round';
  x.beginPath();x.moveTo(6,12);x.lineTo(122,12);x.lineTo(64,120);x.closePath();x.fill();x.stroke();
  x.fillStyle='#fff';x.font='bold 30px sans-serif';x.textAlign='center';x.fillText('止まれ',64,56);
});
const M_LIM={};
[FD.LIM_ZONE].forEach(v=>M_LIM[v]=signMat(x=>{   // 最高速度（赤い丸に青い数字）
  x.fillStyle='#fff';x.beginPath();x.arc(64,64,60,0,7);x.fill();
  x.strokeStyle='#d21f1f';x.lineWidth=14;x.beginPath();x.arc(64,64,52,0,7);x.stroke();
  x.fillStyle='#1d4fa3';x.font='bold 58px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(v,64,68);
}));
/* 標識を1本立てる：(x,z) に、走ってくる車（向き dx,dz）のほうを向けて */
function sign(m,x,z,dx,dz,w,h){
  box(2.5,h,2.5,M_POLE,x,h/2,z,gF);
  const p=new THREE.Mesh(new THREE.PlaneGeometry(w,w),m);
  p.position.set(x,h+w/2-2,z);p.rotation.y=Math.atan2(-dx,-dz);gF.add(p);
}
const SIGS=[];   // 信号：{i,j,v:{g,y,r},h:{g,y,r},st}
const LAMP_ON={g:0x19d27a,y:0xffc21a,r:0xff3b30},LAMP_OFF=0x1b2228;
(function buildTown(){
  const L=FD.EDGE*2,H=FD.HALF,near=v=>FD.G.some(g=>Math.abs(v-g)<H+6);
  FD.G.forEach(g=>{
    box(H*2,.6,L,M_ROAD,g,.3,0,gF);                 // 縦の道路
    box(L,.62,H*2,M_ROAD,0,.31,g,gF);                // 横の道路
    for(let t=-FD.EDGE;t<FD.EDGE;t+=30){
      if(near(t+8))continue;
      box(3,.3,16,M_WHITE,g,.66,t+8,gF);            // 中央線（縦）：白い破線＝はみ出して追い越してよい
      box(16,.3,3,M_WHITE,t+8,.66,g,gF);            // 中央線（横）
    }
  });
  // 交差点ごとに、信号・止まれ・停止線・制限速度の標識
  FD.G.forEach((X,i)=>FD.G.forEach((Z,j)=>{
    const k=kindOf(i,j);
    let S0=null;
    if(k==='sig'){
      const lm=()=>({g:new THREE.MeshBasicMaterial({color:LAMP_OFF}),y:new THREE.MeshBasicMaterial({color:LAMP_OFF}),r:new THREE.MeshBasicMaterial({color:LAMP_OFF})});
      S0={i,j,v:lm(),h:lm(),st:{v:'',h:''}};SIGS.push(S0);
    }
    DIRS.forEach(([dx,dz])=>{
      // この交差点に (dx,dz) 向きで入ってくる車線。左＝(dz,-dx)
      const ii=i-dx,jj=j-dz;if(ii<0||jj<0||ii>=FD.G.length||jj>=FD.G.length)return;   // その方向に道がない
      const lx=dz,lz=-dx,ax=dx?'h':'v';
      const stopLine=()=>box(dx?4:H,.3,dx?H:4,M_WHITE,X-dx*(H+6)+lx*H/2,.67,Z-dz*(H+6)+lz*H/2,gF);
      if(k==='sig'){
        stopLine();
        const hx=X+dx*(H+4)+lx*FD.LANE,hz=Z+dz*(H+4)+lz*FD.LANE,px=X+dx*(H+4)+lx*(H+6),pz=Z+dz*(H+4)+lz*(H+6);
        box(3,46,3,M_POLE,px,23,pz,gF);                                                   // 柱
        const al=H+6-FD.LANE;box(dx?2:al,2,dx?al:2,M_POLE,(px+hx)/2,44,(pz+hz)/2,gF);      // 腕
        box(dx?4:34,12,dx?34:4,M_HOUSE,hx,40,hz,gF);                                       // 信号の箱
        const M=S0[ax];
        [['g',11],['y',0],['r',-11]].forEach(([c,o])=>                                     // 左から青・黄・赤
          box(dx?1:8,8,dx?8:1,M[c],hx+lx*o-dx*2.3,40,hz+lz*o-dz*2.3,gF));
      }else if(k==='T'&&stopAxis(i,j)===ax){
        stopLine();
        sign(M_STOP,X-dx*(H+14)+lx*(H+9),Z-dz*(H+14)+lz*(H+9),dx,dz,18,22);
      }
    });
    // 交差点を出たところに、その先の道の制限速度
    DIRS.forEach(([dx,dz])=>{
      const ii=i+dx,jj=j+dz;if(ii<0||jj<0||ii>=FD.G.length||jj>=FD.G.length)return;
      const lx=dz,lz=-dx,lim=dx?limAt(Z,X+dx*FD.SP/2):limAt(X,Z+dz*FD.SP/2);
      if(lim===FD.LIM)return;   // ふつうの道（40km/h）には標識を立てない
      sign(M_LIM[lim],X+dx*(H+60)+lx*(H+9),Z+dz*(H+60)+lz*(H+9),dx,dz,16,22);
    });
  }));
  // 建物と公園（ブロックごと。ブロックのふちに並べる）
  const C=[0xb8a99a,0x9fb3c8,0xc4b7a6,0xa8b8a0,0xd9c7a1,0x8fa1b3,0xc9b2b2];
  let seed=7;const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;
  const B=[];for(let a=0;a<FD.G.length-1;a++)B.push((FD.G[a]+FD.G[a+1])/2);
  const O=[-215,-75,75,215];
  B.forEach(bx=>B.forEach(bz=>{
    if(bx===0&&bz===0){                              // まんなかは公園
      box(560,.8,560,mat(0x6fa86a),0,.4,0,gF);
      for(let i=0;i<16;i++){const a=i/16*Math.PI*2;box(16,36,16,M_TREE,Math.cos(a)*190,18,Math.sin(a)*190,gF)}
      return;
    }
    O.forEach(ox=>O.forEach(oz=>{
      if(Math.abs(ox)<200&&Math.abs(oz)<200)return; // 中は見えないので置かない
      const h=30+Math.floor(rnd()*90),hx=bx+ox,hz=bz+oz;
      if(FD.PARKS.some(p=>hx+61>p.x0&&hx-61<p.x1&&hz+61>p.z0&&hz-61<p.z1))return;   // 駐車場の場所には建てない
      box(110,h,110,mat(C[Math.floor(rnd()*C.length)]),hx,h/2,hz,gF);
    }));
  }));
})();
/* 信号の色を表示に反映（変わったときだけ） */
function updSig(){
  SIGS.forEach(s=>['v','h'].forEach(ax=>{
    const c=light(s.i,s.j,ax);if(s.st[ax]===c)return;s.st[ax]=c;
    ['g','y','r'].forEach(k=>s[ax][k].color.setHex(k===c?LAMP_ON[k]:LAMP_OFF));
  }));
}

/* ---- まわりの車（AI） ----
   交差点ごとに「直進・左折・右折」を自分で選ぶ。
   ・同じ向きの前の車（と自分の車）には車間をあけてついていく
   ・信号が赤・黄なら停止線で止まる。「止まれ」では一度止まって、左右があいてから進む
   ・交差点の中にちがう向きの車がいるときは、入らずに待つ（ぶつかり合って動けなくなるのを防ぐ） */
let npcs=[];
function npcPos(n){
  const a={x:FD.G[n.i],z:FD.G[n.j]},b={x:FD.G[n.ti],z:FD.G[n.tj]};
  const dx=Math.sign(b.x-a.x),dz=Math.sign(b.z-a.z);
  return{x:a.x+(b.x-a.x)*n.t+dz*FD.LANE,z:a.z+(b.z-a.z)*n.t-dx*FD.LANE,dx,dz};   // 左側の車線（進行方向の左＝(dz,-dx)）
}
/* (i,j)→(ti,tj) と走ってきた車が、(ti,tj) の交差点でどこへ行くかを選ぶ（直進しやすい） */
function pickNext(i,j,ti,tj){
  const N=FD.G.length;
  const opts=DIRS.map(([a,b])=>[ti+a,tj+b]).filter(([a,b])=>a>=0&&b>=0&&a<N&&b<N&&!(a===i&&b===j));
  const dx=ti-i,dz=tj-j,w=opts.map(([a,b])=>(a-ti===dx&&b-tj===dz)?3:1);
  let r=Math.random()*w.reduce((a,b)=>a+b,0),k=0;while(r>w[k]){r-=w[k];k++}
  return opts[k];
}
/* 次の交差点で右折するか（行き先は手前で決めておく。右折する車は、対向車に道をゆずる） */
const turnsRight=n=>{const ax=n.ti-n.i,az=n.tj-n.j,bx=n.nx[0]-n.ti,bz=n.nx[1]-n.tj;return ax*bz-az*bx>0};
function npcNext(n){
  n.i=n.ti;n.j=n.tj;[n.ti,n.tj]=n.nx;n.nx=pickNext(n.i,n.j,n.ti,n.tj);n.stopped=false;n.wait=0;
}
/* 右折する n の前に、対向車（交差点の中、またはもうすぐ入ってくる車）がいるか */
function oncoming(n){
  const X=FD.G[n.ti],Z=FD.G[n.tj];
  const opp=(x,z,t,v)=>Math.cos(t-n.th)<-.7&&Math.hypot(x-X,z-Z)<FD.HALF+90+v*1.5&&(v>3||Math.hypot(x-X,z-Z)<FD.HALF);
  return opp(S.px,S.py,S.th,S.v*1.8)||npcs.some(o=>o!==n&&opp(o.x,o.z,o.th,o.v)&&!(o.i===n.ti&&o.j===n.tj&&o.t>.08));   // 交差点を出ていった車は除く
}
function freeBegin(nNpc){
  npcs.forEach(n=>gF.remove(n.g));npcs=[];FD.clock=0;
  const pool=CARS.filter(c=>c.id!==CAR.id),N=FD.G.length;
  let tries=0;
  while(npcs.length<(nNpc||FD.NPC)&&tries++<300){
    const i=Math.floor(Math.random()*N),j=Math.floor(Math.random()*N);
    const nb=DIRS.map(([a,b])=>[i+a,j+b]).filter(([a,b])=>a>=0&&b>=0&&a<N&&b<N);
    const [ti,tj]=nb[Math.floor(Math.random()*nb.length)];
    const n={i,j,ti,tj,nx:pickNext(i,j,ti,tj),t:.15+Math.random()*.65,v:0,vf:.72+Math.random()*.2,stopped:false,wait:0};
    const p=npcPos(n);
    if(Math.hypot(p.x-S.px,p.z-S.py)<300)continue;                                  // 自分の近くには出さない
    if(npcs.some(o=>Math.hypot(o.x-p.x,o.z-p.z)<150))continue;
    const def=pool[npcs.length%pool.length];
    n.g=new THREE.Group();def.build(n.g,{'-1':[],'1':[]});gF.add(n.g);n.dim=carDim(def);
    n.x=p.x;n.z=p.z;n.th=Math.atan2(p.dx,-p.dz);
    npcs.push(n);
  }
  S.F={spd:0,wrong:0,wrongRun:0,off:0,tail:0,harsh:0,noSig:0,fastTurn:0,hits:0,turns:0,goodTurns:0,dist:0,
       sigRun:0,stopRun:0,cent:0,centRun:0,roll:0,rolling:false,rail:0,railCD:0,parks:0,parkT:0,lim:FD.LIM,apN:'',apV:99,passT:0,
       inX:false,thIn:0,vMaxX:0,lastW:0,lastWt:-99,harshCD:0,hitCD:0,note:'',noteGood:true,noteT:0,tip:0};
  npcs.forEach(n=>{n.g.position.set(n.x,0,n.z);n.g.rotation.y=-n.th});
  updSig();lotReset();S.y=0;S.pitch=0;S.gear='P';gearUI();
}
/* 交差点(i,j)の中に、me と向きのちがう車（自分の車も）がいるか。r を広げると「近づいてくる車」も見る */
function crossBusy(me,i,j,r){
  const X=FD.G[i],Z=FD.G[j],th=me.th,mi=npcs.indexOf(me);
  const hit=(x,z,t,rr)=>Math.abs(x-X)<rr&&Math.abs(z-Z)<rr&&Math.abs(Math.cos(t-th))<.7;   // 横切る向き・曲がっている途中の車
  // 同時に入りそうなときは、番号の小さい車（で、動いている車）を先に行かせる（おたがいに待ち続けないように）
  const pl=carDim(CAR).hl;   // 車体の後ろが交差点に残っているあいだも「中にいる」とみなす
  return hit(S.px,S.py,S.th,r+pl)||npcs.some((o,k)=>o!==me&&(hit(o.x,o.z,o.th,r+o.dim.hl)||(r<FD.HALF+20&&k<mi&&o.v>5&&hit(o.x,o.z,o.th,FD.HALF+35+o.dim.hl))));
}
function npcStep(dt){
  npcs.forEach(n=>{
    const p=npcPos(n),fx=p.dx,fz=p.dz,ax=fx?'h':'v';
    let want=(fx?limAt(FD.G[n.j],n.x):limAt(FD.G[n.i],n.z))*1.8*n.vf;   // 制限速度より少しおそく走る
    const brake=d=>{want=Math.min(want,Math.sqrt(2*45*Math.max(0,d)))};   // 距離 d で止まれる速さ
    // 前の車（同じ向き）と自分の車
    const ahead=(x,z,t,lead,hl)=>{
      const rx=x-n.x,rz=z-n.z,al=rx*fx+rz*fz,lt=Math.abs(rx*fz-rz*fx);
      if(al<=0||al>150)return;
      if(lead||Math.cos(t-n.th)>=.5){if(lt<22)brake(al-(n.dim.hl+hl+14))}   // 前を同じ向きに走る車：車の長さに合わせて、すき間を14あける
      else if(al<n.dim.hl+hl+10&&lt<n.dim.hw+hl)brake(al-n.dim.hl-hl*.5);   // 目の前を横切る車：ぶつかる手前で止まる
    };
    ahead(S.px,S.py,S.th,true,carDim(CAR).hl);
    // 同じ道を前に走っている車（曲がっている途中で横を向いていても、ついていく相手）
    const lead=o=>(o.i===n.i&&o.j===n.j&&o.ti===n.ti&&o.tj===n.tj)||(o.i===n.ti&&o.j===n.tj);
    npcs.forEach(o=>{if(o!==n)ahead(o.x,o.z,o.th,lead(o),o.dim.hl)});
    // 交差点の手前（停止線までの距離 d）
    const d=(1-n.t)*FD.SP-(FD.HALF+8)-n.dim.hl,k=kindOf(n.ti,n.tj);
    if(d>-3&&d<160){
      let stop=false;
      if(k==='sig'){const L=light(n.ti,n.tj,ax);stop=L==='r'||(L==='y'&&d>n.v*.9)}
      else if(k==='T'&&stopAxis(n.ti,n.tj)===ax&&!n.stopped){
        stop=true;
        if(d<10&&n.v<3){n.wait+=dt;if(n.wait>1&&(n.idle>20||!crossBusy(n,n.ti,n.tj,FD.HALF+170)))n.stopped=true}
      }
      if(!stop&&d<35&&n.idle<=20&&crossBusy(n,n.ti,n.tj,FD.HALF+6))stop=true;
      if(!stop&&d<35&&n.idle<=20&&turnsRight(n)&&oncoming(n))stop=true;   // 右折は対向車が先
      const straight=n.nx[0]-n.ti===n.ti-n.i&&n.nx[1]-n.tj===n.tj-n.j;
      if(!straight)want=Math.min(want,26+Math.max(0,d)*.5);   // 曲がるときは減速する
      if(stop)brake(d-1);
    }
    n.v+=clamp(want-n.v,-110*dt,40*dt);n.v=Math.max(0,n.v);
    n.idle=n.v<1?(n.idle||0)+dt:n.v>8?0:(n.idle||0);   // 長く待ちすぎたら（20秒）、ゆずり合いで動けなくならないよう先に進む
    n.t+=n.v*dt/FD.SP;
    if(n.t>=1){n.t-=1;npcNext(n)}
    const q=npcPos(n),kk=1-Math.exp(-dt*6);
    n.x+=(q.x-n.x)*kk;n.z+=(q.z-n.z)*kk;
    n.th+=wrapA(Math.atan2(q.dx,-q.dz)-n.th)*kk;
    n.g.position.set(n.x,0,n.z);n.g.rotation.y=-n.th;
  });
}

/* 街の駐車場（FD.PARKS）の中なら、その駐車場 */
const parkAt=(x,z)=>FD.PARKS.find(p=>x>=p.x0&&x<=p.x1&&z>=p.z0&&z<=p.z1)||null;
/* ---- 自分の車がどこを走っているか ---- */
function roadAt(x,z,th){
  const gx=nearG(x),gz=nearG(z),inB=Math.abs(x)<=FD.EDGE&&Math.abs(z)<=FD.EDGE;
  const onV=inB&&Math.abs(x-gx)<FD.HALF,onH=inB&&Math.abs(z-gz)<FD.HALF;
  let lat=null;   // マイナス＝左側（正しい）、プラス＝右側（逆走）
  if(onV&&!onH&&Math.abs(Math.cos(th))>.7)lat=(x-gx)*Math.cos(th);
  if(onH&&!onV&&Math.abs(Math.sin(th))>.7)lat=(z-gz)*Math.sin(th);
  if(!onV&&!onH&&x>FD.EDGE-20){   // 街の外：頂上の駐車場、くねくね山道（hill.js）
    if(inLot(x,z))return{on:true,inX:false,onV,onH,lat:null,gx,gz,lot:true};
    const h=hillAt(x,z);
    if(h&&Math.abs(h.d)<FD.HALF){
      const c=Math.cos(th-h.ang);   // 道の向きと同じなら、道の右側＝プラス
      return{on:true,inX:false,onV,onH,lat:Math.abs(c)>.7?(c>0?h.d:-h.d):null,gx,gz,hill:h};
    }
  }
  if(!onV&&!onH){const p=parkAt(x,z);if(p)return{on:true,inX:false,onV,onH,lat:null,gx,gz,lot:true,park:p}}   // 街の駐車場
  return{on:onV||onH,inX:onV&&onH,onV,onH,lat,gx,gz};
}
/* 進行方向の先にある、いちばん近い交差点 {i,j,al（距離）} */
function crossNext(){
  const fx=Math.sin(S.th),fz=-Math.cos(S.th);let best=null;
  FD.G.forEach((gx,i)=>FD.G.forEach((gz,j)=>{
    const rx=gx-S.px,rz=gz-S.py,al=rx*fx+rz*fz,lt=Math.abs(rx*fz-rz*fx);
    if(al>0&&lt<FD.HALF+10&&(!best||al<best.al))best={i,j,al}}));
  return best;
}
function nextCross(){const c=crossNext();return c?c.al:1e9}
const myAxis=()=>Math.abs(Math.sin(S.th))>Math.abs(Math.cos(S.th))?'h':'v';

/* ---- AIコーチ：毎フレーム、運転を見てアドバイスを選ぶ ---- */
/* ---- AT車のシフトレバー（P・R・N・D） ----
   P＝駐車（動かない）、R＝バック、N＝ニュートラル（力が伝わらない）、D＝前に進む。
   現実と同じく、P から出すときはブレーキを踏む。R・P に入れる／R から出すときは、止まってから。 */
const GEARS=['P','R','N','D'];
function gearUI(){
  let on=null;document.querySelectorAll('#gear span').forEach(b=>{const p=b.dataset.g===S.gear;b.setAttribute('aria-pressed',p);if(p)on=b});
  const k=document.querySelector('#gear .knob');if(on&&k)k.style.top=(on.offsetTop+on.offsetHeight/2)+'px';   // つまみを今のシフトの横へ
}
function shift(g){
  if(!S||!S.F||!GEARS.includes(g)||g===S.gear)return;
  const moving=Math.abs(S.v)>2;
  if(S.gear==='P'&&inp.b<.1){coachNote('Pから動かすときは、ブレーキを踏んだままシフトを入れよう。',false);return}
  if(moving&&(g==='P'||g==='R'||S.gear==='R')){coachNote('車が止まってから、シフトを'+g+'に入れよう。',false);return}
  S.gear=g;gearUI();
  if(g==='R')coachNote('R（バック）：後ろをよく見て、ゆっくり下がろう。',true);
}
/* シフトレバーはスライド式：つまみ（光っている文字）を押さえたまま上下に滑らせる。
   1段ずつ動くので、P→D は R・N を通る（現実のAT車と同じ）。ルールに合わないところで止まる */
(function(){
  const el=$('gear');let id=null,y0=0;
  const step=()=>{const s=el.querySelector('span');return s?s.offsetHeight+2:30};
  el.addEventListener('pointerdown',e=>{e.preventDefault();id=e.pointerId;y0=ly(e);try{el.setPointerCapture(id)}catch(_){}el.classList.add('on')});
  el.addEventListener('pointermove',e=>{
    if(e.pointerId!==id||!S||!S.gear)return;
    const d=(ly(e)-y0)/step(),i=GEARS.indexOf(S.gear);
    if(d>=.6&&i<3){shift(GEARS[i+1]);if(S.gear===GEARS[i+1])y0+=step();else y0=ly(e)}       // 下へ（D 側）
    else if(d<=-.6&&i>0){shift(GEARS[i-1]);if(S.gear===GEARS[i-1])y0-=step();else y0=ly(e)}  // 上へ（P 側）
  });
  const up=e=>{if(e.pointerId===id){id=null;el.classList.remove('on')}};
  el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
})();
function coachNote(t,good){S.F.note=t;S.F.noteGood=good;S.F.noteT=2.8}
function stepF(dt){
  const F=S.F,a=inp.a,b=inp.b,s=inp.s;
  FD.clock+=dt;updSig();
  // 動き（交差点ミッションと同じ計算）
  // 坂：車の前と後ろの地面の高さの差から、坂の角度を出す（上りがプラス）
  const fx0=Math.sin(S.th),fz0=-Math.cos(S.th);
  S.y=groundY(S.px,S.py);
  const pitch=Math.atan2(groundY(S.px+fx0*12,S.py+fz0*12)-groundY(S.px-fx0*12,S.py-fz0*12),24);S.pitch=pitch;
  const slope=Math.abs(pitch)>.015;
  // アクセル・空気の抵抗・坂の重さで速さが変わり、ブレーキは止まる向きにだけ効く。
  // 坂ではブレーキをはなすと後ろに下がる（坂道発進の練習）
  // シフト：D は前へ、R は後ろへ（バックはゆっくり）、N・P はアクセルが効かない。P は車をとめておく
  // クリープ：AT車は D・R でブレーキをはなすと、アクセルなしでもゆっくり動き出す（駐車のときに使う）
  const creep=S.gear==='D'&&S.v<6?2.2:S.gear==='R'&&S.v>-5?-2.2:0;
  const drive=(S.gear==='D'?accelF(a,S.v):S.gear==='R'?-accelF(a,-S.v)*.6:0)+creep;
  let v=S.v+(drive-.6*S.v/30-HL.G*Math.sin(pitch))*dt;
  const bd=brakeF(b)*dt;if(v>0)v=Math.max(0,v-bd);else if(v<0)v=Math.min(0,v+bd);
  if(!slope&&S.gear!=='R'&&v<0)v=0;
  if(S.gear==='P')v=0;
  S.v=clamp(v,S.gear==='R'?-12:-10,60);
  const g=clamp(1-(Math.abs(S.v)-22)/20,.3,1);
  S.th=wrapA(S.th+s*g*S.v*.09*dt);
  const px0=S.px,py0=S.py,sp=S.v*1.8*dt;S.px+=Math.sin(S.th)*sp;S.py-=Math.cos(S.th)*sp;F.dist+=Math.abs(sp);
  const lim=FD.EDGE+80;S.px=clamp(S.px,-lim,2800);S.py=clamp(S.py,-lim,lim);   // 東は山道の先まで
  // ガードレール・駐車場の柵にこすった（落ちないように押しもどされる）
  if(hillGuard(px0,py0)&&F.railCD<=0){F.rail++;F.railCD=2;coachNote('ガードレールにこすりました！カーブの手前で減速して、車線のまん中を走ろう。',false)}
  F.railCD=Math.max(0,(F.railCD||0)-dt);
  npcStep(dt);

  F.harshCD=Math.max(0,F.harshCD-dt);F.hitCD=Math.max(0,F.hitCD-dt);F.noteT=Math.max(0,F.noteT-dt);
  if(S.w){F.lastW=S.w;F.lastWt=S.t}
  const R=roadAt(S.px,S.py,S.th);
  // 今走っている道路の制限速度（交差点の中は、前の道路のまま）
  if(R.hill||R.lot)F.lim=FD.LIM;
  else if(R.onV&&!R.onH)F.lim=limAt(R.gx,S.py);else if(R.onH&&!R.onV)F.lim=limAt(R.gz,S.px);
  // 坂で後ろに下がった
  if(S.v<-1.5&&S.gear!=='R'){if(!F.rolling){F.rolling=true;F.roll++;coachNote('坂道で後ろに下がっています！止まるときは、ブレーキを踏んだままにしよう。',false)}}
  else if(S.v>=0||S.gear==='R')F.rolling=false;
  // 駐車場：緑の枠に、まっすぐ止めて1秒（前向きでもバックでも）
  if(R.lot&&MS[sel].k!=='weak'&&lotIn()&&Math.abs(S.v)<1){   // AIコーチの練習のときは、ゴールの判定（coach.js）にまかせる
    F.parkT+=dt;
    if(F.parkT>1){F.parks++;F.parkT=0;coachNote('駐車成功！枠の中にまっすぐ止められました。次の緑の枠にも挑戦しよう。',true);
      const old=lotGoal;lotPick(LOTS.map((_,k)=>k).filter(k=>LOTS[k]!==old&&!PARKED.some(p=>p.x===LOTS[k].x&&p.z===LOTS[k].z)))}
  }else F.parkT=0;
  const lb=$('lim');if(lb.hidden||lb.textContent!==String(F.lim)){lb.hidden=false;lb.textContent=F.lim}

  // ぶつかったか
  const me={x:S.px,z:S.py,th:S.th,...carDim(CAR)};
  npcs.forEach(n=>{if(F.hitCD<=0&&Math.hypot(n.x-S.px,n.z-S.py)<80&&hitBox(me,{x:n.x,z:n.z,th:n.th,...n.dim})){
    F.hits++;F.hitCD=2.5;S.v=0;n.v=0;coachNote('ぶつかりました！まわりの車をよく見て。',false)}});
  PARKED.forEach(p=>{if(F.hitCD<=0&&Math.hypot(p.x-S.px,p.z-S.py)<90&&hitBox(me,p)){   // 駐車場にとまっている車
    F.hits++;F.hitCD=2.5;S.v=0;coachNote('とまっている車にぶつかりました！まわりをよく見て、ゆっくり。',false)}});
  // 急なペダル操作
  if(F.harshCD<=0&&(S.jerk>4||(b>.8&&S.v>15))){F.harsh++;F.harshCD=1.5}
  // 時間で数えるもの
  if(S.v>F.lim+1)F.spd+=dt;
  if(!R.on&&S.v>1)F.off+=dt;
  const fx=Math.sin(S.th),fz=-Math.cos(S.th);
  // 追い越し中か（左の車線に、同じ向きの車が並んでいる・少し前にいる）。追い越し中は右側を走ってもよい（10秒まで）
  const passing=R.lat!==null&&R.lat>0&&npcs.some(n=>{
    if(Math.cos(n.th-S.th)<.8)return false;
    const rx=n.x-S.px,rz=n.z-S.py,al=rx*fx+rz*fz,left=rx*fz-rz*fx;
    return al>-80&&al<170&&left>25&&left<95});
  if(passing&&F.passT<10)F.passT+=dt;else if(R.lat!==null&&R.lat<0)F.passT=0;
  const passOK=passing&&F.passT<10;
  if(R.lat!==null&&R.lat>8&&S.v>3&&!passOK){F.wrongRun+=dt;if(F.wrongRun>.6)F.wrong+=dt}else F.wrongRun=0;
  // 中央線の上（車体が中央線にかかっている）を走っている。追い越し中・交差点の中はのぞく
  const myW=carDim(CAR).hw;
  if(R.lat!==null&&R.lat>-myW+2&&R.lat<=8&&S.v>3&&!passOK){F.centRun+=dt;if(F.centRun>1)F.cent+=dt}else F.centRun=0;
  let close=false;
  npcs.forEach(n=>{const rx=n.x-S.px,rz=n.z-S.py,al=rx*fx+rz*fz,lt=Math.abs(rx*fz-rz*fx);
    if(al>0&&al<70&&lt<24&&S.v>10)close=true});
  if(close)F.tail+=dt;

  // 交差点の手前：「止まれ」の前でいちばん遅くなった速さを覚えておく
  const cn=crossNext(),ax=myAxis();
  if(cn&&!R.inX&&cn.al>FD.HALF&&cn.al<FD.HALF+110){
    const key=cn.i+','+cn.j;if(F.apN!==key){F.apN=key;F.apV=99}
    F.apV=Math.min(F.apV,S.v);
  }
  // 交差点：入ったとき（信号・止まれのチェック）と出たとき（曲がり方のチェック）
  if(R.inX&&!F.inX){
    F.inX=true;F.thIn=S.th;F.vMaxX=S.v;
    const i=gIdx(S.px),j=gIdx(S.py),k=kindOf(i,j),key=i+','+j;
    if(k==='sig'&&light(i,j,ax)==='r'){F.sigRun++;coachNote('信号無視！赤信号では、停止線の手前で止まろう。',false)}
    else if(k==='T'&&stopAxis(i,j)===ax&&F.apN===key&&F.apV>3){F.stopRun++;coachNote('「止まれ」の標識です。停止線の手前で、いったん止まろう。',false)}
    F.apN='';F.apV=99;
  }
  if(F.inX){F.vMaxX=Math.max(F.vMaxX,S.v)}
  if(!R.inX&&F.inX){
    F.inX=false;const d=wrapA(S.th-F.thIn);
    if(Math.abs(d)>.8){
      const dir=Math.sign(d),nm=dir>0?'右折':'左折';
      const sig=S.w===dir||(F.lastW===dir&&S.t-F.lastWt<8),slow=F.vMaxX<=22;
      F.turns++;if(!sig)F.noSig++;if(!slow)F.fastTurn++;
      if(sig&&slow){F.goodTurns++;coachNote('AIコーチ：きれいな'+nm+'！ウインカーも減速もOK。',true)}
      else if(!sig)coachNote('AIコーチ：'+nm+'の前にウインカーを出し忘れました。',false);
      else coachNote('AIコーチ：'+nm+'のスピードが速すぎます（20km/h以下が目安）。',false);
      setW(0);   // 曲がり終わったらウインカーを自動で戻す
    }
  }

  // 今いちばん伝えるべきことを1つ選ぶ
  let good=true,msg='';
  const nx=cn?cn.al:1e9,nk=cn?kindOf(cn.i,cn.j):'',nl=nk==='sig'?light(cn.i,cn.j,ax):'';
  const ahead=!R.inX&&nx>FD.HALF&&nx<FD.HALF+190;
  if(F.hitCD>0){good=false;msg='ぶつかりました！まわりの車をよく見て。'}
  else if(F.noteT>0){good=F.noteGood;msg=F.note}
  else if(!R.on&&Math.abs(S.v)>1){good=false;msg='道路からはみ出しています。'}
  else if(S.v<-1.5&&S.gear!=='R'){good=false;msg='後ろに下がっています！ブレーキを踏もう。'}
  else if(S.gear==='R'&&S.v<-8){good=false;msg='バックはもっとゆっくり。ブレーキで調整しよう。'}
  else if(S.gear==='R')msg=S.v<-.5?'バック中：うしろと左右をよく見て、ゆっくり下がろう。':'R（バック）：ブレーキをゆるめるとゆっくり下がります。アクセルは少しだけ。';
  else if(S.gear!=='D'&&a>.1){good=false;msg='シフトが'+S.gear+'なので進みません。ブレーキを踏んで、シフトをDに入れよう。'}
  else if(S.gear==='P')msg='シフトはP（駐車）。ブレーキを踏んだまま、シフトをDに入れて発進しよう。'+how('（Xキーで下げる）','（シフトのつまみを下に滑らせてDへ）','（シフトのつまみを下に滑らせてDへ）');
  else if(R.lot&&S.v>15){good=false;msg='駐車場ではゆっくり（10km/hくらい）走ろう。'}
  else if(F.wrongRun>.6){good=false;msg=F.passT>=10?'追い越しが終わったら、左側の車線に戻ろう。':'右側を走っています！日本は左側通行です。'}
  else if(passOK)msg='追い越し中：対向車に注意して、追い越したら左の車線に戻ろう。';
  else if(F.centRun>1){good=false;msg='中央線の上を走っています。左の車線のまん中を走ろう。'}
  else if(S.v>F.lim+1){good=false;msg='制限速度'+F.lim+'km/hを超えています。'}
  else if(close){good=false;msg='前の車に近づきすぎ。車間距離をあけて。'}
  else if(F.harshCD>.5){good=false;msg='ペダルの操作が急です。ゆっくり踏もう。'}
  else if(ahead&&nl==='r')msg=S.v<1?'赤信号で停止中。青になったら発進しよう。':'この先の信号は赤。停止線の手前で止まろう。';
  else if(ahead&&nl==='y'&&S.v>3)msg='黄色信号。止まれるなら、停止線で止まろう。';
  else if(ahead&&nk==='T'&&stopAxis(cn.i,cn.j)===ax)msg=S.v<1?'止まれたね。左右を見て、安全なら発進しよう。':'この先「止まれ」。停止線でいったん止まろう。';
  else if(ahead&&S.v>25)msg='この先、交差点。曲がるなら減速とウインカーを。';
  else if(R.lot)msg=F.parkT>0?'そのまま止まって…':'駐車場：緑の枠にまっすぐ止めよう。前から入れても、R（バック）で入れてもOK。';
  else if(pitch>.03&&Math.abs(S.v)<1)msg='坂道で停止中：ブレーキを踏んだまま。発進は、ブレーキからアクセルへすばやく踏みかえよう。';
  else if(pitch<-.04&&S.v>F.lim-4)msg='下り坂はスピードが出やすい。ブレーキで調整しよう。';
  else if(R.hill&&S.v>26&&hillTurnAhead(R.hill,S.th)>.45)msg='この先、急カーブ。カーブの手前で減速しよう。';
  else if(R.hill&&S.v>3)msg='くねくね道：黄色の中央線ははみ出し禁止。左の車線をキープしよう。';
  else if(S.v<1)msg='AIコーチ：ブレーキをゆるめるとゆっくり動き出します（クリープ）。アクセルで発進しよう。'+how('（↑キー／Wキー）','（右のアクセルペダルを親指で押す）','（右のアクセルペダルを親指で押す）');
  else{
    const T=['AIコーチ：いい運転です。左側の車線をキープできています。','AIコーチ：スピードもちょうどいいです。',
             'AIコーチ：まわりの車の動きもよく見えています。','AIコーチ：交差点で曲がってみよう。'+how('Q/Eでウインカー。','曲がる前にウインカーボタンを。','曲がる前にウインカーボタンを。'),
             'AIコーチ：遅い車は、対向車がいないときに右側から追い越せます。'];
    F.tip+=dt;msg=T[Math.floor(F.tip/4)%T.length];
  }
  return{good,msg,done:null};
}

/* ---- 終わったときのAI診断 ---- */
function freeReport(){
  const F=S.F,T=Math.max(1,S.total),pct=v=>v/T;
  const items=[
    {k:'hits',v:F.hits*15,t:'まわりの車とぶつかった（'+F.hits+'回）',r:'停止線で停車'},
    {k:'sigRun',v:F.sigRun*15,t:'赤信号で交差点に入った（'+F.sigRun+'回）',r:'停止線で停車'},
    {k:'stopRun',v:F.stopRun*10,t:'「止まれ」で止まらなかった（'+F.stopRun+'回）',r:'停止線で停車'},
    {k:'wrong',v:pct(F.wrong)*80,t:'右側（逆走）を走った時間が'+Math.round(F.wrong)+'秒',r:'車線キープ'},
    {k:'spd',v:pct(F.spd)*60,t:'制限速度オーバーが'+Math.round(F.spd)+'秒',r:'速度キープ'},
    {k:'cent',v:pct(F.cent)*60,t:'中央線の上を走った時間が'+Math.round(F.cent)+'秒',r:'車線キープ'},
    {k:'off',v:pct(F.off)*60,t:'道路からはみ出した時間が'+Math.round(F.off)+'秒',r:'車線キープ'},
    {k:'noSig',v:F.noSig*10,t:'ウインカーなしで曲がった（'+F.noSig+'回）',r:'右折・左折'},
    {k:'fast',v:F.fastTurn*6,t:'速いまま曲がった（'+F.fastTurn+'回）',r:'右折・左折'},
    {k:'tail',v:pct(F.tail)*40,t:'前の車に近づきすぎた時間が'+Math.round(F.tail)+'秒',r:'なめらか停止'},
    {k:'harsh',v:F.harsh*4,t:'急なアクセル・ブレーキ（'+F.harsh+'回）',r:'なめらか発進'},
    {k:'roll',v:F.roll*8,t:'坂道で後ろに下がった（'+F.roll+'回）',r:'なめらか発進'},
    {k:'rail',v:F.rail*6,t:'ガードレールにこすった（'+F.rail+'回）',r:'車線キープ'}
  ];
  const score=Math.round(clamp(100-items.reduce((a,b)=>a+b.v,0),0,100));
  const st=score>=80?3:score>=60?2:score>=35?1:0;
  const bad=items.filter(x=>x.v>=1).sort((a,b)=>b.v-a.v).slice(0,2);
  let prev=null;try{prev=JSON.parse(localStorage.getItem('dc_free')||'null')}catch(e){}
  try{localStorage.setItem('dc_free',JSON.stringify({score}))}catch(e){}
  const enough=S.total>=FD.MIN_TIME;
  let h='<div class="rep"><b>AIコーチの診断：'+score+'点</b>';
  if(prev&&typeof prev.score==='number'){const d=score-prev.score;h+='<span class="note">前回 '+prev.score+'点 → 今回 '+score+'点（'+(d>=0?'+':'')+d+'）</span>'}
  h+='<span class="note">走った時間 '+Math.round(S.total)+'秒／曲がった回数 '+F.turns+'回（うち、きれいに曲がれた '+F.goodTurns+'回）'+(F.parks?'／駐車成功 '+F.parks+'回':'')+'</span>';
  if(bad.length){h+='<ul>'+bad.map(x=>'<li>'+x.t+'<br><small>おすすめ練習：「'+x.r+'」</small></li>').join('')+'</ul>'}
  else h+='<p>大きなミスはありませんでした。すばらしい運転です！</p>';
  if(!enough)h+='<span class="note">※'+FD.MIN_TIME+'秒以上走ると、コインがもらえます。</span>';
  h+='</div>';
  return{stars:enough?st:0,html:h,score};
}

/* ---- ミニマップ（右上）：道路・信号の色・まわりの車・自分 ---- */
const mm=$('mm'),mx=mm.getContext('2d');
/* 地図はタップで大きくなる（もう一度タップでもどる）。AIコーチの練習では街だけを大きく見せる */
mm.addEventListener('click',()=>{const b=mm.classList.toggle('big');mm.width=mm.height=b?360:150});
function drawMini(){
  rtLine();                                            // 道路の上の緑の案内線（coach.js）
  const city=MS[sel].k==='weak',X0=-FD.EDGE-40,X1=city?FD.EDGE+40:2760,Z0=-FD.EDGE-40,W=mm.width,sc=W/(X1-X0),oy=(W-(-2*Z0)*sc)/2;
  const P=v=>(v-X0)*sc,Q=v=>oy+(v-Z0)*sc;   // P：東西、Q：南北
  mx.clearRect(0,0,W,W);mx.fillStyle=W>200?'#1e3228':'rgba(30,50,40,.75)';mx.fillRect(0,0,W,W);
  mx.fillStyle='#8996a1';
  FD.G.forEach(g=>{mx.fillRect(P(g-FD.HALF),Q(-FD.EDGE),FD.HALF*2*sc,FD.EDGE*2*sc);mx.fillRect(P(-FD.EDGE),Q(g-FD.HALF),FD.EDGE*2*sc,FD.HALF*2*sc)});
  mx.strokeStyle='#8996a1';mx.lineWidth=FD.HALF*2*sc;mx.lineJoin='round';mx.beginPath();   // 山道
  HP.forEach((p,i)=>i?mx.lineTo(P(p.x),Q(p.z)):mx.moveTo(P(p.x),Q(p.z)));mx.stroke();
  const L=HL.LOT;mx.fillStyle='#6f7b86';mx.fillRect(P(L.x0),Q(L.z0),(L.x1-L.x0)*sc,(L.z1-L.z0)*sc);   // 駐車場
  mx.fillStyle='#fff';mx.font='bold 9px sans-serif';mx.fillText('P',P(L.x0)+1,Q(L.z0)+8);
  FD.PARKS.forEach(p=>{mx.fillStyle='#6f7b86';mx.fillRect(P(p.x0),Q(p.z0),(p.x1-p.x0)*sc,(p.z1-p.z0)*sc);mx.fillStyle='#fff';mx.fillText('P',P(p.x0)+1,Q(p.z0)+8)});   // 街の駐車場
  if(lotGoal&&!city){mx.fillStyle='#2ecc71';mx.fillRect(P(lotGoal.x)-3,Q(lotGoal.z)-3,6,6)}   // フリー走行：目標の緑の枠
  // AIコーチと練習：これから走るルート（緑の線）と、ゴール（旗）
  if(MS[sel].k==='weak'&&S.W&&S.W.route){
    const W=S.W,pts=[[S.px,S.py]].concat(W.route.slice(rtNext(W)).map(([i,j])=>[FD.G[i],FD.G[j]]));
    if(vEq(W.route[W.route.length-1],RT_GOAL)&&W.gs)pts.push([FD.G[1],W.gs.z],[W.gs.x,W.gs.z]);   // 最後は左の駐車場へ
    mx.strokeStyle='rgba(109,255,155,.95)';mx.lineWidth=W>200?6:4;mx.lineJoin='round';mx.lineCap='round';mx.beginPath();
    pts.forEach(([x,z],k)=>k?mx.lineTo(P(x),Q(z)):mx.moveTo(P(x),Q(z)));mx.stroke();
    mx.fillStyle='#fff';mx.font='bold 11px sans-serif';if(W.gs)mx.fillText('🅿️',P(W.gs.x)-6,Q(W.gs.z)+4);
  }
  SIGS.forEach(s=>{mx.fillStyle='#'+LAMP_ON[light(s.i,s.j,myAxis())].toString(16).padStart(6,'0');mx.fillRect(P(FD.G[s.i])-2,Q(FD.G[s.j])-2,4,4)});
  mx.fillStyle='#ff6b5a';npcs.forEach(n=>{mx.beginPath();mx.arc(P(n.x),Q(n.z),2.5,0,7);mx.fill()});
  const x=P(S.px),y=Q(S.py);
  mx.fillStyle='#ffd400';mx.beginPath();mx.arc(x,y,4.5,0,7);mx.fill();
  mx.strokeStyle='#ffd400';mx.lineWidth=2;mx.beginPath();mx.moveTo(x,y);mx.lineTo(x+Math.sin(S.th)*12,y-Math.cos(S.th)*12);mx.stroke();
  mx.font=(W>200?16:12)+'px sans-serif';mx.fillStyle='#fff';
  mx.fillText(W>200?'✕ タップでもどす':'🔍',W>200?8:W-17,W>200?W-10:W-5);
}
