/* 苦手克服ドライブ。AIコーチが「苦手」を覚えて、そこを集中して練習させる。
   ・苦手の記録：ミッションやフリー走行の結果から、5つの項目ごとに「苦手度（0〜1）」をためていく
   ・苦手克服ドライブ：フリー走行の街で、苦手な項目の「課題」を次々に出して判定する
   課題の長さ（秒数）や判定のきびしさを変えたいときはここ。 */
const WK={
  pedal:{n:'ペダル操作',d:'急なアクセル・ブレーキ'},
  speed:{n:'スピード調整',d:'速度を一定に保つ'},
  lane:{n:'車線キープ',d:'左側の車線の中央を走る'},
  turn:{n:'右折・左折',d:'ウインカーと減速をしてから曲がる'},
  dist:{n:'車間距離',d:'前の車に近づきすぎない'}
};
const WK_KEYS=Object.keys(WK);
const MISSION_WK={start:'pedal',keep:'speed',stopS:'pedal',lane:'lane',turn:'turn',stopL:'pedal'};  // ミッション→項目
const WEAK_LINE=.25;   // 苦手度がこれ以上なら「苦手」とみなす

/* ---- 苦手の記録 ---- */
let weak={};   // 例 {turn:{v:.6,n:3,p:.7,d:'曲がる前のウインカー忘れが2回'}}  v=苦手度 n=記録した回数 p=前回の苦手度 d=最後に見つけた出来事
try{const o=JSON.parse(localStorage.getItem('dc_weak')||'{}');
  WK_KEYS.forEach(k=>{if(o[k]&&typeof o[k].v==='number')weak[k]={v:clamp(o[k].v,0,1),n:+o[k].n||1,p:typeof o[k].p==='number'?o[k].p:null,d:o[k].d||''}})}catch(e){}
function weakAdd(k,val,d){
  val=clamp(val,0,1);const o=weak[k];
  weak[k]=o?{v:o.v*.6+val*.4,n:o.n+1,p:o.v,d:d||''}:{v:val,n:1,p:null,d:d||''};   // 新しい結果を4割まぜる（少しずつ変わる）
  try{localStorage.setItem('dc_weak',JSON.stringify(weak))}catch(e){}
}
const pct=v=>Math.round(v*100)+'%';
/* 苦手な順に並べる。いちばん苦手なものは必ず入れて、2つめは苦手ラインを超えたときだけ */
function weakTop(){
  const s=WK_KEYS.filter(k=>weak[k]).sort((a,b)=>weak[b].v-weak[a].v);
  return s.filter((k,i)=>i===0||weak[k].v>=WEAK_LINE).slice(0,2);
}
/* フリー走行（苦手克服ドライブも）の運転内容から、項目ごとの苦手度を出して記録する */
function weakFromDrive(skip){
  const F=S.F,T=S.total;if(!F||T<20)return;           // 20秒未満は少なすぎるので記録しない
  const v={
    pedal:F.harsh/(T/60)/4+((F.sigRun||0)+(F.stopRun||0)+(F.roll||0))*.25,   // 急な操作は1分あたり4回で最大。信号無視・一時不停止も「止まる」の苦手
    speed:F.spd/T*4,
    lane:(F.wrong+F.off+(F.cent||0))/T*4+(F.rail||0)*.15,
    dist:F.tail/T*5+F.hits*.3
  };
  if(F.turns)v.turn=(F.noSig+F.fastTurn)/(2*F.turns);
  // AIコーチが「この前の運転で〜ありました」と話すための、具体的な出来事（多いものから1つ）
  const big=a=>{const x=a.filter(e=>e[0]>0).sort((p,q)=>q[1]-p[1])[0];return x?x[2]:''};
  const s=Math.round,d={
    pedal:big([[F.harsh,F.harsh,'急なアクセル・ブレーキが'+F.harsh+'回'],[F.sigRun,F.sigRun*4,'赤信号で交差点に入ったのが'+F.sigRun+'回'],[F.stopRun,F.stopRun*3,'「止まれ」で止まらなかったのが'+F.stopRun+'回'],[F.roll,F.roll*2,'坂道で後ろに下がったのが'+F.roll+'回']]),
    speed:big([[s(F.spd),F.spd,'制限速度オーバーが'+s(F.spd)+'秒']]),
    lane:big([[s(F.wrong),F.wrong*2,'右側（逆走）を走ったのが'+s(F.wrong)+'秒'],[s(F.cent),F.cent,'中央線の上を走ったのが'+s(F.cent)+'秒'],[s(F.off),F.off,'道路からはみ出したのが'+s(F.off)+'秒'],[F.rail,F.rail*3,'ガードレールにこすったのが'+F.rail+'回']]),
    dist:big([[F.hits,F.hits*10,'まわりの車とぶつかったのが'+F.hits+'回'],[s(F.tail),F.tail,'前の車に近づきすぎたのが'+s(F.tail)+'秒']]),
    turn:big([[F.noSig,F.noSig*2,'曲がる前のウインカー忘れが'+F.noSig+'回'],[F.fastTurn,F.fastTurn,'速いまま曲がったのが'+F.fastTurn+'回']])
  };
  Object.keys(v).forEach(k=>{if(!(skip||[]).includes(k))weakAdd(k,v[k],d[k])});
}
/* ミッションの結果を記録（★3つ＝苦手度0、失敗＝1） */
function weakFromMission(k,ok,n){
  if(!MISSION_WK[k])return;
  const nm='ミッション「'+MS[sel].n+'」';
  weakAdd(MISSION_WK[k],ok?(3-n)/3:1,!ok?nm+'の失敗が1回':n<3?nm+'で★'+n+'つの結果が1回':'');
}

