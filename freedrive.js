/* フリー走行（AIコーチつき）。街の道路・まわりの車（AI）・運転のチェック・診断はここ。
   座標：x=東、z=南（マイナスが北）。車は th=0 で北向き、th が増えると右に回る。
   道路は G の位置に縦横に通っていて、日本と同じ左側通行です。 */
const FD={
  G:[-600,-200,200,600],   // 道路の中心線の位置（縦も横も同じ）
  HALF:60,                 // 道路の半分の幅（片側1車線）
  LANE:30,                 // 車線の中心までの距離
  EDGE:660,                // 街の端
  LIMIT:40,                // 制限速度 km/h
  NPC:8,                   // まわりの車の台数
  MIN_TIME:60              // コインがもらえる最低走行時間（秒）
};
const wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a));
const nearG=v=>FD.G.reduce((p,g)=>Math.abs(v-g)<Math.abs(v-p)?g:p,FD.G[0]);

/* ---- 街をつくる ---- */
const gF=new THREE.Group();scene.add(gF);gF.visible=false;
box(4000,1,4000,M_GRASS,0,-.5,0,gF);
(function buildTown(){
  const L=FD.EDGE*2,near=v=>FD.G.some(g=>Math.abs(v-g)<FD.HALF+6);
  FD.G.forEach(g=>{
    box(FD.HALF*2,.6,L,M_ROAD,g,.3,0,gF);           // 縦の道路
    box(L,.62,FD.HALF*2,M_ROAD,0,.31,g,gF);          // 横の道路
    for(let t=-FD.EDGE;t<FD.EDGE;t+=30){
      if(near(t+8))continue;
      box(3,.3,16,M_WHITE,g,.66,t+8,gF);            // 中央線（縦）
      box(16,.3,3,M_WHITE,t+8,.66,g,gF);            // 中央線（横）
    }
  });
  // 建物と公園（ブロックごと）
  const C=[0xb8a99a,0x9fb3c8,0xc4b7a6,0xa8b8a0,0xd9c7a1,0x8fa1b3,0xc9b2b2];
  let seed=7;const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;
  [-400,0,400].forEach(bx=>[-400,0,400].forEach(bz=>{
    if(bx===0&&bz===0){                              // まんなかは公園
      box(240,.8,240,mat(0x6fa86a),0,.4,0,gF);
      for(let i=0;i<10;i++){const a=i/10*Math.PI*2;box(14,34,14,M_TREE,Math.cos(a)*80,17,Math.sin(a)*80,gF)}
      return;
    }
    for(const ox of[-65,65])for(const oz of[-65,65]){
      const h=30+Math.floor(rnd()*90);box(100,h,100,mat(C[Math.floor(rnd()*C.length)]),bx+ox,h/2,bz+oz,gF);
    }
  }));
})();

