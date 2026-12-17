/* スマホ用の操作部品：左のブレーキペダル・右のアクセルペダル・ウインカーボタン・画面のハンドル。
   ペダルは親指で押す。押しただけだとアクセルは30km/hまで・ブレーキはゆるやか。押したまま上に滑らせるほど強くなる（離すと0に戻る）。
   アクセルには 40・50・60 の目盛りがあり、つまみの上の辺を目盛りに合わせると、その速さで落ち着く。
   ペダルの重さ（どれだけ滑らせるといっぱいになるか）を変えたいときは PEDAL_TRAVEL。 */
const PEDAL_TRAVEL=90;   // 押したところから、この長さ（px）だけ上に滑らせると、いっぱいに踏んだことになる
const PEDAL_LABEL=18;   // ペダルの上にある名前の高さ。つまみ（と60の目盛り）はその下まで
// 押しただけのときの踏み具合は input.js の PEDAL_A0（アクセル：30km/hまで）・PEDAL_B0（ブレーキ：ゆるやかに減速）

/* ---- ペダル ---- */
/* ゲーム画面の中での縦の位置（画面を90°回して表示しているときは、指の横の動きが「上下」になる） */
/* 拡大されているとき（html.zoomed）は、ゲーム画面を縮めて見せているので、指の動きを倍率の分だけ大きくして、ふだんと同じ効き方にする */
const ly=e=>{const c=document.documentElement.classList,z=c.contains('zoomed')&&window.visualViewport?visualViewport.scale:1;
  return (c.contains('rotR')?-e.clientX:c.contains('rotL')?e.clientX:e.clientY)*z};
function pedal(el,key,start){
  let id=null,y0=0;
  const fill=el.querySelector('i');
  const set=v=>{inp[key]=v;kb=false};
  el.addEventListener('pointerdown',e=>{
    e.preventDefault();id=e.pointerId;y0=ly(e);try{el.setPointerCapture(id)}catch(_){}el.classList.add('on');set(start);
  });
  el.addEventListener('pointermove',e=>{
    if(e.pointerId!==id)return;
    set(clamp(start+(y0-ly(e))/PEDAL_TRAVEL*(1-start),start,1));   // 下に滑らせても、押しただけより弱くはならない
  });
  const up=e=>{if(e.pointerId!==id)return;id=null;el.classList.remove('on');set(0)};
  el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
  const knob=el.querySelector('.knob');
  // アクセルの目盛り（40・50・60km/h）：つまみの上の辺がその線に来たとき、その速さになる
  const ticks=key==='a'?[40,50,60].map(v=>{const t=document.createElement('b');t.className='tick';t.dataset.v=v;t.setAttribute('aria-hidden','true');el.appendChild(t);return{t,u:(v-ACC_V0)/(ACC_V1-ACC_V0)}}):[];
  let H0=-1;
  return()=>{   // つまみの位置（踏むほど上へ）と、つまみの上までの塗り
    const H=el.clientHeight,kh=knob.offsetHeight,span=Math.max(0,H-kh-12-PEDAL_LABEL);   // 上の名前（アクセル・ブレーキ）の下までにする
    const u=clamp((inp[key]-start)/(1-start),0,1);   // 押しただけでは動かず、上に滑らせた分だけ上がる
    const b=Math.round(6+u*span);
    knob.style.bottom=b+'px';
    fill.style.height=inp[key]>0?(b+kh)+'px':'0';      // ゲージは、つまみのいちばん上まで
    if(H!==H0){H0=H;ticks.forEach(o=>o.t.style.bottom=Math.round(6+o.u*span+kh)+'px')}   // 画面の大きさが変わったときだけ置きなおす
    ticks.forEach(o=>o.t.classList.toggle('hit',inp[key]>0&&Math.abs(b-(6+o.u*span))<4));
  };
}
const drawPa=pedal($('pa'),'a',PEDAL_A0),drawPb=pedal($('pb'),'b',PEDAL_B0);

/* ---- ウインカー（ゲーム画面の上と同じはたらき） ----
   iPhone などは、別の指（ペダル）で画面をさわっているあいだ「クリック」が起きない。
   だから、指がふれた瞬間（pointerdown）に切りかえる。そのあとに来るクリックは、二重にならないように無視する。
   マウス・キーボードで押したときは、いつもどおりクリックで切りかえる */
[['twl','wl'],['twr','wr']].forEach(([t,w])=>{
  const b=$(t);let skip=false;
  b.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse')return;
    e.preventDefault();$(w).click();skip=true;
  });
  b.addEventListener('click',()=>{if(skip){skip=false;return}$(w).click()});
});

/* ---- 画面のハンドル（センサーを使わないとき、指で回す） ---- */
const WH=$('wh'),WH_TURN=Math.PI*.75;   // 135°回すとハンドルいっぱい
let whId=null,whA=0;
const angleAt=e=>{const r=WH.getBoundingClientRect();return Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2))};
WH.addEventListener('pointerdown',e=>{
  if(mode==='dev')return;                       // スマホをハンドルにしているときは、見るだけ
  e.preventDefault();whId=e.pointerId;whA=angleAt(e);try{WH.setPointerCapture(whId)}catch(_){}
});
WH.addEventListener('pointermove',e=>{
  if(e.pointerId!==whId)return;
  const a=angleAt(e),d=Math.atan2(Math.sin(a-whA),Math.cos(a-whA));whA=a;
  inp.s=clamp(inp.s+d/WH_TURN,-1,1);kb=false;
});
const whUp=e=>{if(e.pointerId===whId)whId=null};
WH.addEventListener('pointerup',whUp);WH.addEventListener('pointercancel',whUp);
$('zero').onclick=()=>{wheelZero();const z=$('zero');z.textContent='✓ 合わせた';setTimeout(()=>z.textContent='⟲ まっすぐ',1200)};

/* 毎フレーム：指を離したハンドルは少しずつまっすぐに戻る／見た目を更新 */
function touchTick(dt){
  if(!TOUCH)return;
  if(mode==='sim'&&whId===null&&!kb)inp.s*=Math.max(0,1-2.5*dt);
  WH.firstElementChild.style.transform='rotate('+(inp.s*135).toFixed(1)+'deg)';
  drawPa();drawPb();
}

/* 「⇅」：90°回した画面が逆さまに見えるとき、上下を入れかえる（この端末に覚えておく） */
$('flip').onclick=()=>{flip=!flip;localStorage.setItem('dc_flip',flip?'1':'');rot=0;
  document.documentElement.classList.remove('rotL','rotR');sideCheck()};
