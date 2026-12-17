/* 入力（キーボード・スライダー・スマホのセンサー）。操作の感度を変えたいときはここ。 */
const inp={a:0,b:0,s:0};
/* ペダルの効き方（ミッション・フリー走行で共通）。a・b は 0〜1 の踏み具合。
   アクセル：押しただけ（0.4くらい）だと時速30kmまでゆるやかに加速してそこで止まる。上に滑らせる（深く踏む）ほど 40・50・60km/h と目標の速さが上がる。
   ブレーキ：押しただけ（0.25くらい）だとゆるやかに減速。深く踏むほど強く、いっぱいで急ブレーキ。 */
const PEDAL_A0=.4,PEDAL_B0=.25;   // スマホのペダルを押しただけのときの踏み具合
/* アクセルの踏み具合 a で、落ち着く速さ（km/h）。押しただけ＝30、いっぱい＝60（touch.js のペダルの目盛りと同じ） */
const ACC_V0=30,ACC_V1=60;
const accelTarget=a=>ACC_V0+Math.max(0,a-PEDAL_A0)/(1-PEDAL_A0)*(ACC_V1-ACC_V0);
function accelF(a,v){   // 1秒あたりに増える速さ（km/h）
  if(a<=0)return 0;
  const vt=accelTarget(a),k=2+6*a;
  return clamp((vt-v)*1.2+.6*v/30,0,k);   // 空気の抵抗の分も足して、ちょうど目標の速さで落ち着く
}
function brakeF(b){     // 1秒あたりに減る速さ（km/h）
  return b<=PEDAL_B0?b/PEDAL_B0*4.5:4.5+(b-PEDAL_B0)/(1-PEDAL_B0)*25.5;
}
let mode='sim',keys={},kb=false;
const ui={a:$('ia'),b:$('ib'),s:$('is')};
function sync(){
  ui.a.value=inp.a*100;ui.b.value=inp.b*100;ui.s.value=inp.s*100;
  $('va').textContent=Math.round(inp.a*100);$('vb').textContent=Math.round(inp.b*100);$('vs').textContent=Math.round(inp.s*100);
}
['a','b','s'].forEach(k=>ui[k].addEventListener('input',()=>{if(mode==='sim'||k!=='s'){kb=false;inp[k]=ui[k].value/100}}));
addEventListener('keydown',e=>{
  if(e.target.closest&&e.target.closest('input[type=text],textarea'))return;   // 文字を入力しているあいだ（AIへの質問・問診の自由記入）は、車を動かさない
  const k=e.key.toLowerCase();keys[k]=true;
  if(e.key.startsWith('Arrow'))e.preventDefault();
  if(!$('game').hidden&&typeof shift==='function'&&S.gear){const i=GEARS.indexOf(S.gear);if(k==='z')shift(GEARS[Math.max(0,i-1)]);if(k==='x')shift(GEARS[Math.min(3,i+1)])}
  if(!$('game').hidden){if(k==='q')$('wl').click();if(k==='e')$('wr').click();if(k==='v')$('vw').click()}
});
addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false});
function keyInput(dt){
  if(mode!=='sim')return;
  const up=keys['arrowup']||keys['w'],dn=keys['arrowdown']||keys['s'],lf=keys['arrowleft']||keys['a'],rt=keys['arrowright']||keys['d'];
  if(up||dn||lf||rt)kb=true;
  if(!kb)return;
  inp.a=clamp(inp.a+(up?1.5:-2.5)*dt,0,1);
  inp.b=clamp(inp.b+(dn?1.5:-2.5)*dt,0,1);
  if(lf)inp.s=clamp(inp.s-2.5*dt,-1,1);else if(rt)inp.s=clamp(inp.s+2.5*dt,-1,1);else inp.s*=Math.max(0,1-4*dt);
  if(!(up||dn||lf||rt)&&inp.a<.01&&inp.b<.01&&Math.abs(inp.s)<.02){inp.a=inp.b=inp.s=0;kb=false}
}
/* スマホ・タブレット（指で操作する画面）かどうか。案内の文をキーボード用と切り替えるのに使う */
const TOUCH=matchMedia('(pointer: coarse)').matches||'ontouchstart' in window;
/* 操作方法に合った案内を返す：how(キーボードのとき, 指で操作するとき, スマホを傾けるとき) */
function how(kb,tc,tl){return mode==='dev'?tl:TOUCH?tc:kb}
if(TOUCH)document.documentElement.classList.add('touch');   // スマホ用の画面配置（style.css の html.touch）
else document.querySelectorAll('.hmode [data-mode=sim]').forEach(b=>b.textContent='⌨ キーボード');
const SN0=TOUCH?'指で操作：画面のハンドルを指で回し、左右のペダルを押します。'
               :'キーボード：↑/W アクセル、↓/S ブレーキ、←→/A D ハンドル、Q/E ウインカー、Z/X シフト（P・R・N・D）。キーを離すと自動で戻ります。';
