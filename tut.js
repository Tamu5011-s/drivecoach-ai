/* 初めて走るときの「操作のせつめい」。
   似た操作はまとめて1枚で説明する（アクセルとブレーキ／ハンドル／ウインカーとシフトレバー／画面の見方）。
   説明している部品は光らせて、ほかは暗くする。説明のあいだは車は止まっていて、ペダルなどは試しにさわれる。
   一度見た説明はその端末に覚えておく（dc_tut）。シフトレバーはフリー走行などで初めて出たときに説明する。
   上の「？」ボタンで、いつでも全部見なおせる。 */
let tutSeen=[];try{tutSeen=JSON.parse(localStorage.getItem('dc_tut')||'[]')}catch(e){}
const tutVis=id=>{const el=$(id);return !!el&&!el.hidden&&el.offsetParent!==null};
/* 説明の1枚ずつ。ids：光らせる部品。t：見出し。b：本文（指で操作／スマホをハンドル／キーボードで変える） */
function tutSteps(all){
  const dev=mode==='dev',kb=!TOUCH,gear=tutVis('gear');
  const want=k=>all||!tutSeen.includes(k);
  const st=[];
  if(want('pedal'))st.push({k:['pedal'],ids:['pb','pa'],t:'アクセルとブレーキ',
    b:kb?'<p><b class="tg">↑ / W　アクセル</b>：押しているあいだ、車が進む・速くなる。</p><p><b class="tr">↓ / S　ブレーキ</b>：押しているあいだ、ゆっくりになる・止まる。</p><p>キーを離すと、どちらも自動で戻ります。</p>'
      :'<p><b class="tg">右のアクセル</b>：押すと車が進む。押したまま<b>上に滑らせる</b>ほど速くなる。40・50・60の目盛りにつまみを合わせると、その速さで走れる。</p>'
      +'<p><b class="tr">左のブレーキ</b>：押すとゆっくり止まる。上に滑らせるほど強くきく。</p><p>指を離すと、どちらも0に戻ります。本物の車と同じで、<b>2つ同時には押さない</b>ようにしよう。</p>'});
  if(want('wheel'))st.push({k:['wheel'],ids:dev?['wh','zero']:['wh'],t:'ハンドル',
    b:kb?'<p><b>← → / A D</b>：押しているあいだ、その向きに曲がる。離すとまっすぐに戻ります。</p>'
      :dev?'<p>スマホを横向きに両手で持って、<b>ハンドルのように回す</b>と曲がる。画面のハンドルも一緒に回ります。</p><p>まっすぐ持っているのに曲がってしまうときは、上の<b>「⟲ まっすぐ」</b>を押すと、今の持ち方がまっすぐになります。</p>'
      :'<p>画面のハンドルを<b>指でつかんで回す</b>と曲がる。右に回すと右へ、左に回すと左へ。</p><p>指を離すと、まっすぐに戻ります。大きく回すほど、強く曲がります。</p>'});
  const sig=want('signal'),gr=gear&&want('gear');
  if(sig||gr){
    let b='';
    if(sig)b+=kb?'<p><b class="to">Q / E　ウインカー</b>：曲がる前・車線を変える前に、曲がる方を押す。もう一度押すと消えます。</p>'
      :'<p><b class="to">◀ ▶ ウインカー</b>：曲がる前・車線を変える前に、<b>曲がる方</b>を押す。オレンジに点滅します。もう一度押すと消えます。</p>';
    if(gr)b+='<p><b>シフトレバー</b>（P・R・N・D）：P＝止めておく、R＝後ろへ、N＝ニュートラル、D＝前へ。</p>'
      +(kb?'<p>走りだすときは、<b>ブレーキ（↓）を押したまま Xキー</b>を何回か押して D まで入れよう（Zキーで P の方へ戻る）。</p>'
          :'<p>走りだすときは、<b>ブレーキを押したまま</b>、レバーのつまみを<b>下に滑らせて D</b> に入れよう。</p>');
    st.push({k:(sig?['signal']:[]).concat(gr?['gear']:[]),ids:(sig&&!kb?['twl','twr']:[]).concat(gr?['gear']:[]),t:sig&&gr?'ウインカーとシフトレバー':sig?'ウインカー':'シフトレバー',b});
  }
  if(want('screen'))st.push({k:['screen'],ids:['spd','gt','fb','mm'],t:'画面の見方',
    b:'<p><b>数字（km/h）</b>：今の速さ。制限速度があるところでは、となりに出ます。</p><p><b>上のメッセージ</b>：AIコーチからのアドバイス。</p><p><b>下のバー</b>：ゴールまでの進み具合と、やること。</p>'
      +'<p>上の<b>「？」</b>を押すと、このせつめいをいつでも見なおせます。</p>'});
  return st;
}
/* 走りはじめるときに呼ぶ（main.js の begin）。all=true で全部見せる（？ボタン） */
let tutClose=null;   // 説明を出しているあいだだけ入る（「やめる」で閉じるため。main.js）
function tutOpen(all){
  const st=tutSteps(all);if(!st.length)return;
  const box=$('tut'),wasRun=S.run;let i=0,lit=[];
  S.run=false;box.hidden=false;
  function light(ids){
    lit.forEach(el=>el.classList.remove('tut-hi'));
    lit=ids.map(id=>{const el=$(id);return id==='spd'||id==='gt'?el.parentElement:el}).filter(el=>el&&!el.hidden&&el.offsetParent!==null);
    lit.forEach(el=>el.classList.add('tut-hi'));
  }
  function draw(){
    const s=st[i],last=i===st.length-1;
    box.innerHTML='<div class="tut-card'+(s.ids.includes('fb')?' tut-mid':'')+'" role="dialog" aria-modal="true" aria-labelledby="tut-h">'
      +'<div class="tut-top"><span class="tut-n">'+(i+1)+' / '+st.length+'</span><button class="tut-skip">スキップ ✕</button></div>'
      +'<h2 id="tut-h">'+s.t+'</h2>'+s.b
      +'<div class="tut-row">'+(i?'<button class="sub tut-back">← もどる</button>':'')+'<button class="go tut-go">'+(last?'走ってみる！':'つぎへ →')+'</button></div></div>';
    light(s.ids);
    box.querySelector('.tut-go').onclick=()=>{if(last)close();else{i++;draw()}};
    const bk=box.querySelector('.tut-back');if(bk)bk.onclick=()=>{i--;draw()};
    box.querySelector('.tut-skip').onclick=()=>close();
    box.querySelector('.tut-go').focus({preventScroll:true});
  }
  function close(quit){   // quit=true：「やめる」でゲームを出たとき（見たことにせず、車も動かさない）
    tutClose=null;
    if(!quit){
      st.forEach(s=>s.k.forEach(k=>{if(!tutSeen.includes(k))tutSeen.push(k)}));
      try{localStorage.setItem('dc_tut',JSON.stringify(tutSeen))}catch(e){}
    }
    light([]);box.hidden=true;box.innerHTML='';
    if(!quit&&wasRun&&$('res').hidden)S.run=true;
  }
  tutClose=close;draw();
}
$('help').onclick=()=>{if($('tut').hidden)tutOpen(true)};