/* ホーム画面の AIコーチのカード（問診・今日のメニュー）は plan.js */

/* ---- AIコーチと練習（本番）：決まったルートを走って、場所に合った課題で評価する ----
   ルートは3分くらいで走れる長さ。信号・「止まれ」・右折・左折・制限速度30km/hの区間・カーブがぜんぶ入っている。
   ・右折・左折：ルートで曲がる交差点ごとに、ウインカーと減速ができたか
   ・ペダル操作：赤信号・「止まれ」で、なめらかに止まれたか／止まったところから、なめらかに発進できたか
   ・スピード調整：直線のまん中あたりで、制限速度の少し下（-8〜+1km/h）を保てたか
   ・車線キープ：区間ごとに、左の車線のまん中を走れたか
   ・車間距離：前に車がいた区間で、近づきすぎなかったか
   ルートから外れても、次の交差点から自動でゴールまでの道を作りなおす。
   ルートは毎回、苦手の記録（weak）から選びなおす（rtMake）：曲がるのが苦手なら曲がる交差点が多い道、
   ペダルが苦手なら信号や「止まれ」が多い道、速度・車線が苦手ならまっすぐな道が長いルートにする。
   これから走る道は、道路の上に薄い緑の線で出す（rtLine）。 */
const RT_NODES=[[1,2],[1,1],[2,1],[2,0],[3,0],[3,1],[3,2],[3,3],[2,3],[1,3]];   // 通る交差点（FD.G の番号）
const RT_GOAL=[1,3],RT_GOAL_FROM=[1,2];   // 最後は (1,3) を北へ出て、スタートの位置がゴール（(1,2) から来たら Uターンになるので、そのルートは使わない）
const RT_END_Z=()=>FD.G[2]+FD.SP/2;
/* ゴールは2種類。苦手に合わせて選ぶ（rtGoalKind）
   pass：スタートの位置の線を通過したらゴール
   park：道路の左はしの緑の四角に、まっすぐ止めたらゴール（駐車やペダルが苦手な人向け） */
