/* スマホ用の操作部品：左のブレーキペダル・右のアクセルペダル・ウインカーボタン・画面のハンドル。
   ペダルは親指で押す。押しただけだとアクセルは40km/hまで・ブレーキはゆるやか。押したまま上に滑らせるほど強くなる（離すと0に戻る）。
   ペダルの重さ（どれだけ滑らせるといっぱいになるか）を変えたいときは PEDAL_TRAVEL。 */
const PEDAL_TRAVEL=90;   // 押したところから、この長さ（px）だけ上に滑らせると、いっぱいに踏んだことになる
// 押しただけのときの踏み具合は input.js の PEDAL_A0（アクセル：40km/hまで）・PEDAL_B0（ブレーキ：ゆるやかに減速）

/* ---- ペダル ---- */
/* ゲーム画面の中での縦の位置（画面を90°回して表示しているときは、指の横の動きが「上下」になる） */
const ly=e=>{const c=document.documentElement.classList;return c.contains('rotR')?-e.clientX:c.contains('rotL')?e.clientX:e.clientY};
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
  return()=>{   // 塗りと、つまみの位置（踏むほど上へ）
    fill.style.height=Math.round(inp[key]*100)+'%';
    const u=clamp((inp[key]-start)/(1-start),0,1);   // 押しただけでは動かず、上に滑らせた分だけ上がる
    knob.style.bottom=Math.round(6+u*Math.max(0,el.clientHeight-knob.offsetHeight-12))+'px';
  };
}
const drawPa=pedal($('pa'),'a',PEDAL_A0),drawPb=pedal($('pb'),'b',PEDAL_B0);

/* ---- ウインカー（ゲーム画面の上と同じはたらき） ---- */
$('twl').onclick=()=>$('wl').click();$('twr').onclick=()=>$('wr').click();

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