const SN_DEV='スマホを横向きにして両手で持ち、ハンドルのように回すと曲がります。親指で左右のペダルを押します。iPhone は「画面縦向きのロック」をオンにしておくと、ハンドルを大きく切っても画面が回りません。';
function setSN(t){document.querySelectorAll('.snote').forEach(e=>e.textContent=t)}   // ホームとミッション画面の両方に出す
setSN(SN0);

/* ---- スマホをハンドルにする ----
   重力の向きを「画面の面の中の角度」として読み、スタート時（または「まっすぐ」ボタン）の角度からの回転をハンドルにする。
   画面を手前に向けて、ハンドルのように右に回すと右に曲がる。 */
const WHEEL_MAX=70;          // この角度（度）回すとハンドルいっぱい。小さいほど敏感
const WHEEL_DEAD=2;          // これより小さい傾きは0（手のぶれ対策）
let motOn=false,motGot=false,gx=0,gy=0,phi0=null,phiNow=null;
function onMotion(e){
  const g=e.accelerationIncludingGravity;if(!g||g.x==null)return;
  motGot=true;gx=gx*.75+g.x*.25;gy=gy*.75+g.y*.25;      // なめらかにする
  if(Math.hypot(gx,gy)<3)return;                         // スマホが寝すぎていると角度が読めない
  phiNow=Math.atan2(gy,gx);
  if(phi0===null)phi0=phiNow;
  sideCheck();
  if(mode!=='dev')return;
  let d=wrapDeg((phiNow-phi0)*180/Math.PI);
  d=Math.abs(d)<WHEEL_DEAD?0:d-Math.sign(d)*WHEEL_DEAD;
  inp.s=clamp(d/(WHEEL_MAX-WHEEL_DEAD),-1,1);
}
/* ---- 画面の「縦向きロック」対策 ----
   iPhone で画面の向きがロックされていると、横に持っても画面は縦のまま。
   そのときはセンサーで「横に持っている」ことを見て、ゲーム画面を90°回して横向きに見せる（style.css の html.rotL / rotR）。
   上下が逆さまに見える端末では、ゲーム画面の「⇅」ボタンで入れかえる（その端末に覚えておく）。
   ハンドルを大きく切ってスマホが縦に近づいても、走っている間は縦画面に戻さない。 */