/* ---- まわりの車（AI）：交差点ごとに「直進・左折・右折」を自分で選び、前に車がいると減速する ---- */
let npcs=[];
function npcPos(n){
  const a={x:FD.G[n.i],z:FD.G[n.j]},b={x:FD.G[n.ti],z:FD.G[n.tj]};
  const dx=Math.sign(b.x-a.x),dz=Math.sign(b.z-a.z);
  return{x:a.x+(b.x-a.x)*n.t+dz*FD.LANE,z:a.z+(b.z-a.z)*n.t-dx*FD.LANE,dx,dz};   // 左側の車線（進行方向の左＝(dz,-dx)）
}
function npcNext(n){
  const opts=[[1,0],[-1,0],[0,1],[0,-1]].map(([a,b])=>[n.ti+a,n.tj+b])
    .filter(([i,j])=>i>=0&&j>=0&&i<4&&j<4&&!(i===n.i&&j===n.j));
  const dx=n.ti-n.i,dz=n.tj-n.j,w=opts.map(([i,j])=>(i-n.ti===dx&&j-n.tj===dz)?3:1);   // 直進しやすい
  let r=Math.random()*w.reduce((a,b)=>a+b,0),k=0;while(r>w[k]){r-=w[k];k++}
  n.i=n.ti;n.j=n.tj;[n.ti,n.tj]=opts[k];
}
function freeBegin(nNpc){
  npcs.forEach(n=>gF.remove(n.g));npcs=[];
  const pool=CARS.filter(c=>c.id!==CAR.id);
  let tries=0;
  while(npcs.length<(nNpc||FD.NPC)&&tries++<200){
    const i=Math.floor(Math.random()*4),j=Math.floor(Math.random()*4);
    const nb=[[1,0],[-1,0],[0,1],[0,-1]].map(([a,b])=>[i+a,j+b]).filter(([a,b])=>a>=0&&b>=0&&a<4&&b<4);
    const [ti,tj]=nb[Math.floor(Math.random()*nb.length)];
    const n={i,j,ti,tj,t:Math.random()*.8,v:0,vmax:44+Math.random()*12};
    const p=npcPos(n);
    if(Math.hypot(p.x-S.px,p.z-S.py)<260)continue;                                  // 自分の近くには出さない
    if(npcs.some(o=>Math.hypot(o.x-p.x,o.z-p.z)<120))continue;
    const def=pool[npcs.length%pool.length];
    n.g=new THREE.Group();def.build(n.g,{'-1':[],'1':[]});gF.add(n.g);
    n.x=p.x;n.z=p.z;n.th=Math.atan2(p.dx,-p.dz);
    npcs.push(n);
  }
  S.F={spd:0,wrong:0,wrongRun:0,off:0,tail:0,harsh:0,noSig:0,fastTurn:0,hits:0,turns:0,goodTurns:0,dist:0,
       inX:false,thIn:0,vMaxX:0,lastW:0,lastWt:-99,harshCD:0,hitCD:0,note:'',noteGood:true,noteT:0,tip:0};
  npcs.forEach(n=>{n.g.position.set(n.x,0,n.z);n.g.rotation.y=-n.th});
}
function npcStep(dt){
  const all=[...npcs.map(n=>({x:n.x,z:n.z,me:n})),{x:S.px,z:S.py,me:null}];
  npcs.forEach(n=>{
    const p=npcPos(n),fx=p.dx,fz=p.dz;let want=n.vmax;
    all.forEach(o=>{if(o.me===n)return;
      const rx=o.x-n.x,rz=o.z-n.z,along=rx*fx+rz*fz,lat=Math.abs(rx*fz-rz*fx);
      if(along>0&&along<80&&lat<24)want=Math.min(want,along<45?0:n.vmax*(along-45)/35)});
    n.v+=clamp(want-n.v,-90*dt,40*dt);
    n.t+=n.v*dt/400;
    if(n.t>=1){n.t-=1;npcNext(n)}
    const q=npcPos(n),k=1-Math.exp(-dt*6);
    n.x+=(q.x-n.x)*k;n.z+=(q.z-n.z)*k;
    n.th+=wrapA(Math.atan2(q.dx,-q.dz)-n.th)*k;
    n.g.position.set(n.x,0,n.z);n.g.rotation.y=-n.th;
  });
}

/* ---- 自分の車がどこを走っているか ---- */
function roadAt(x,z,th){
  const gx=nearG(x),gz=nearG(z),inB=Math.abs(x)<=FD.EDGE&&Math.abs(z)<=FD.EDGE;
  const onV=inB&&Math.abs(x-gx)<FD.HALF,onH=inB&&Math.abs(z-gz)<FD.HALF;
  let lat=null;   // マイナス＝左側（正しい）、プラス＝右側（逆走）
  if(onV&&!onH&&Math.abs(Math.cos(th))>.7)lat=(x-gx)*Math.cos(th);
  if(onH&&!onV&&Math.abs(Math.sin(th))>.7)lat=(z-gz)*Math.sin(th);
  return{on:onV||onH,inX:onV&&onH,lat,gx,gz};
}
/* 進行方向の先にある交差点までの距離 */
function nextCross(){
  const fx=Math.sin(S.th),fz=-Math.cos(S.th);let best=1e9;
  FD.G.forEach(gx=>FD.G.forEach(gz=>{
    const rx=gx-S.px,rz=gz-S.py,al=rx*fx+rz*fz,lt=Math.abs(rx*fz-rz*fx);
    if(al>0&&lt<FD.HALF+10)best=Math.min(best,al)}));
  return best;
}