const PARK_X=()=>FD.G[1]-36,PARK_W=36,PARK_L=66;   // 四角のまん中（車線より少し左はし寄り）・幅・長さ
function rtGoalKind(focus){return (prof&&prof.fear.includes('park'))||focus.includes('pedal')?'park':'pass'}
/* 緑の四角に、まっすぐ止まっているか（前向き） */
const parkIn=()=>Math.abs(S.px-PARK_X())<13&&Math.abs(S.py-RT_END_Z())<21&&Math.abs(wrapA(S.th))<.3;
const UNIT_M=6.48;   // 街の長さ → メートル（車の速さ km/h と同じものさし）
const vSub=(a,b)=>[Math.sign(a[0]-b[0]),Math.sign(a[1]-b[1])];
const vEq=(a,b)=>a[0]===b[0]&&a[1]===b[1];
/* 交差点 from（来た向き prev）から、ゴールまでのいちばん短い道（Uターンなし） */
function rtPath(from,prev){
  const N=FD.G.length,key=(n,p)=>n+'|'+p,seen=new Set([key(from,prev)]),Q=[[from,prev,[from]]];
  while(Q.length){
    const [n,p,path]=Q.shift();
    if(vEq(n,RT_GOAL)&&!(p&&vEq(p,RT_GOAL_FROM)))return path;
    DIRS.forEach(([a,b])=>{
      const m=[n[0]+a,n[1]+b];if(m[0]<0||m[1]<0||m[0]>=N||m[1]>=N||(p&&vEq(m,p)))return;
      if(seen.has(key(m,n)))return;seen.add(key(m,n));Q.push([m,n,path.concat([m])]);
    });
  }
  return [from];
}
/* ルートの k 番目の交差点に「入ってくる向き」「出ていく向き」と、曲がる方向（1=右、-1=左、0=まっすぐ） */
function rtLeg(W,k){
  const R=W.route,inD=k===0?W.in0:vSub(R[k],R[k-1]),out=k===R.length-1?[0,-1]:vSub(R[k+1],R[k]);
  const c=inD[0]*out[1]-inD[1]*out[0];
  return{inD,out,dir:Math.sign(c),corner:kindOf(R[k][0],R[k][1])==='corner'};
}
const rtWord=l=>l.dir===0?'まっすぐ':l.corner?'道なりに'+(l.dir>0?'右':'左')+'へ':(l.dir>0?'右折':'左折');
/* 案内する次の交差点の番号（今出たばかりの交差点は、行き先が決まる前でも飛ばす） */
const rtNext=W=>W.k+(W.pend&&W.k<W.route.length&&vEq(W.pend,W.route[W.k])?1:0);
/* ---- 苦手に合わせたルート選び ---- */
/* ルートの中身を数える：曲がる交差点・止まる場所（止まれ）・信号・まっすぐ通る交差点・30km/hの区間 */
function rtCount(route){
  const W={route,in0:[0,-1]},c={turn:0,stop:0,sig:0,str:0,zone:0,len:route.length};
  route.forEach((n,k)=>{
    const l=rtLeg(W,k),kd=kindOf(n[0],n[1]),ax=l.inD[0]?'h':'v';
    if(l.dir!==0&&!l.corner)c.turn++;
    if(kd==='T'&&stopAxis(n[0],n[1])===ax)c.stop++;
    if(kd==='sig')c.sig++;
    if(l.dir===0)c.str++;
    if(k>0){const a=route[k-1];if([a[0],a[1],n[0],n[1]].every(v=>v===1||v===2))c.zone++}
  });
  return c;
}
/* ルートを走るのにかかる、だいたいの時間（秒）。区間1つ約15秒、曲がる・止まるところで少し足す */
const RT_SEC=190;   // ねらう長さ（秒）。ゴールまで3分くらい
const rtSec=c=>15+c.len*15+c.turn*6+c.stop*5+c.sig*4;
/* 苦手の項目ごとに、ルートのどこを多くしたいか */
const RT_WANT={
  turn:c=>c.turn*1.2,
  pedal:c=>c.stop*1.2+c.sig*.6,
  speed:c=>c.str*1.6+c.zone*.4-c.turn*.3,
  lane:c=>c.str*1.5-c.turn*.2,
  dist:c=>c.sig*.6+c.str*.6,
};
const RT_WHY={turn:'曲がる交差点が多い',pedal:'信号や「止まれ」が多い',speed:'まっすぐな道と30km/hの区間が多い',lane:'まっすぐな道が長い',dist:'車の多い信号の道を走る'};
/* スタートから少し寄り道して、ゴールへもどるルートをたくさん作り、苦手に合うものを選ぶ */
function rtMake(focus){
  const N=FD.G.length,wt={};let last='';
  try{last=localStorage.getItem('dc_route')||''}catch(e){}
  WK_KEYS.forEach(k=>wt[k]=focus.includes(k)?1+(weak[k]?weak[k].v:.5):.1);   // 苦手度が高いほど重く
  let best=null;
  for(let t=0;t<400;t++){
    const r=[[1,2]];let prev=[1,3];const steps=4+Math.floor(Math.random()*6);
    for(let s=0;s<steps;s++){
      const n=r[r.length-1],nb=DIRS.map(([a,b])=>[n[0]+a,n[1]+b]).filter(m=>m[0]>=0&&m[1]>=0&&m[0]<N&&m[1]<N&&!vEq(m,prev));
      const m=nb[Math.floor(Math.random()*nb.length)];prev=n;r.push(m);
    }
    const tail=rtPath(r[r.length-1],prev);
    if(tail.length<2&&!vEq(tail[0],RT_GOAL))continue;
    const route=r.concat(tail.slice(1));
    if(!vEq(route[route.length-1],RT_GOAL)||route.length<5)continue;
    const c=rtCount(route),sec=rtSec(c);
    if(sec>RT_SEC+15)continue;                           // 長すぎるルートは使わない
    let sc=WK_KEYS.reduce((a,k)=>a+wt[k]*RT_WANT[k](c),0)/route.length*10;   // 交差点1つあたりの濃さ
    sc-=Math.abs(sec-RT_SEC)/10;                         // 3分くらいになるように
    if(route.join(';')===last)sc-=3;                    // 前回とまったく同じ道は、なるべくさける
    sc+=Math.random()*.8;
    if(!best||sc>best.sc)best={route,sc,c};
  }
  if(!best){const route=RT_NODES.map(n=>n.slice());best={route,c:rtCount(route)}}
  try{localStorage.setItem('dc_route',best.route.join(';'))}catch(e){}
  return best;
}
/* ---- 道路の上の、薄い緑の案内線 ---- */
const gR=new THREE.Group();gF.add(gR);
const M_GUIDE=new THREE.MeshBasicMaterial({color:0x6dff9b,transparent:true,opacity:.38,depthWrite:false});
let rtLineKey='';
function rtLine(){
  const W=S.W,on=MS[sel].k==='weak'&&W&&!W.done,nk=on?rtNext(W):0;
  gR.visible=!!on;if(!on){rtLineKey='';return}
  const key=W.route.join(';')+'|'+nk;if(key===rtLineKey)return;rtLineKey=key;
  while(gR.children.length)gR.remove(gR.children[0]);
  if(W.lost)return;                                    // ルートから外れたあと：次の交差点で作りなおすまで出さない
  const H=FD.HALF,LN=FD.LANE,G=FD.G,left=d=>[d[1],-d[0]];   // 進む向きの左（左側通行）
  const at=(n,d,a,b)=>[G[n[0]]+d[0]*a+left(d)[0]*LN*b,G[n[1]]+d[1]*a+left(d)[1]*LN*b];
  const pts=[];
  if(nk<W.route.length){const l0=rtLeg(W,nk);pts.push(at(W.route[nk],l0.inD,-FD.SP+H,1))}   // 1つ前の交差点を出たところから
  else pts.push(at(W.route[W.route.length-1],[0,-1],H,1));                                   // 最後の交差点を出たあと：ゴールまで
  for(let k=nk;k<W.route.length;k++){
    const l=rtLeg(W,k),n=W.route[k],A=at(n,l.inD,-H,1),B=at(n,l.out,H,1);
    pts.push(A);
    if(l.dir!==0){                                     // 曲がるところは、ゆるいカーブ
      const C=[G[n[0]]+(left(l.inD)[0]+left(l.out)[0])*LN,G[n[1]]+(left(l.inD)[1]+left(l.out)[1])*LN];
      for(let t=1;t<8;t++){const u=t/8,a=(1-u)*(1-u),b=2*u*(1-u),c=u*u;pts.push([A[0]*a+C[0]*b+B[0]*c,A[1]*a+C[1]*b+B[1]*c])}
    }
    pts.push(B);
  }
  const toGoal=vEq(W.route[W.route.length-1],RT_GOAL);
  if(toGoal)pts.push([G[1]-LN,W.goal==='park'?RT_END_Z()+PARK_L/2+4:RT_END_Z()]);
  for(let k=0;k<pts.length-1;k++){
    const [x0,z0]=pts[k],[x1,z1]=pts[k+1],L=Math.hypot(x1-x0,z1-z0);if(L<.5)continue;
    const m=new THREE.Mesh(new THREE.BoxGeometry(16,.1,L+(L>30?0:2)),M_GUIDE);
    m.position.set((x0+x1)/2,.64,(z0+z1)/2);m.rotation.y=Math.atan2(x1-x0,z1-z0);gR.add(m);
  }
  if(!toGoal)return;
  const M2=new THREE.MeshBasicMaterial({color:0x6dff9b,transparent:true,opacity:.8,depthWrite:false});
  if(W.goal==='park'){                                 // 駐車のゴール：緑の四角（中はうすく、ふちは濃く）
    const x=PARK_X(),z=RT_END_Z(),add=(w,d,dx,dz,m)=>{const b=new THREE.Mesh(new THREE.BoxGeometry(w,.1,d),m);b.position.set(x+dx,.7,z+dz);gR.add(b)};
    add(PARK_W,PARK_L,0,0,new THREE.MeshBasicMaterial({color:0x6dff9b,transparent:true,opacity:.35,depthWrite:false}));
    add(PARK_W+4,3,0,-PARK_L/2,M2);add(PARK_W+4,3,0,PARK_L/2,M2);add(3,PARK_L,-PARK_W/2,0,M2);add(3,PARK_L,PARK_W/2,0,M2);
  }else{const g=new THREE.Mesh(new THREE.BoxGeometry(60,.1,8),M2);g.position.set(G[1]-LN,.66,RT_END_Z());gR.add(g)}   // 通過のゴール：線
}
const myHead=()=>Math.abs(Math.sin(S.th))>Math.abs(Math.cos(S.th))?[Math.sign(Math.sin(S.th)),0]:[0,Math.sign(-Math.cos(S.th))];