const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let side=false,sideT=-1e9,armZero=false,dir=0,rot=0,flip=localStorage.getItem('dc_flip')==='1';
function sideCheck(){
  const ax=Math.abs(gx),ay=Math.abs(gy),now=performance.now();
  if(!side&&ax>6.5&&ay<5){                            // 横に持った
    side=true;dir=(IOS?gx:-gx)>0?-1:1;                // どちら向きに倒したか（iPhone と Android でセンサーの向きが逆）
    if(armZero){armZero=false;sideT=now}
  }else if(side&&ay>9&&ax<2.5)side=false;             // ほぼまっすぐ縦に戻した
  if(now-sideT<600)wheelZero();                       // 走りはじめに横へ持ちかえたら、落ち着いた持ち方を「まっすぐ」にする
  const r=(mode!=='dev'||innerWidth>=innerHeight)?0:(dir||-1)*(flip?-1:1);   // 画面がちゃんと横なら回さない
  if(r!==rot){rot=r;const c=document.documentElement.classList;c.toggle('rotL',r<0);c.toggle('rotR',r>0)}
}
function sideArm(){armZero=!side}   // スタート時：まだ縦に持っていたら、横に持ちかえたときに「まっすぐ」を合わせる
const wrapDeg=d=>((d+540)%360)-180;
function wheelZero(){phi0=phiNow;if(mode==='dev')inp.s=0}  // 今の持ち方を「まっすぐ」にする
function setMode(m,msg){
  mode=m;document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===m));
  document.documentElement.classList.toggle('tilt',m==='dev');
  ui.s.disabled=(m==='dev');
  inp.a=inp.b=inp.s=0;
  if(m==='dev'){
    setSN(SN_DEV);phi0=null;
    const attach=()=>{if(!motOn){addEventListener('devicemotion',onMotion);motOn=true}
      setTimeout(()=>{if(!motGot&&mode==='dev')setMode('sim','この端末ではセンサーが使えません。画面のハンドルを指で回して操作してください。')},2000)};
    // iPhone は、ボタンを押したときに「動作と方向へのアクセス」の許可をもらう必要がある
    if(window.DeviceMotionEvent&&typeof DeviceMotionEvent.requestPermission==='function'){
      DeviceMotionEvent.requestPermission()
        .then(r=>{if(r==='granted')attach();else setMode('sim','センサーが許可されませんでした。使うには、Safari でページを開き直して「許可」を押してください。')})
        .catch(()=>setMode('sim','センサーを開始できませんでした。'));
    }else attach();
  }else setSN(msg||SN0);
}
/* 選んだ操作方法はその端末に覚えておく（dc_mode）。次に開いたときもその操作ではじまる */
function pickMode(m){try{localStorage.setItem('dc_mode',m)}catch(e){}setMode(m)}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>pickMode(b.dataset.mode));

/* ---- 最初の画面（スマホのときだけ） ----
   このゲームは「スマホをハンドルにする」のがメイン。初めて開いたときに、操作方法を選んでもらう。
   iPhone はボタンを押したときにしかセンサーの許可を聞けないので、ここでボタンを押してもらうのがちょうどいい。
   2回目からは出さずに、前に選んだ操作ではじめる。 */
if(TOUCH){
  const hm=document.querySelector('.hmode'),dv=hm.querySelector('[data-mode=dev]');
  hm.insertBefore(dv,hm.querySelector('[data-mode=sim]'));   // ホームの「操作」もハンドルを先に
  let saved=null;try{saved=localStorage.getItem('dc_mode')}catch(e){}
  if(saved==='dev'){
    // iPhone は許可を聞くのにボタンを押す必要があるので、最初にどこかを押したときに開始する（見た目は先にハンドルにしておく）
    if(window.DeviceMotionEvent&&typeof DeviceMotionEvent.requestPermission==='function'){
      document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode==='dev'));setSN(SN_DEV);
      const go=e=>{
        if(e.target.closest('#qz,#intro'))return;          // 問診・操作を選ぶ画面のボタンでは始めない（そちらで選び直す）
        removeEventListener('click',go,true);
        if(mode!=='dev'&&!e.target.closest('[data-mode]'))setMode('dev');
      };
      addEventListener('click',go,true);
    }else setMode('dev');
  }
}

/* 操作を選ぶ画面を出す（スマホで、まだ選んでいないときだけ）。
   初めて開いたときは、AIコーチの問診のあとに出す（plan.js が呼ぶ） */