/* ---- AIコーチ：毎フレーム、運転を見てアドバイスを選ぶ ---- */
function coachNote(t,good){S.F.note=t;S.F.noteGood=good;S.F.noteT=2.8}
function stepF(dt){
  const F=S.F,a=inp.a,b=inp.b,s=inp.s;
  // 動き（交差点ミッションと同じ計算）
  S.v=clamp(S.v+(7*a-12*b-.6*S.v/30)*dt,0,60);
  const g=clamp(1-(S.v-22)/20,.3,1);
  S.th=wrapA(S.th+s*g*S.v*.09*dt);
  const sp=S.v*1.8*dt;S.px+=Math.sin(S.th)*sp;S.py-=Math.cos(S.th)*sp;F.dist+=sp;
  const lim=FD.EDGE+80;S.px=clamp(S.px,-lim,lim);S.py=clamp(S.py,-lim,lim);
  npcStep(dt);

  F.harshCD=Math.max(0,F.harshCD-dt);F.hitCD=Math.max(0,F.hitCD-dt);F.noteT=Math.max(0,F.noteT-dt);
  if(S.w){F.lastW=S.w;F.lastWt=S.t}
  const R=roadAt(S.px,S.py,S.th);

  // ぶつかったか
  npcs.forEach(n=>{if(F.hitCD<=0&&Math.hypot(n.x-S.px,n.z-S.py)<30){
    F.hits++;F.hitCD=2.5;S.v=0;n.v=0;coachNote('ぶつかりました！まわりの車をよく見て。',false)}});
  // 急なペダル操作
  if(F.harshCD<=0&&(S.jerk>4||(b>.8&&S.v>15))){F.harsh++;F.harshCD=1.5}
  // 時間で数えるもの
  if(S.v>FD.LIMIT+1)F.spd+=dt;
  if(!R.on&&S.v>1)F.off+=dt;
  if(R.lat!==null&&R.lat>8&&S.v>3){F.wrongRun+=dt;if(F.wrongRun>.6)F.wrong+=dt}else F.wrongRun=0;
  let close=false;
  const fx=Math.sin(S.th),fz=-Math.cos(S.th);
  npcs.forEach(n=>{const rx=n.x-S.px,rz=n.z-S.py,al=rx*fx+rz*fz,lt=Math.abs(rx*fz-rz*fx);
    if(al>0&&al<70&&lt<24&&S.v>10)close=true});
  if(close)F.tail+=dt;

  // 交差点：入ったときと出たときを比べて、曲がったかを判定
  if(R.inX&&!F.inX){F.inX=true;F.thIn=S.th;F.vMaxX=S.v}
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
  const nx=nextCross();
  if(F.hitCD>0){good=false;msg='ぶつかりました！まわりの車をよく見て。'}
  else if(F.noteT>0){good=F.noteGood;msg=F.note}
  else if(!R.on&&S.v>1){good=false;msg='道路からはみ出しています。'}
  else if(F.wrongRun>.6){good=false;msg='右側を走っています！日本は左側通行です。'}
  else if(S.v>FD.LIMIT+1){good=false;msg='制限速度'+FD.LIMIT+'km/hを超えています。'}
  else if(close){good=false;msg='前の車に近づきすぎ。車間距離をあけて。'}
  else if(F.harshCD>.5){good=false;msg='ペダルの操作が急です。ゆっくり踏もう。'}
  else if(nx<170&&nx>FD.HALF&&S.v>25)msg='この先、交差点。曲がるなら減速とウインカーを。';
  else if(S.v<1)msg='AIコーチ：アクセルで発進しよう。'+how('（↑キー／Wキー）','（右のアクセルペダルを親指で押す）','（右のアクセルペダルを親指で押す）');
  else{
    const T=['AIコーチ：いい運転です。左側の車線をキープできています。','AIコーチ：スピードもちょうどいいです。',
             'AIコーチ：まわりの車の動きもよく見えています。','AIコーチ：交差点で曲がってみよう。'+how('Q/Eでウインカー。','曲がる前にウインカーボタンを。','曲がる前にウインカーボタンを。')];
    F.tip+=dt;msg=T[Math.floor(F.tip/4)%T.length];
  }
  return{good,msg,done:null};
}

