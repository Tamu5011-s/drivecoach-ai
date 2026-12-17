/* 画面の切り替え（メニュー⇔ゲーム）、開始・終了、毎フレームのループ。 */
/* ファイルがそろっているかの確認（足りないとき、画面の上に知らせます） */
(function(){
  const NEED={planDone:'plan.js',stepX:'missions.js',keyInput:'input.js',CARS:'cars.js',setCar:'render3d.js',addCoins:'garage.js',stepF:'freedrive.js',stepW:'coach.js',touchTick:'touch.js',hillAt:'hill.js',parkFree:'parking.js',tutOpen:'tut.js',aiPost:'ai.js'};
  const lack=Object.keys(NEED).filter(k=>new Function('return typeof '+k)()==='undefined').map(k=>NEED[k]);
  if(lack.length){const w=document.createElement('div');w.className='gmsg';w.style.cssText='color:var(--bad);margin:12px';
    w.textContent='足りないファイルがあります：'+[...new Set(lack)].join('、')+'（index.html と同じフォルダに置いてください）';document.body.prepend(w)}
})();
function buildList(){
  $('ml').innerHTML='';
  MS.forEach((m,i)=>{
    if(isFree(m.k))return;                    // フリー走行・苦手克服はホーム画面から
    const b=document.createElement('button');b.className='mission';
    b.innerHTML='<div><b>'+m.n+'</b><span>'+m.d+'</span></div><div class="stars">'+stars(best[i])+'</div>';
    b.onclick=()=>begin(i);$('ml').appendChild(b);
  });
}
function say(t,c){const f=$('fb');f.textContent=t;f.className='fb '+(c||'')}
const isFree=k=>k==='free'||k==='weak';
const MI=k=>MS.findIndex(m=>m.k===k);
/* ゲームを出るとき：フリー走行・苦手克服はホームへ、ミッションはミッション一覧へ */
/* ゲームを出るとき：ホームから始めたもの（フリー走行・AIコーチの今日のメニュー）はホームへ、ミッション一覧から始めたものは一覧へ */
let fromHome=false;
function show(g){if(g){hideAll();$('game').hidden=false;return}
  leaveZoom(fromHome?'home':'menu');   // 拡大されたままなら、もとに戻す（input.js）
  if(fromHome)showHome();else showMenu()}