function introOpen(){
  if(!TOUCH)return;
  let saved=null;try{saved=localStorage.getItem('dc_mode')}catch(e){}
  if(saved&&!ALWAYS_ASK)return;                      // ALWAYS_ASK（plan.js）のあいだは毎回出す
  const box=$('intro'),card=box.querySelector('.icard');
  if(!card.dataset.html)card.dataset.html=card.innerHTML;else card.innerHTML=card.dataset.html;   // 2枚目から戻す
  box.hidden=false;
  box.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{
    pickMode(b.dataset.pick);                         // iPhone のセンサーの許可は、このボタンを押したときに聞く
    if(b.dataset.pick==='dev')lockHelp(card,()=>box.hidden=true);else box.hidden=true;
  });
  box.querySelector('[data-pick='+(saved||'dev')+']').focus();
}
/* 「ハンドルで遊ぶ」を選んだら：画面の向きを固定する方法を説明する（2枚目）。
   画面が自動で回ると、ハンドルを切るたびに画面がくるくる回ってしまうため。
   固定は縦向きのままでOK。横に持つと、ゲーム画面がセンサーを見て自動で横向きに回る（rotL / rotR）。 */
function lockHelp(card,done){
  const ios='<li><b>iPhone</b><ol><li>画面の右上から下にスワイプして、コントロールセンターを開く<small>（ホームボタンのある iPhone は、画面の下から上にスワイプ）</small></li><li>🔒 鍵のマーク「画面縦向きのロック」をタップして、オンにする</li></ol></li>';
  const and='<li><b>Android</b><ol><li>画面の上から下にスワイプして、クイック設定を開く</li><li>「自動回転」をタップして、オフにする<small>（「縦向き」と出ればOK）</small></li></ol></li>';
  card.innerHTML='<h1 id="intro-h">画面の向きを<br>固定しよう</h1>'
    +'<p class="ilead">スマホを回すと画面も回ってしまうと、<br>ハンドルとして使えません。<br>始める前に、<b>画面が回らないように</b>してください。</p>'
    +'<ul class="ilock">'+(IOS?ios+and:and+ios)+'</ul>'
    +'<p class="note">縦向きのまま固定してOK。横に持つと、ゲーム画面が自動で横向きになります。<br>あとで元に戻すときは、同じところをもう一度タップ。</p>'
    +'<button class="go ibig" id="ilockok">固定できた！</button>';
  const ok=$('ilockok');ok.onclick=done;ok.focus();
}

/* スマホで画面を拡大（ピンチ・ダブルタップ）できないようにする。
   拡大したまま戻せなくなって、ペダルやハンドルにさわれなくなるのを防ぐため。
   iPhone の Safari は viewport の user-scalable=no を無視するので、ここでも止める。 */
/* ただし、もう拡大されてしまっているときは止めない（止めると、つまんで小さくすることも、2回タップで戻すこともできなくなる） */
const isZoomed=()=>!!window.visualViewport&&visualViewport.scale>1.02;
['gesturestart','gesturechange','gestureend'].forEach(t=>document.addEventListener(t,e=>{if(!isZoomed())e.preventDefault()},{passive:false}));
document.addEventListener('touchmove',e=>{if(e.touches.length>1&&!isZoomed())e.preventDefault()},{passive:false});
/* ダブルタップで拡大されるのを止める。
   iPhone の Safari は、ボタン以外（文字やカードのすき間など）をすばやく2回さわると拡大してしまう。
   2回目のタッチが 350ミリ秒以内で近い場所なら、そのタッチを取り消す。
   ボタン・入力・ゲームの操作部品は、そのまま（すばやく2回押せるように）。 */