function weakBegin(){
  let focus=planFocus()||weakTop(),noData=!WK_KEYS.some(k=>weak[k]);   // 今日のメニューのテーマ（plan.js）を優先
  if(!focus.length)focus=['turn','pedal'];
  const mk=rtMake(focus);
  S.W={focus,noData,goal:rtGoalKind(focus),parkT:0,res:{},all:{},midT:0,slowT:0,before:{},route:mk.route,cnt:mk.c,in0:[0,-1],k:0,off:0,cur:null,good0:0,
       leg:null,ap:null,st:null,done:false};
  focus.forEach(k=>{S.W.res[k]={ok:0,ng:0};S.W.before[k]=weak[k]?weak[k].v:null});
  WK_KEYS.forEach(k=>S.W.all[k]={ok:0,ng:0});        // 結果のゲージ用：テーマ以外の課題の結果も数えておく
  S.px=FD.G[1]-FD.LANE;S.py=FD.G[2]+FD.SP/2;
  freeBegin(focus.includes('dist')?14:FD.NPC);       // 車間が苦手なら、まわりの車を多くする
  legStart();S.W.st={h0:S.F.harsh};                  // 最初の発進もチェック
  const names=focus.map(k=>'「'+WK[k].n+'」').join('と');
  const top=focus.slice().sort((a,b)=>(weak[b]?weak[b].v:0)-(weak[a]?weak[a].v:0))[0];
  S.W.why=RT_WHY[top]?'「'+WK[top].n+'」の練習に、'+RT_WHY[top]+'ルートを選びました':'';
  coachNote('AIコーチ：'+(S.W.why?S.W.why+'。':'今日は決まったルートを走ります。')+'道路の緑の線にそって走り、'+(S.W.goal==='park'?'最後は緑の四角に駐車しよう':'ゴールの線を通過しよう')+'。テーマは'+names+'！',true);
  S.F.noteT=6;rtLineKey='';
}
function legStart(){const F=S.F;S.W.leg={t:0,d:0,lane:0,mid:0,spd:0,near:0,tail0:F.tail,hits0:F.hits}}
/* 課題の結果を1つ記録（テーマの項目だけ） */
function rtRes(k,ok){const a=S.W.all[k];if(a)a[ok?'ok':'ng']++;const r=S.W.res[k];if(!r)return false;r[ok?'ok':'ng']++;return true}
/* 区間（交差点と交差点のあいだ）が終わったときの評価 */
function legEnd(){
  const W=S.W,L=W.leg,F=S.F,say=[];if(!L)return;
  if(L.t>4&&rtRes('lane',L.lane/L.t>=.8))say.push(L.lane/L.t>=.8?'車線キープ◎':'車線が少しずれました');
  if(L.mid>3&&rtRes('speed',L.spd/L.mid>=.6))say.push(L.spd/L.mid>=.6?'速度キープ◎':'速度がばらつきました');
  if(L.near>2){const ok=F.tail===L.tail0&&F.hits===L.hits0;if(rtRes('dist',ok))say.push(ok?'車間距離◎':'前の車に近づきすぎました')}
  if(say.length&&F.noteT<=.5)coachNote('AIコーチ：この区間は '+say.join('・'),!say.some(t=>!t.includes('◎')));
}
/* 交差点から出た先が決まったとき：ルートどおりか・曲がり方。now=次の交差点に入ってしまったので、今の位置で決める */
function rtExit(now){
  const W=S.W,F=S.F,n=W.pend,l=W.k<W.route.length?rtLeg(W,W.k):{dir:0,out:[0,0]},dx=S.px-FD.G[n[0]],dz=S.py-FD.G[n[1]];
  const h=Math.abs(dx)>Math.abs(dz)?[Math.sign(dx),0]:[0,Math.sign(dz)];   // 交差点のどちら側へ出たか
  W.pend=null;W.back=false;
  if(W.k<W.route.length&&vEq(n,W.route[W.k])&&vEq(h,l.out)){
    if(l.dir!==0)rtRes('turn',F.goodTurns>W.good0);
    W.k++;
  }else{
    if(W.k<W.route.length&&vEq(n,W.route[W.k])&&l.dir!==0)rtRes('turn',false);
    W.off++;W.lost=true;coachNote('AIコーチ：ルートから外れました。次の交差点で、新しい道を緑の線で出します。',false);
    W.k=W.route.length;                               // 次の交差点で道を作りなおす
  }
  if(!now)legStart();
}
function stepW(dt){
  const F=S.F,W=S.W,pre={inX:F.inX,good:F.goodTurns,sr:F.stopRun,sg:F.sigRun};
  const r=stepF(dt);                                  // 車の動き・まわりの車・ふだんのアドバイスはフリー走行と同じ
  const R=roadAt(S.px,S.py,S.th),cn=crossNext(),ax=myAxis(),L=W.leg;
  // 交差点に入った：区間の評価。ルートの交差点でなければ、ここからゴールまでの道を作りなおす
  const node=[gIdx(S.px),gIdx(S.py)];
  if(F.inX&&!pre.inX&&W.pend&&vEq(node,W.pend))W.back=true;   // 出たはずの交差点にもどってきた（まだ決めない）
  else if(F.inX&&!pre.inX){
    if(W.pend)rtExit(true);
    legEnd();W.leg=null;
    W.cur=node;W.good0=pre.good;
    if(W.k>=W.route.length||!vEq(W.cur,W.route[W.k])){
      const h=myHead(),prev=[W.cur[0]-h[0],W.cur[1]-h[1]];
      W.route=rtPath(W.cur,prev);W.in0=h;W.k=0;W.lost=false;
    }
    if(W.ap){   // 止まるべきところで止まらずに入った
      if(F.stopRun>pre.sr||F.sigRun>pre.sg)rtRes('pedal',false);
      W.ap=null;
    }
  }
  // 交差点を出た：どの道に出たかは、交差点から少し離れてから決める（曲がりながら境目を行ったり来たりしても、まちがえない）
  if(pre.inX&&!F.inX&&W.cur&&!W.pend){W.pend=W.cur;W.cur=null}
  if(W.pend&&!F.inX){const dx=S.px-FD.G[W.pend[0]],dz=S.py-FD.G[W.pend[1]];if(Math.max(Math.abs(dx),Math.abs(dz))>FD.HALF+45)rtExit(false)}
  // 区間のあいだ：車線・速度・車間を見ておく
  if(W.leg&&!R.inX){
    const sp=Math.abs(S.v)*1.8*dt;W.leg.d+=sp;
    if(S.v>3){W.leg.t+=dt;if(R.lat!==null&&R.lat>-42&&R.lat<-18)W.leg.lane+=dt}
    const fx=Math.sin(S.th),fz=-Math.cos(S.th);
    const lead=npcs.some(n=>{const rx=n.x-S.px,rz=n.z-S.py,al=rx*fx+rz*fz,lt=Math.abs(rx*fz-rz*fx);return al>0&&al<150&&lt<24&&Math.cos(n.th-S.th)>.7});
    if(lead&&S.v>5)W.leg.near+=dt;
    if(!lead&&!R.hill&&!R.lot&&W.leg.d>40&&cn&&cn.al>FD.HALF+120&&!(W.goal==='park'&&W.k>=W.route.length)){W.leg.mid+=dt;W.midT+=dt;if(S.v<F.lim-12)W.slowT+=dt;if(S.v>=F.lim-8&&S.v<=F.lim+1)W.leg.spd+=dt}
  }
  // 止まるところ（赤・黄信号、「止まれ」）に近づいた：なめらかに止まれるか
  if(cn&&!R.inX&&cn.al<FD.HALF+180){
    const k=kindOf(cn.i,cn.j),L2=k==='sig'?light(cn.i,cn.j,ax):'';
    const must=(k==='T'&&stopAxis(cn.i,cn.j)===ax)||L2==='r'||L2==='y';
    const key=cn.i+','+cn.j;
    if(must&&!W.ap&&W.apDone!==key)W.ap={h0:F.harsh,key};
    if(W.ap&&S.v<.5&&cn.al<FD.HALF+70){rtRes('pedal',F.harsh===W.ap.h0);W.apDone=W.ap.key;W.ap=null;W.st={h0:F.harsh}}
  }else if(W.ap&&!R.inX&&cn&&cn.al>=FD.HALF+180)W.ap=null;
  if(R.inX)W.apDone=null;
  // 止まったところからの発進
  if(W.st&&S.v>=20){rtRes('pedal',F.harsh===W.st.h0);W.st=null}
  if(!W.st&&S.v<.3&&S.gear==='D'&&!R.inX)W.st={h0:F.harsh};
  // ゴール：最後の交差点を出て、スタートの位置まで来た
  let done=null;
  const last=W.k>=W.route.length&&vEq(W.route[W.route.length-1],RT_GOAL)&&!R.inX&&S.py>FD.G[2];
  if(W.goal==='park'){   // 緑の四角に、まっすぐ止めて1秒（P に入れなくてもOK）
    if(last&&parkIn()&&Math.abs(S.v)<1)W.parkT+=dt;else W.parkT=0;
    if(W.parkT>1){legEnd();W.done=true;coachNote('AIコーチ：ゴール！緑の四角に、まっすぐ駐車できました。',true);done=true}
  }else if(last&&Math.abs(S.px-(FD.G[1]-FD.LANE))<70&&S.py<=RT_END_Z()){
    legEnd();W.done=true;coachNote('AIコーチ：ゴール！ルートを走りきりました。',true);done=true;
  }
  // 画面の上：道案内と、今日のテーマ
  let nav;
  const nk=rtNext(W);
  if(nk<W.route.length){
    const l=rtLeg(W,nk),t=W.route[nk],d=cn&&cn.i===t[0]&&cn.j===t[1]?Math.max(0,cn.al-FD.HALF):null;
    nav='🧭 次の交差点を'+rtWord(l)+(d!==null?'（あと'+Math.round(d/UNIT_M)+'m）':'');
    if(l.dir!==0&&!l.corner&&d!==null&&d<170&&r.good&&F.noteT<=0&&!R.inX)r.msg='▶ この先を'+rtWord(l)+'。ウインカーを出して、20km/h以下に減速しよう。';
  }else if(W.goal==='park'){
    const d=S.py-RT_END_Z();
    nav=W.parkT>0?'🅿️ そのまま止まって…':'🅿️ 緑の四角に駐車（'+(d>21?'あと'+Math.round(d/UNIT_M)+'m':d<-21?'行きすぎ。Rでもどろう':'まっすぐ止めよう')+'）';
    if(d<160&&d>-60&&!W.parkT&&F.noteT<=0&&r.good)r.msg='▶ ゆっくり近づいて、緑の四角の中にまっすぐ止めよう。行きすぎたら R（バック）でもどってOK。';
  }else nav='🏁 ゴールの線まで あと'+Math.max(0,Math.round((S.py-RT_END_Z())/UNIT_M))+'m';
  const hint=W.focus.includes('speed')?'　速度 '+(F.lim-8)+'〜'+F.lim+'km/h':'';
  $('gt').textContent=nav+hint;
  return{good:r.good,msg:r.msg,done};
}
/* 進み具合（ルートの交差点をいくつ通ったか） */
function weakProg(){const W=S.W;if(!W)return 0;return W.done?1:clamp(W.k/(W.route.length+1),0,1)}

