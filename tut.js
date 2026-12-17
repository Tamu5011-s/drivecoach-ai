/* 「操作のせつめい」。
   ・初めて走るとき：操作の説明を、似たものをまとめて順に出す（アクセルとブレーキ／ハンドル／ウインカーとシフトレバー／画面の見方）。
     一度見た説明はその端末に覚えておく（dc_tut）。シフトレバーはフリー走行などで初めて出たときに説明する。
   ・上の「？」：説明の目次を出す。操作のほかに、発進・停止・曲がり方・交通ルールなども、選んで読める。
   説明している部品は光らせて、ほかは暗くする。説明のあいだは車は止まっていて、ペダルなどは試しにさわれる。 */
/* 完成するまでは、走りはじめるたびに毎回説明を出す（見たかどうかは気にしない）。
   公開して落ち着いたら false にすると、まだ見ていない説明だけ（初めてのときだけ）になる。 */
const TUT_ALWAYS=true;
let tutSeen=[];try{tutSeen=JSON.parse(localStorage.getItem('dc_tut')||'[]')}catch(e){}
const tutVis=id=>{const el=$(id);return !!el&&!el.hidden&&el.offsetParent!==null};
const tP=t=>'<p>'+t+'</p>';
/* 説明のテーマ。k：名前、t：見出し、ids：光らせる部品、b()：本文（指で操作／スマホをハンドル／キーボードで変える） */
const TUT={
  pedal:{t:'アクセルとブレーキ',ids:()=>['pb','pa'],b:kb=>kb
    ?tP('<b class="tg">↑ / W　アクセル</b>：押しているあいだ、車が進む・速くなる。')+tP('<b class="tr">↓ / S　ブレーキ</b>：押しているあいだ、ゆっくりになる・止まる。')+tP('キーを離すと、どちらも自動で戻ります。')
    :tP('<b class="tg">右のアクセル</b>：押すと車が進む。押したまま<b>上に滑らせる</b>ほど速くなる。40・50・60の目盛りにつまみを合わせると、その速さで走れる。')
     +tP('<b class="tr">左のブレーキ</b>：押すとゆっくり止まる。上に滑らせるほど強くきく。')
     +tP('指を離すと、どちらも0に戻ります。本物の車と同じで、<b>2つ同時には押さない</b>ようにしよう。')},
  wheel:{t:'ハンドル',ids:()=>mode==='dev'?['wh','zero']:['wh'],b:kb=>kb
    ?tP('<b>← → / A D</b>：押しているあいだ、その向きに曲がる。離すとまっすぐに戻ります。')
    :mode==='dev'
    ?tP('スマホを横向きに両手で持って、<b>ハンドルのように回す</b>と曲がる。画面のハンドルも一緒に回ります。')+tP('まっすぐ持っているのに曲がってしまうときは、上の<b>「⟲ まっすぐ」</b>を押すと、今の持ち方がまっすぐになります。')
    :tP('画面のハンドルを<b>指でつかんで回す</b>と曲がる。右に回すと右へ、左に回すと左へ。')+tP('指を離すと、まっすぐに戻ります。大きく回すほど、強く曲がります。')},
  signal:{t:'ウインカー',ids:kb=>kb?[]:['twl','twr'],b:kb=>(kb
    ?tP('<b class="to">Q / E　ウインカー</b>：曲がる前・車線を変える前に、曲がる方を押す。ハンドルを切って、まっすぐに戻すと自動で消えます（もう一度押しても消えます）。')
    :tP('<b class="to">◀ ▶ ウインカー</b>：曲がる前・車線を変える前に、<b>曲がる方</b>を押す。オレンジに点滅します。ハンドルを切って、まっすぐに戻すと自動で消えます（もう一度押しても消えます）。'))
    +tP('曲がる<b>少し手前</b>で出すと、まわりの車に「これから曲がります」と伝わります。ウインカーなしで曲がると減点です。')},
  gear:{t:'シフトレバー',ids:()=>['gear'],b:kb=>tP('フリー走行とAIコーチの練習で出ます。P・R・N・D の4つ。')
    +tP('<b>P</b>＝止めておく（車は動きません）<br><b>R</b>＝後ろへ（バック）<br><b>N</b>＝ニュートラル（力が伝わらない）<br><b>D</b>＝前へ走る')
    +(kb?tP('走りだすときは、<b>ブレーキ（↓）を押したまま Xキー</b>を何回か押して D まで入れよう（Zキーで P の方へ戻る）。')
        :tP('走りだすときは、<b>ブレーキを押したまま</b>、レバーのつまみを<b>下に滑らせて D</b> に入れよう。'))
    +tP('P から動かすときはブレーキが必要です。R や P に入れるのは、<b>車が止まってから</b>。')},
  screen:{t:'画面の見方',ids:()=>['spd','gt','fb','mm'],mid:true,b:()=>tP('<b>数字（km/h）</b>：今の速さ。制限速度がある道では、となりに赤い丸の標識が出ます。')
    +tP('<b>上のメッセージ</b>：AIコーチからのアドバイス。')+tP('<b>下のバー</b>：ゴールまでの進み具合と、やること。')
    +tP('<b>右上の地図</b>（フリー走行など）：道・信号の色・まわりの車・自分の位置。タップで大きくなります。')},
  buttons:{t:'上のボタン',ids:()=>['quit','vw','fin','zero','flip','help'],b:()=>tP('<b>← やめる</b>：走るのをやめて戻る。')
    +tP('<b>視点</b>：車の後ろから見るか、運転席から見るかを切りかえる'+(TOUCH?'':'（Vキー）')+'。')
    +tP('<b>🏁 診断</b>（フリー走行など）：走るのを終えて、AIコーチの診断を見る。')
    +(TOUCH?tP('<b>⟲ まっすぐ</b>（スマホをハンドルにするとき）：今の持ち方を、ハンドルまっすぐにする。')+tP('<b>⇅</b>（横向きのとき）：画面の上下が逆のときに入れかえる。'):'')
    +tP('<b>？</b>：このせつめいを見る。')},
  start:{t:'走りだし方（発進）',ids:()=>[],b:kb=>tP('① <b>ブレーキを押したまま</b>、シフトを <b>D</b> に入れる（シフトレバーがあるとき）。')
    +tP('② ブレーキを離す。D に入っていると、それだけで車はゆっくり前に進みます。')
    +tP('③ アクセルを<b>やさしく</b>押す。'+(kb?'':'いきなり上まで滑らせず、少しずつ上げよう。')+'急にふむと「急なアクセル」で減点です。')},
  stop:{t:'止まり方',ids:()=>[],b:()=>tP('① 止まりたい場所の<b>手前で</b>アクセルを離す。')
    +tP('② ブレーキを<b>早めに、やさしく</b>押す。止まる直前に少しゆるめると、なめらかに止まれます。')
    +tP('③ 止まったら、<b>ブレーキを押したまま</b>にする。坂道で離すと、車が後ろに下がってしまいます。')
    +tP('停止線があるときは、線を<b>越えない</b>手前で止めよう。')},
  turn:{t:'曲がり方（右折・左折）',ids:()=>[],b:()=>tP('① 交差点の手前で<b>減速</b>する。速いまま曲がると減点です。')
    +tP('② 曲がる方の<b>ウインカー</b>を出す。')+tP('③ ハンドルを回して曲がり、曲がりおわったらまっすぐに戻す。')
    +tP('<b>右折</b>するときは、むこうから来る車（対向車）を先に行かせよう。曲がったあとも<b>左側の車線</b>に入ります。')},
  rules:{t:'交通ルール',ids:()=>[],b:()=>tP('<b>左側通行</b>：道の左側を走る。右側を走ると逆走、<b>中央線の上</b>を走るのも減点です。')
    +tP('<b>信号</b>：赤では停止線の手前で止まる。黄色も、止まれるなら止まろう。')
    +tP('<b>「止まれ」の標識</b>：停止線の手前で、いったん完全に止まる。')
    +tP('<b>制限速度</b>：標識の数字より速く走らない。')
    +tP('<b>車間距離</b>：前の車に近づきすぎない。まわりの車やガードレールにぶつからないように。')},
  hill:{t:'坂道と駐車',ids:()=>[],b:()=>tP('<b>坂道</b>：フリー走行で、街の東にくねくね山道があります。上り坂は止まると後ろに下がるので、<b>止まるときはブレーキを押したまま</b>。カーブの手前で減速しよう。')
    +tP('<b>駐車</b>：<b>緑の枠（四角）</b>の中に、まっすぐ止める。ゆっくり入って、枠の中で止まったら成功。')
    +tP('後ろに下がるときは、止まってから <b>R</b> に入れて、後ろをよく見てゆっくり。')},
  score:{t:'点数とAIコーチの診断',ids:()=>[],b:()=>tP('<b>ミッション</b>：ゴールできると★1〜3。なめらかに走るほど★が増えて、★の数×10コインもらえます。')
    +tP('<b>フリー走行・AIコーチの練習</b>：終わると100点満点で診断。ぶつかる・信号無視・逆走・スピードオーバー・ウインカーなし・急ブレーキなどで減点されます。')
    +tP('診断で出た苦手は、AIコーチが覚えて、次の練習メニューに入れてくれます。コインはガレージで新しい車に使えます。')}
};
const TUT_ORDER=['pedal','wheel','signal','gear','screen','buttons','start','stop','turn','rules','hill','score'];
/* 初めて走るとき：まだ見ていない操作の説明（似たものは1枚にまとめる） */
function tutFirst(){
  const want=k=>TUT_ALWAYS||!tutSeen.includes(k),st=[];
  ['pedal','wheel'].forEach(k=>{if(want(k))st.push([k])});
  const g=[].concat(want('signal')?['signal']:[],tutVis('gear')&&want('gear')?['gear']:[]);if(g.length)st.push(g);   // ウインカーとシフトレバーは1枚に
  if(want('screen'))st.push(['screen']);
  return st;
}
let tutClose=null;   // 説明を出しているあいだだけ入る（「やめる」で閉じるため。main.js）
/* 説明を出す。menu=true：目次から選ぶ（？ボタン）。なし：初めて走るときの説明（main.js の begin） */
function tutOpen(menu){
  const st=menu?[]:tutFirst();if(!menu&&!st.length)return;
  const box=$('tut'),wasRun=S.run,kb=!TOUCH;let i=0,lit=[],cur=null;
  S.run=false;box.hidden=false;
  function light(ids){
    lit.forEach(el=>el.classList.remove('tut-hi'));
    lit=ids.map(id=>{const el=$(id);return el&&(id==='spd'||id==='gt')?el.parentElement:el}).filter(el=>el&&!el.hidden&&el.offsetParent!==null);
    lit.forEach(el=>el.classList.add('tut-hi'));
  }
  function card(cls,h){box.innerHTML='<div class="tut-card '+cls+'" role="dialog" aria-modal="true" aria-labelledby="tut-h">'+h+'</div>'}
  /* 説明の1枚。ks：まとめて説明するテーマ。top：左上の文字。back・next：下のボタン */
  function page(ks,top,back,next,nextLabel){
    const T=ks.map(k=>TUT[k]);
    card(T.some(x=>x.mid)?'tut-mid':'','<div class="tut-top"><span class="tut-n">'+top+'</span><button class="tut-skip">'+(menu?'とじる ✕':'スキップ ✕')+'</button></div>'
      +'<h2 id="tut-h">'+T.map(x=>x.t).join('と')+'</h2>'+T.map((x,j)=>(T.length>1?'<h3>'+x.t+'</h3>':'')+x.b(kb)).join('')
      +'<div class="tut-row">'+(back?'<button class="sub tut-back">'+back[0]+'</button>':'')+'<button class="go tut-go">'+nextLabel+'</button></div>');
    light([].concat(...T.map(x=>x.ids(kb))));
    box.querySelector('.tut-go').onclick=next;
    if(back)box.querySelector('.tut-back').onclick=back[1];
    box.querySelector('.tut-skip').onclick=()=>close();
    box.querySelector('.tut-go').focus({preventScroll:true});
  }
  /* 初めて走るときの順番 */
  function first(){
    const last=i===st.length-1;
    page(st[i],(i+1)+' / '+st.length,i?['← もどる',()=>{i--;first()}]:null,()=>{if(last)close();else{i++;first()}},last?'走ってみる！':'つぎへ →');
  }
  /* 目次（？ボタン） */
  function list(){
    light([]);cur=null;
    card('tut-full','<div class="tut-top"><span class="tut-n">操作のせつめい</span><button class="tut-skip">とじる ✕</button></div>'
      +'<h2 id="tut-h">知りたいことを選んでね</h2><ol class="tut-list">'
      +TUT_ORDER.map((k,j)=>'<li><button data-k="'+k+'"><b>'+(j+1)+'</b>'+TUT[k].t+'<span aria-hidden="true">›</span></button></li>').join('')+'</ol>');
    box.querySelectorAll('.tut-list button').forEach(b=>b.onclick=()=>topic(b.dataset.k));
    box.querySelector('.tut-skip').onclick=()=>close();
    const f=box.querySelector('.tut-list button');if(f)f.focus({preventScroll:true});
  }
  function topic(k){
    cur=k;const j=TUT_ORDER.indexOf(k),nx=TUT_ORDER[j+1];
    page([k],(j+1)+' / '+TUT_ORDER.length,['← 目次',list],nx?()=>topic(nx):close,nx?'つぎ：'+TUT[nx].t+' →':'とじる');
  }
  function close(quit){   // quit=true：「やめる」でゲームを出たとき（見たことにせず、車も動かさない）
    tutClose=null;
    if(!quit&&!menu){
      st.forEach(s=>s.forEach(k=>{if(!tutSeen.includes(k))tutSeen.push(k)}));
      try{localStorage.setItem('dc_tut',JSON.stringify(tutSeen))}catch(e){}
    }
    light([]);box.hidden=true;box.innerHTML='';
    if(!quit&&wasRun&&$('res').hidden)S.run=true;
  }
  tutClose=close;
  if(menu)list();else first();
}
$('help').onclick=()=>{if($('tut').hidden)tutOpen(true)};
