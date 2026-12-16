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

/* ---- 苦手克服ドライブ ---- */
function weakBegin(){
  let focus=planFocus()||weakTop(),noData=!WK_KEYS.some(k=>weak[k]);   // 今日のメニューのテーマ（plan.js）を優先
  if(!focus.length)focus=['turn','pedal'];
  S.W={focus,noData,ti:0,task:null,gap:2.5,res:{},before:{}};
  focus.forEach(k=>{S.W.res[k]={ok:0,ng:0};S.W.before[k]=weak[k]?weak[k].v:null});
  S.px=FD.G[1]-FD.LANE;S.py=FD.G[2]+FD.SP/2;
  freeBegin(focus.includes('dist')?14:FD.NPC);       // 車間が苦手なら、まわりの車を多くする
  const names=focus.map(k=>'「'+WK[k].n+'」').join('と');
  coachNote(noData?'AIコーチ：今日のテーマは'+names+'。基本から、いっしょに練習しよう！'
                  :'AIコーチ：今日のテーマは'+names+'。ここを集中して練習しよう！',true);
  S.F.noteT=4;
}
/* 前にある、いちばん近い交差点 */
function crossAhead(){
  const fx=Math.sin(S.th),fz=-Math.cos(S.th);let best=null;
  FD.G.forEach(gx=>FD.G.forEach(gz=>{
    const rx=gx-S.px,rz=gz-S.py,al=rx*fx+rz*fz,lt=Math.abs(rx*fz-rz*fx);
    if(al>FD.HALF&&lt<FD.HALF+10&&(!best||al<best.al))best={x:gx,z:gz,al}}));
  return best;
}
/* その交差点で dir（1=右、-1=左）に曲がった先に、道が続いているか */
function canTurn(c,dir){
  const th=Math.round(S.th/(Math.PI/2))*(Math.PI/2)+dir*Math.PI/2;
  const nx=Math.round(Math.sin(th)),nz=Math.round(-Math.cos(th)),e=FD.G[FD.G.length-1];
  return!((nx>0&&c.x>=e)||(nx<0&&c.x<=-e)||(nz>0&&c.z>=e)||(nz<0&&c.z<=-e));
}
/* 次の課題をつくる（苦手な項目を順番に） */
function newTask(){
  const W=S.W,k=W.focus[W.ti++%W.focus.length],F=S.F;
  const t={k,age:0,p:0,acc:0,limit:40,harsh0:F.harsh,hits0:F.hits};
  if(k==='pedal'){
    if(S.v<8){t.mode='acc';t.t='なめらかに時速30kmまで加速しよう';t.hint='アクセルはゆっくり、少しずつ踏もう。'}
    else{t.mode='stop';t.v0=Math.max(S.v,1);t.t='ブレーキをゆっくり踏んで、なめらかに止まろう';t.hint='ブレーキは「じわっ」と。最後は少しゆるめると止まるときにカックンとならないよ。'}
    t.limit=30;
  }else if(k==='speed'){t.t='時速30km（±3）を合計6秒キープしよう';t.need=6;t.hint='メーターを見ながら、アクセルを細かく調整しよう。'}
  else if(k==='lane'){t.t='左車線の中央を合計8秒キープしよう';t.need=8;t.hint='ハンドルは小さく動かそう。まっすぐな道で練習するといいよ。'}
  else if(k==='dist'){t.t='前の車と車間をあけて、合計12秒走ろう';t.need=12;t.hint='前の車が近づいたら、アクセルを戻して距離をとろう。'}
  else{t.dir=null;t.t='交差点に向かって走ろう（曲がる方向はAIが指示します）';t.hint='交差点の手前で減速して、ウインカーを出してから曲がろう。'}
  W.task=t;
}
function endTask(ok,msg){
  const W=S.W,t=W.task;W.res[t.k][ok?'ok':'ng']++;
  if(msg)coachNote(msg,ok);
  W.task=null;W.gap=2.5;
}
function stepW(dt){
  const F=S.F,W=S.W,pre={turns:F.turns,good:F.goodTurns,tail:F.tail,inX:F.inX};
  const r=stepF(dt);                                  // 車の動き・まわりの車・ふだんのアドバイスはフリー走行と同じ
  if(!W.task){W.gap-=dt;if(W.gap<=0)newTask()}
  const t=W.task;
  if(t){
    t.age+=dt;
    const R=roadAt(S.px,S.py,S.th);
    if(t.k==='pedal'){
      if(t.mode==='acc'){t.p=S.v/30;if(S.v>=30)endTask(F.harsh===t.harsh0,F.harsh===t.harsh0?'AIコーチ：課題クリア！なめらかな加速です。':'AIコーチ：加速できたけど、ペダルが急でした。次はもっとゆっくり。')}
      else{t.p=1-S.v/t.v0;if(S.v<=.3)endTask(F.harsh===t.harsh0,F.harsh===t.harsh0?'AIコーチ：課題クリア！なめらかに止まれました。':'AIコーチ：止まれたけど、ブレーキが急でした。')}
    }else if(t.k==='speed'||t.k==='lane'||t.k==='dist'){
      const ok=t.k==='speed'?Math.abs(S.v-30)<=3
              :t.k==='lane'?(S.v>10&&R.lat!==null&&R.lat>-42&&R.lat<-18)
              :(S.v>15&&F.tail===pre.tail);
      if(ok)t.acc+=dt;t.p=t.acc/t.need;
      if(t.k==='dist'&&F.hits>t.hits0)endTask(false,'AIコーチ：ぶつかってしまいました。車間をもっとあけよう。');
      else if(t.acc>=t.need)endTask(true,'AIコーチ：課題クリア！「'+WK[t.k].n+'」、できています。');
    }else{   // 右折・左折
      if(t.dir===null&&!F.inX){
        const c=crossAhead();
        if(c&&c.al>130){
          const ds=[1,-1].filter(d=>canTurn(c,d));
          if(ds.length){t.dir=ds[Math.floor(Math.random()*ds.length)];t.age=0;
            t.t='次の交差点を'+(t.dir>0?'右':'左')+'折しよう（'+how('ウインカー：'+(t.dir>0?'E':'Q')+'キー',(t.dir>0?'右':'左')+'ウインカーボタン',(t.dir>0?'右':'左')+'ウインカーボタン')+'）'}
        }
      }
      if(t.dir!==null){
        const c=crossAhead();t.p=F.inX?.8:c?clamp(1-(c.al-FD.HALF)/FD.SP,0,.7):.7;
        if(F.turns>pre.turns){
          const d=Math.sign(wrapA(S.th-F.thIn));
          if(d!==t.dir)endTask(false,'AIコーチ：逆に曲がりました。次は'+(t.dir>0?'右':'左')+'を意識しよう。');
          else if(F.goodTurns>pre.good)endTask(true,'AIコーチ：課題クリア！ウインカーも減速もバッチリ。');
          else endTask(false,null);                   // 何がダメだったかは、フリー走行のアドバイスが伝える
        }else if(pre.inX&&!F.inX)endTask(false,'AIコーチ：曲がらずに通り過ぎました。次の交差点で挑戦しよう。');
      }
    }
    if(W.task&&W.task.age>W.task.limit)endTask(false,'AIコーチ：時間切れ。次の課題に進もう。');
  }
  // 画面の上のゴール表示と、ふだんのアドバイス
  $('gt').textContent=W.task?'課題（'+WK[W.task.k].n+'）：'+W.task.t:'AIコーチが次の課題を準備中…';
  if(W.task&&r.good&&F.noteT<=0&&S.v>=1)r.msg='AIコーチ：'+W.task.hint;
  return r;
}
function weakProg(){return S.W&&S.W.task?clamp(S.W.task.p,0,1):0}

/* 終わったときの結果。課題の結果で苦手度を更新して、前後を見せる */
function weakReport(){
  const W=S.W;let h='<div class="rep"><b>AIコーチの結果</b><span class="note">今日のテーマ：'+W.focus.map(k=>WK[k].n).join('・')+'</span><ul>';
  W.focus.forEach(k=>{
    const r=W.res[k],n=r.ok+r.ng;
    if(n)weakAdd(k,r.ng/n,r.ng?'AIコーチの課題で、うまくいかなかったのが'+r.ng+'回':'');
    const b=W.before[k],a=weak[k]?weak[k].v:null;
    h+='<li>'+WK[k].n+'：課題クリア '+r.ok+' / '+n+'回'
      +(n&&a!==null?'<br><small>苦手度 '+(b===null?'はじめて':pct(b))+' → '+pct(a)+(b!==null&&a<b?'　よくなりました！':'')+'</small>':'<br><small>課題が終わる前に終了しました</small>')+'</li>';
  });
  weakFromDrive(W.focus);                             // テーマ以外の項目は、ふだんの運転から記録
  return h+'</ul></div>';
}