/* ---- 結果の評価：ジャンルごとに 0〜100 点（ゲージで「悪い ― 良い」を見せる） ----
   課題の結果（W.all：できた／できなかった回数）と、走っているあいだの記録（S.F）をまぜて決める。
   点数のきびしさを変えたいときは、下の式の数字（1回あたり何点引くか など）を変える。 */
function coachEval(){
  const W=S.W,F=S.F,T=Math.max(20,S.total),min=T/60;
  const rate=k=>{const a=W.all[k],n=a?a.ok+a.ng:0;return n?a.ok/n:null};
  const mix=(base,k)=>{const r=rate(k);return Math.round(clamp(r===null?base:base*.5+r*100*.5,0,100))};   // 課題の結果があれば半分ずつ
  const over=F.spd/T,slow=W.midT>5?W.slowT/W.midT:0;
  const g=[
    {k:'handle',n:'ハンドルさばき',s:mix(100-(F.wrong+F.off+(F.cent||0))/T*250-(F.rail||0)*8,'lane'),
     why:[[F.wrong>1,'右側（逆走）を走ってしまった'],[(F.cent||0)>2,'中央線の上を走る時間があった'],[F.off>1,'道路からはみ出した'],[F.rail>0,'ガードレールにこすった']],
     good:'車線のまん中を、ふらつかずに走れています',tip:'ハンドルは小さく、少しずつ動かそう'},
    {k:'speed',n:'スピード感',s:mix(100-over*220-Math.max(0,slow-.3)*120,'speed'),
     why:[[over>.05,'制限速度をこえる時間が'+Math.round(F.spd)+'秒あった'],[slow>.4,'まっすぐな道で、ゆっくりすぎる時間が長かった']],
     good:'制限速度に合わせて、ちょうどいい速さで走れています',tip:over>=slow?'速度の数字と標識を、ときどき見くらべよう':'まっすぐな道では、制限速度の少し下まで出してOK'},
    {k:'pedal',n:'ペダルさばき',s:mix(100-F.harsh/min*20-(F.roll||0)*10,'pedal'),
     why:[[F.harsh>0,'急なアクセル・ブレーキが'+F.harsh+'回'],[(F.roll||0)>0,'坂道で後ろに下がった']],
     good:'発進も停止も、なめらかです',tip:'ペダルは「じわっと」押して、「じわっと」離そう'},
    {k:'turn',n:'曲がり方',s:F.turns?mix(F.goodTurns/F.turns*100,'turn'):null,
     why:[[F.noSig>0,'ウインカーなしで曲がったのが'+F.noSig+'回'],[F.fastTurn>0,'速いまま曲がったのが'+F.fastTurn+'回']],
     good:'ウインカーと減速をしてから、きれいに曲がれています',tip:'曲がる手前で「減速 → ウインカー → ハンドル」の順に'},
    {k:'rules',n:'交通ルール',s:Math.round(clamp(100-(F.sigRun||0)*25-(F.stopRun||0)*20-F.wrong/T*300,0,100)),
     why:[[F.sigRun>0,'赤信号で交差点に入ったのが'+F.sigRun+'回'],[F.stopRun>0,'「止まれ」で止まらなかったのが'+F.stopRun+'回'],[F.wrong>1,'右側（逆走）を走った']],
     good:'信号・標識をしっかり守れています',tip:'信号と「止まれ」が見えたら、早めにアクセルを離そう'},
    {k:'safe',n:'車間・安全',s:mix(100-F.hits*25-F.tail/T*250,'dist'),
     why:[[F.hits>0,'まわりの車とぶつかったのが'+F.hits+'回'],[F.tail>2,'前の車に近づきすぎた']],
     good:'前の車との距離を、しっかりあけられています',tip:'前の車とのあいだは、車2〜3台分あけよう'}
  ];
  return{g,over,slow};
}
/* ゲージ1本。s が null のときは「今回はチェックなし」 */
const VERDICT=s=>s>=85?['とても良い','#1f9d63']:s>=70?['良い','#5cb85c']:s>=50?['ふつう','#d9a400']:s>=30?['もう少し','#e8792b']:['悪い','#d6452f'];
function gaugeHTML(x){
  if(x.s===null)return '<div class="gg"><div class="gg-h"><b>'+x.n+'</b><span class="gg-v" style="color:var(--sub)">今回はチェックなし</span></div><small>このルートでは、チェックする場面がありませんでした</small></div>';
  const v=VERDICT(x.s),bad=x.why.filter(w=>w[0]).map(w=>w[1]);
  return '<div class="gg"><div class="gg-h"><b>'+x.n+'</b><span class="gg-v" style="color:'+v[1]+'">'+v[0]+'</span></div>'
    +'<div class="gg-bar" role="meter" aria-label="'+x.n+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+x.s+'" aria-valuetext="'+v[0]+'"><i style="left:'+x.s+'%"></i></div>'
    +'<div class="gg-ends"><span>悪い</span><span>良い</span></div>'
    +'<small>'+(x.s>=70?'👍 '+x.good:'⚠️ '+(bad[0]||'まだ安定していません')+'。'+x.tip)+'</small></div>';
}
/* 運転タイプ：点数のかたよりから、あなたのタイプを決める（おもしろく、でも直すところがわかる名前に） */
function driverType(E){
  const s={};E.g.forEach(x=>s[x.k]=x.s===null?75:x.s);
  const all=E.g.filter(x=>x.s!==null).map(x=>x.s),low=Math.min(...all);
  const T=(k,i,n,d)=>({k,i,n,d});   // k：タイプの名前（AIのコメント用。ai-worker の TYPES と同じ）
  if(low>=80)return T('meister','🏆','安全運転マイスター','どのジャンルも高得点。教習所の先生もうなる、お手本の運転です。');
  if(E.over>.12&&(s.rules<60||s.pedal<60||s.safe<60))return T('boso','🔥','平地の暴徒','街を自分のサーキットだと思っていませんか？スピードを落とすだけで、ほかの点数もぐんと上がります。');
  if(E.slow>.5&&s.speed<70&&s.rules>=70&&s.safe>=70)return T('kame','🐢','慎重すぎるカメさん','安全第一はすばらしい！でも、ゆっくりすぎると後ろの車がこまります。もう少しだけ自信を持って。');
  if(low>=65)return T('balance','⚖️','バランス型ドライバー','大きな弱点はなし。あとはいちばん低いジャンルをみがけば、マイスターも目の前です。');
  const k=E.g.filter(x=>x.s!==null).sort((a,b)=>a.s-b.s)[0].k;
  return {
    handle:T('snake','🐍','くねくね蛇行ドライバー','ハンドルを大きく動かしすぎかも。小さく、少しずつ動かすのがコツです。'),
    speed:E.over>=E.slow?T('speedy','💨','スピード狂の卵','気づくとスピードが出ているタイプ。ときどき速度の数字を見るクセをつけよう。')
                        :T('nonbiri','🐢','のんびりカメさん','ゆったり走るのは悪くないけど、制限速度の少し下までは出してOK。'),
    pedal:T('jajauma','🐴','じゃじゃ馬ペダル使い','ペダルの押し方が急で、車がガクッとなりがち。「じわっと」を意識しよう。'),
    turn:T('winker','🌀','ウインカー忘れの風来坊','曲がるときの合図がたりないかも。曲がる前は「減速 → ウインカー」をセットで。'),
    rules:T('signal','🚥','信号ブレイカー','信号や「止まれ」を見落としがち。交差点が近づいたら、まず信号と標識を見よう。'),
    safe:T('sekkachi','🧲','車間ギリギリのせっかちさん','前の車にくっつきがち。車2〜3台分あけると、あわてずに止まれます。')
  }[k];
}
/* ---- AIのコメント（ここだけ本物のAI＝Claude が書く） ----
   結果の点数と回数を、中継サーバー（ai-worker フォルダ。Cloudflare Worker）に送り、Claude が書いたコメントを受け取って出す。
   APIキーは中継サーバーにだけあって、このゲームには入っていない。送るのは点数と回数だけ（名前などは送らない）。
   AI_URL が空のとき・つながらないときは、AIのコメントの欄を出さない（ほかの結果はいつもどおり出る）。
   中継サーバーを作ったら、そのURL（https://〜.workers.dev）をここに書く。 */