(function(){
  let t0=0,x0=0,y0=0;
  document.addEventListener('touchend',e=>{
    if(e.touches.length||e.changedTouches.length!==1)return;
    const c=e.changedTouches[0],now=e.timeStamp;
    const quick=now-t0<350&&Math.hypot(c.clientX-x0,c.clientY-y0)<40;
    t0=now;x0=c.clientX;y0=c.clientY;
    if(quick&&!isZoomed()&&!e.target.closest('button,input,select,textarea,a,summary,label,.tc,.gear,.qo')){e.preventDefault();t0=0}
  },{passive:false});
})();
/* それでも拡大されてしまったとき（iPhone は拡大を完全には止められず、プログラムで戻せないこともある）：
   ・ゲーム画面を、今見えている範囲にぴったり合わせて縮めて表示する（html.zoomed と --zt。style.css）。
     拡大されたままでも、ゲームはふつうの大きさで見えて、そのまま遊べる
   ・指を離したら、一度だけ自動でもとの大きさに戻してみる（viewport の設定を書きなおす）
   ・「拡大をもとに戻す」ボタンを、見えている範囲の左上に出す。戻らなければ、タップで消せる */
/* ゲームを出るとき（main.js の show）に拡大されたままなら呼ぶ。もとに戻してみて、だめならページを読みなおす。
   読みなおすと拡大は消える。最初の画面（紹介・問診）は出さずに、行き先（ホーム・ミッション一覧）をそのまま開く（dc_back。plan.js・main.js） */
let leaveZoom=()=>false;
(function(){
  const vv=window.visualViewport,meta=document.querySelector('meta[name=viewport]'),btn=$('unzoom');
  if(!vv||!meta||!btn)return;
  const BASE=meta.content,zoomed=()=>vv.scale>1.02;
  /* 戻し方は端末によって効くものがちがうので、いくつかの書き方を順に試す（試すたびに元の設定に戻す） */
  const TRY=['width=device-width, initial-scale=1, viewport-fit=cover',
             'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, viewport-fit=cover',
             'width=device-width, initial-scale=1.0001, maximum-scale=1.0001, user-scalable=no, viewport-fit=cover'];
  function unzoom(k){
    k=k||0;if(!zoomed()||k>=TRY.length)return;
    meta.content=TRY[k];
    setTimeout(()=>{meta.content=BASE;place();setTimeout(()=>unzoom(k+1),150)},80);
  }
  leaveZoom=where=>{
    if(!zoomed())return false;
    unzoom();
    setTimeout(()=>{if(zoomed()){try{sessionStorage.setItem('dc_back',where)}catch(e){}location.reload()}},600);
    return true;
  };
  const MSG='🔍 拡大をもとに戻す',root=document.documentElement;
  let was=false,tried=false,tries=0,gone=false;   // was：前回の確認で拡大中だったか。tried：この拡大で自動の戻しを試したか。gone：ボタンを消したか
  function place(){
    const z=zoomed();
    if(z!==was){   // 変わったときだけ（0.5秒ごとの確認を軽くする）
      was=z;root.classList.toggle('zoomed',z);
      if(!z){btn.textContent=MSG;tries=0;tried=false;gone=false;root.style.removeProperty('--zt')}
    }
    btn.hidden=!z||gone;
    if(!z)return;
    // 今見えている範囲（左上の位置と、拡大の倍率）に合わせる。ボタンも、ゲーム画面も
    const t='translate('+vv.offsetLeft+'px,'+vv.offsetTop+'px) scale('+(1/vv.scale)+')';
    btn.style.transform=t;root.style.setProperty('--zt',t);
  }
  vv.addEventListener('resize',place);vv.addEventListener('scroll',place);
  setInterval(place,500);   // 拡大の知らせが来ない端末でも、0.5秒ごとにも確かめる
  // 指を離したら、この拡大で一度だけ自動で戻してみる（遊んでいるあいだに何度も設定を書きかえないように）
  document.addEventListener('touchend',e=>{if(!e.touches.length&&zoomed()&&!tried){tried=true;setTimeout(unzoom,120)}},{passive:true});
  btn.addEventListener('click',()=>{
    if(tries++){gone=true;place();return}   // 2回目：ボタンを消す（拡大されたままでも、ゲームはふつうに遊べる）
    unzoom();
    setTimeout(()=>{if(zoomed())btn.textContent='戻せませんでした。このままでも遊べます（タップで消す）'},900);
  });
})();