/* ---- 終わったときのAI診断 ---- */
function freeReport(){
  const F=S.F,T=Math.max(1,S.total),pct=v=>v/T;
  const items=[
    {k:'hits',v:F.hits*15,t:'まわりの車とぶつかった（'+F.hits+'回）',r:'停止線で停車'},
    {k:'wrong',v:pct(F.wrong)*80,t:'右側（逆走）を走った時間が'+Math.round(F.wrong)+'秒',r:'車線キープ'},
    {k:'spd',v:pct(F.spd)*60,t:'制限速度オーバーが'+Math.round(F.spd)+'秒',r:'速度キープ'},
    {k:'off',v:pct(F.off)*60,t:'道路からはみ出した時間が'+Math.round(F.off)+'秒',r:'車線キープ'},
    {k:'noSig',v:F.noSig*10,t:'ウインカーなしで曲がった（'+F.noSig+'回）',r:'右折・左折'},
    {k:'fast',v:F.fastTurn*6,t:'速いまま曲がった（'+F.fastTurn+'回）',r:'右折・左折'},
    {k:'tail',v:pct(F.tail)*40,t:'前の車に近づきすぎた時間が'+Math.round(F.tail)+'秒',r:'なめらか停止'},
    {k:'harsh',v:F.harsh*4,t:'急なアクセル・ブレーキ（'+F.harsh+'回）',r:'なめらか発進'}
  ];
  const score=Math.round(clamp(100-items.reduce((a,b)=>a+b.v,0),0,100));
  const st=score>=80?3:score>=60?2:score>=35?1:0;
  const bad=items.filter(x=>x.v>=1).sort((a,b)=>b.v-a.v).slice(0,2);
  let prev=null;try{prev=JSON.parse(localStorage.getItem('dc_free')||'null')}catch(e){}
  try{localStorage.setItem('dc_free',JSON.stringify({score}))}catch(e){}
  const enough=S.total>=FD.MIN_TIME;
  let h='<div class="rep"><b>AIコーチの診断：'+score+'点</b>';
  if(prev&&typeof prev.score==='number'){const d=score-prev.score;h+='<span class="note">前回 '+prev.score+'点 → 今回 '+score+'点（'+(d>=0?'+':'')+d+'）</span>'}
  h+='<span class="note">走った時間 '+Math.round(S.total)+'秒／曲がった回数 '+F.turns+'回（うち、きれいに曲がれた '+F.goodTurns+'回）</span>';
  if(bad.length){h+='<ul>'+bad.map(x=>'<li>'+x.t+'<br><small>おすすめ練習：「'+x.r+'」</small></li>').join('')+'</ul>'}
  else h+='<p>大きなミスはありませんでした。すばらしい運転です！</p>';
  if(!enough)h+='<span class="note">※'+FD.MIN_TIME+'秒以上走ると、コインがもらえます。</span>';
  h+='</div>';
  return{stars:enough?st:0,html:h,score};
}

/* ---- ミニマップ（右上） ---- */
const mm=$('mm'),mx=mm.getContext('2d');
function drawMini(){
  const W=mm.width,sc=W/((FD.EDGE+40)*2),P=v=>(v+FD.EDGE+40)*sc;
  mx.clearRect(0,0,W,W);mx.fillStyle='rgba(30,50,40,.75)';mx.fillRect(0,0,W,W);
  mx.fillStyle='#8996a1';
  FD.G.forEach(g=>{mx.fillRect(P(g-FD.HALF),P(-FD.EDGE),FD.HALF*2*sc,FD.EDGE*2*sc);mx.fillRect(P(-FD.EDGE),P(g-FD.HALF),FD.EDGE*2*sc,FD.HALF*2*sc)});
  mx.fillStyle='#ff6b5a';npcs.forEach(n=>{mx.beginPath();mx.arc(P(n.x),P(n.z),3,0,7);mx.fill()});
  const x=P(S.px),y=P(S.py);
  mx.fillStyle='#ffd400';mx.beginPath();mx.arc(x,y,4.5,0,7);mx.fill();
  mx.strokeStyle='#ffd400';mx.lineWidth=2;mx.beginPath();mx.moveTo(x,y);mx.lineTo(x+Math.sin(S.th)*12,y-Math.cos(S.th)*12);mx.stroke();
}