const AI_URL='';
const AI_WAIT=15000;   // これ以上待っても返ってこなければ、あきらめる（ミリ秒）
function aiComment(){
  const box=$('aic'),W=S.W;if(!box||!W||!W.ai)return;
  const {E,ty}=W.ai,F=S.F,g={};E.g.forEach(x=>g[x.k]=x.s);
  const body={ty:ty.k,g,focus:W.focus,done:!!W.done,sec:Math.round(S.total),
    c:{harsh:F.harsh,sigRun:F.sigRun||0,stopRun:F.stopRun||0,hits:F.hits,noSig:F.noSig,fastTurn:F.fastTurn,turns:F.turns,
       overSec:Math.round(F.spd),wrongSec:Math.round(F.wrong),tailSec:Math.round(F.tail)}};
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),AI_WAIT);
  const fail=()=>{box.hidden=true};   // うまくいかなければ、欄ごと消す
  fetch(AI_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:ac.signal})
    .then(r=>r.ok?r.json():null)
    .then(j=>{const t=box.querySelector('.aic-t');if(j&&typeof j.comment==='string'&&j.comment&&t)t.textContent=j.comment;else fail()})
    .catch(fail).finally(()=>clearTimeout(tm));
}
/* 終わったときの結果。運転タイプ → AIのコメント → ジャンルごとのゲージ → 今日のテーマの結果（苦手度の前後） */
function weakReport(){
  const W=S.W,E=coachEval(),ty=driverType(E);
  W.ai={E,ty};   // AIのコメント（aiComment）に渡す
  let h='<div class="rep crep"><div class="ty"><small>あなたの運転タイプは…</small><span class="ty-i" aria-hidden="true">'+ty.i+'</span><b class="ty-n">'+ty.n+'</b><p>'+ty.d+'</p></div>'
    +(AI_URL?'<div class="aic" id="aic" aria-live="polite"><b>🤖 AIコーチのコメント</b><p class="aic-t">コメントを書いています<span class="qdot3"><i>.</i><i>.</i><i>.</i></span></p></div>':'')
    +'<h3>ジャンルごとの評価</h3>'+E.g.map(gaugeHTML).join('')
    +'<h3>今日のテーマ：'+W.focus.map(k=>WK[k].n).join('・')+'</h3><ul>';
  W.focus.forEach(k=>{
    const r=W.res[k],n=r.ok+r.ng;
    if(n)weakAdd(k,r.ng/n,r.ng?'AIコーチの課題で、うまくいかなかったのが'+r.ng+'回':'');
    const b=W.before[k],a=weak[k]?weak[k].v:null;
    h+='<li>'+WK[k].n+'：できた '+r.ok+' / '+n+'回'
      +(n&&a!==null?'<br><small>苦手度 '+(b===null?'はじめて':pct(b))+' → '+pct(a)+(b!==null&&a<b?'　よくなりました！':'')+'</small>':'<br><small>このルートでは、チェックする場面がありませんでした</small>')+'</li>';
  });
  h+='</ul><span class="note">ルート：'+(W.done?(W.goal==='park'?'最後に緑の四角へ駐車できました ✓':'ゴールの線まで走りきりました ✓'):'途中で終了しました')+(W.off?'（ルートから外れた回数 '+W.off+'回）':'')+'</span>'
    +(W.why?'<span class="note">ルート選び：'+W.why+'</span>':'');
  weakFromDrive(W.focus);                             // テーマ以外の項目は、ふだんの運転から記録
  return h+'</div>';
}
