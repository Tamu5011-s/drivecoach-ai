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
const SN0='キーボード：↑/W アクセル、↓/S ブレーキ、←→/A D ハンドル、Q/E ウインカー。キーを離すと自動で戻ります。';
$('sn').textContent=SN0;
function setMode(m){
  mode=m;$('m1').setAttribute('aria-pressed',m==='sim');$('m2').setAttribute('aria-pressed',m==='dev');
  ['a','b','s'].forEach(k=>ui[k].disabled=(m==='dev'));
  if(m==='dev'){
    $('sn').textContent='スマホを左右に傾けるとハンドル、前に倒すとアクセル、手前に倒すとブレーキです。';
    let got=false;
    const on=ev=>{if(ev.gamma==null)return;got=true;inp.s=clamp(ev.gamma/30,-1,1);const p=((ev.beta||0)-50)/25;inp.a=clamp(p,0,1);inp.b=clamp(-p,0,1)};
    const attach=()=>{addEventListener('deviceorientation',on);setTimeout(()=>{if(!got&&mode==='dev')$('sn').textContent='この端末ではセンサーが使えません。疑似センサーに切り替えてください。'},2000)};
    if(window.DeviceOrientationEvent&&typeof DeviceOrientationEvent.requestPermission==='function'){
      DeviceOrientationEvent.requestPermission().then(r=>{if(r==='granted')attach();else $('sn').textContent='センサーの許可が必要です。'}).catch(()=>{$('sn').textContent='センサーを開始できませんでした。'});
    }else attach();
  }else{$('sn').textContent=SN0;inp.a=inp.b=inp.s=0}
}
$('m1').onclick=()=>setMode('sim');$('m2').onclick=()=>setMode('dev');