function begin(i,home){
  sel=i;fromHome=!!home||isFree(MS[i].k);const m=MS[i];if(mode==='dev'){wheelZero();sideArm()}   // スタート時の持ち方を「まっすぐ」にする
  S={run:true,v:m.v0,x:0,t:0,good:0,total:0,combo:0,gt:0,maxCombo:0,pa:inp.a,pb:inp.b,jerk:0,scroll:0,curve:0,px:150,py:500,th:0,w:0,off:0};
  const fr=isFree(m.k);
  if(m.k==='weak')weakBegin();
  else if(fr){S.px=FD.G[1]-FD.LANE;S.py=FD.G[2]+FD.SP/2;freeBegin()}
  $('fin').hidden=!fr;$('mm').hidden=!fr;$('live').hidden=m.k==='weak';   // AIコーチの練習は★を出さない（結果はゲージで見せる）
  $('mt').textContent=m.n;$('gt').textContent=m.g;$('res').hidden=true;$('lim').hidden=true;$('gear').hidden=!fr;$('game').classList.toggle('freeK',m.k==='free');if(fr)gearUI();setW(0);camTh=0;show(true);
  say(m.k==='weak'?S.F.note:fr?'AIコーチ：準備OK。左側通行で、信号・標識・制限速度を守って街を走ろう。':m.k==='turn'?'交差点が近づいたら、ウインカーと減速を。':'スタート！','');
  if(tutClose)tutClose(true);tutOpen();   // 初めての操作があれば、せつめいを出す（tut.js）
}
function finish(ok){
  S.run=false;$('fin').hidden=true;
  const k=MS[sel].k,fr=isFree(k),rep=fr?freeReport():null;
  const r=S.total?S.good/S.total:0,n=fr?rep.stars:ok?(r>=.8?3:r>=.55?2:1):0;
  // AIコーチが苦手を覚える（coach.js）
  let wrep='';
  if(k==='weak')wrep=weakReport();else if(fr)weakFromDrive();else weakFromMission(k,ok,n);
  let got=0;if(n){try{addCoins(n*10);got=n*10}catch(e){console.error(e)}}
  if(n>best[sel]){best[sel]=n;try{localStorage.setItem('dc_best2',JSON.stringify(best))}catch(e){}}
  const R=$('res');R.hidden=false;
  // AIコーチの練習は★ではなく、運転タイプとジャンルごとのゲージで見せる（coach.js の weakReport）
  R.innerHTML=(k==='weak'?'<b class="big res-ok">AIコーチとの練習おわり</b>'+wrep+(got?'<p class="note">コイン +'+got+'</p>':'')
    :fr?'<b class="big res-ok">フリー走行おわり</b><div class="stars">'+stars(n)+'</div>'+rep.html+(got?'コイン +'+got:'')
    :'<b class="big '+(ok?'res-ok':'res-ng')+'">'+(ok?'ミッションクリア！':'ミッション失敗')+'</b><div class="stars">'+stars(n)+'</div>なめらか度 '+Math.round(r*100)+'%　最大コンボ '+S.maxCombo+(got?'<br>コイン +'+got:''))+'<div class="row"><button class="go" id="again">もう一度</button><button class="sub" id="back">'+(fromHome?'ホームへ':'メニューへ')+'</button></div>';
  if(k==='weak')aiAfterResult();   // AIコーチのコメント・質問（ai.js。中継サーバーがあるときだけ）
  $('again').onclick=()=>begin(sel,fromHome);$('back').onclick=()=>{show(false);buildList()};
  // AIコーチの今日のメニュー（plan.js）：ステップを進めて、次のステップがあればボタンを出す
  const nx=planDone(k,sel);
  if(nx){const b=document.createElement('button');b.className='go';b.textContent=nx.label;b.onclick=nx.go;
    const row=R.querySelector('.row');row.prepend(b);$('again').className='sub'}
  say(fr?'AIコーチ：おつかれさまでした！':ok?'🎉 ミッションクリア！':'もう一度挑戦しましょう。',ok?'good':'bad');
}
$('quit').onclick=()=>{if(tutClose)tutClose(true);S.run=false;show(false);buildList()};
$('fin').onclick=()=>{if(S.run)finish(true)};
$('hfree').onclick=()=>begin(MI('free'));
$('vw').onclick=()=>{fpv=!fpv;$('vw').textContent=fpv?'視点：運転席':'視点：後ろ'};
/* ウインカー（-1：左、1：右、0：消す）。本物の車と同じように、ハンドルを出した方に切ってから、まっすぐに戻すと自動で消える（loop の wAuto） */
function setW(v){S.w=v;S.wArm=false;['wl','twl'].forEach(id=>$(id).setAttribute('aria-pressed',v<0));['wr','twr'].forEach(id=>$(id).setAttribute('aria-pressed',v>0))}
const W_ARM=.3,W_OFF=.1;   // ウインカーの方にこれだけ（-1〜1）ハンドルを切ったら準備、そのあとこれより戻したら消える
function wAuto(){if(!S.w)return;if(inp.s*S.w>W_ARM)S.wArm=true;else if(S.wArm&&Math.abs(inp.s)<W_OFF)setW(0)}
$('wl').onclick=()=>setW(S.w<0?0:-1);$('wr').onclick=()=>setW(S.w>0?0:1);

let last=performance.now();
function loop(ts){
  try{tick(ts)}catch(e){console.error(e);try{say('エラー：'+e.message+'（F12キーでくわしく確認できます）','bad')}catch(_){}}
  requestAnimationFrame(loop);
}
function tick(ts){
  const dt=Math.min(.05,(ts-last)/1000||.016);last=ts;
  keyInput(dt);touchTick(dt);
  if(!$('garage').hidden||!$('home').hidden)spin(dt);
  if(!$('game').hidden){
    sync();if(S.run){step(dt);wAuto()}
    const k=MS[sel].k;
    $('spd').textContent=Math.round(Math.abs(S.v));   // 坂で下がっているときもプラスで表示
    $('combo').textContent='コンボ '+S.combo;$('gp').style.width=Math.round(100*prog())+'%';
    const r=S.total?S.good/S.total:0;
    $('live').textContent=stars(S.run?(r>=.8?3:r>=.55?2:r>.2?1:0):0);
    if(isFree(k)){drawMini();gearUI()}   // シフトのつまみの位置も毎回合わせる（画面の向きが変わっても）
    fit();render();
  }
}
buildList();if(BACK==='menu')showMenu();else showHome();requestAnimationFrame(loop);
