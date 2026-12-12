/* 入力（キーボード・スライダー・スマホのセンサー）。操作の感度を変えたいときはここ。 */
const inp={a:0,b:0,s:0};
let mode='sim',keys={},kb=false;
const ui={a:$('ia'),b:$('ib'),s:$('is')};
function sync(){
  ui.a.value=inp.a*100;ui.b.value=inp.b*100;ui.s.value=inp.s*100;
  $('va').textContent=Math.round(inp.a*100);$('vb').textContent=Math.round(inp.b*100);$('vs').textContent=Math.round(inp.s*100);
}
['a','b','s'].forEach(k=>ui[k].addEventListener('input',()=>{if(mode==='sim'){kb=false;inp[k]=ui[k].value/100}}));
addEventListener('keydown',e=>{
  const k=e.key.toLowerCase();keys[k]=true;
  if(e.key.startsWith('Arrow'))e.preventDefault();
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
const SN0=TOUCH?'スライダー：アクセル・ブレーキ・ハンドルのつまみを指で動かします。ウインカーは下のボタンです。'
               :'キーボード：↑/W アクセル、↓/S ブレーキ、←→/A D ハンドル、Q/E ウインカー。キーを離すと自動で戻ります。';
function setSN(t){document.querySelectorAll('.snote').forEach(e=>e.textContent=t)}   // ホームとミッション画面の両方に出す
setSN(SN0);
let oriOn=false,oriGot=false;
function onOri(ev){
  if(mode!=='dev'||ev.gamma==null)return;oriGot=true;
  inp.s=clamp(ev.gamma/30,-1,1);const p=((ev.beta||0)-50)/25;inp.a=clamp(p,0,1);inp.b=clamp(-p,0,1);
}
function setMode(m,msg){
  mode=m;document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===m));
  ['a','b','s'].forEach(k=>ui[k].disabled=(m==='dev'));
  if(m==='dev'){
    setSN('スマホを左右に傾けるとハンドル、前に倒すとアクセル、手前に倒すとブレーキです。');
    const attach=()=>{if(!oriOn){addEventListener('deviceorientation',onOri);oriOn=true}
      setTimeout(()=>{if(!oriGot&&mode==='dev')setMode('sim','この端末ではセンサーが使えません。スライダーで操作してください。')},2000)};
    // iPhone は、ボタンを押したときに「動作と方向へのアクセス」の許可をもらう必要がある
    if(window.DeviceOrientationEvent&&typeof DeviceOrientationEvent.requestPermission==='function'){
      DeviceOrientationEvent.requestPermission()
        .then(r=>{if(r==='granted')attach();else setMode('sim','センサーが許可されませんでした。使うには、Safari でページを開き直して「許可」を押してください。')})
        .catch(()=>setMode('sim','センサーを開始できませんでした。'));
    }else attach();
  }else{setSN(msg||SN0);inp.a=inp.b=inp.s=0}
}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
