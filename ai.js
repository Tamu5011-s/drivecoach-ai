/* 本物のAI（Claude）を使うところは、このファイルだけ。ほかは全部、計算とルールで動いている。
   ・結果のコメント：AIコーチの練習が終わったら、点数を見てひとことコメントを書く（aiComment）
   ・AIへの質問：結果を見ながら、運転のことを質問できる。1回の練習につき AI_ASK_MAX 問まで（aiQA）
   ・問診の自由記入：不安を自由に書くと、どの苦手に当たるかをAIが判断して、練習メニューに入れる（aiFear。plan.js が使う）
   ・成長のふり返り：何回分かの点数を読んで、成長をふり返る（aiReview。ホームのカードから）
   AIには、中継サーバー（ai-worker フォルダ。Cloudflare Worker）を通して聞く。
   APIキーは中継サーバーにだけあって、このゲームには入っていない。送るのは点数・回数と、本人が書いた短い文だけ（名前などは送らない）。
   AI_URL が空のときは、AI_DEMO が true ならデモの返事（ルールで作った文、「デモ」の印つき）を出す。false ならAIの欄を出さない。
   本物につないだあと、つながらないときは、その欄を消す（ほかはいつもどおり動く）。
   中継サーバーを作ったら、そのURL（https://〜.workers.dev。最後の / はなし）をここに書く。 */
const AI_URL='';
/* デモ：中継サーバーがない（AI_URL が空の）あいだも、AIの欄を出して、ルールで作った「デモの返事」を返す（発表で見せる用）。
   本物のAIではないので、欄に「デモ」の印を出す。本物につないだら、この印は自動で消える。出したくないときは false */
const AI_DEMO=true;
const aiOn=()=>!!AI_URL||AI_DEMO;
const aiTag=()=>AI_URL?'':'<small class="aidemo" title="中継サーバーにつなぐまでは、ルールで作ったデモの返事です">デモ</small>';
const AI_WAIT=15000;   // これ以上待っても返ってこなければ、あきらめる（ミリ秒）
const AI_ASK_MAX=3;    // 1回の練習で、AIに質問できる数
const AI_ASK_LEN=60;   // 質問の長さ（文字）
const AI_MEMO_LEN=100; // 問診の自由記入の長さ（文字）

/* 中継サーバーの窓口（/comment・/ask・/fear・/review）に送って、答え（JSON）を受け取る。だめなら null */
function aiPost(path,body,wait){
  if(!AI_URL)return AI_DEMO?aiDemo(path,body):Promise.resolve(null);   // 中継サーバーがないときは、デモの返事（下の aiDemo）
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),wait||AI_WAIT);
  return fetch(AI_URL+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:ac.signal})
    .then(r=>r.ok?r.json():null).catch(()=>null).finally(()=>clearTimeout(tm));
}
/* 今回の結果を、中継サーバーに送る形にする（点数と回数だけ） */
function aiScoreBody(){
  const W=S.W,F=S.F,{E,ty}=W.ai,g={};E.g.forEach(x=>g[x.k]=x.s);
  return{ty:ty.k,g,focus:W.focus,done:!!W.done,sec:Math.round(S.total),
    c:{harsh:F.harsh,sigRun:F.sigRun||0,stopRun:F.stopRun||0,hits:F.hits,noSig:F.noSig,fastTurn:F.fastTurn,turns:F.turns,
       overSec:Math.round(F.spd),wrongSec:Math.round(F.wrong),tailSec:Math.round(F.tail)}};
}
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---- 結果画面：AIのコメントと、AIへの質問の欄（coach.js の weakReport が呼ぶ） ---- */
function aiResultHTML(){
  if(!aiOn())return '';
  return '<div class="aic" id="aic" aria-live="polite"><b>🤖 AIコーチのコメント'+aiTag()+'</b><p class="aic-t">コメントを書いています<span class="qdot3"><i>.</i><i>.</i><i>.</i></span></p></div>'
    +'<div class="aiq" id="aiq"><b>💬 AIコーチに質問する'+aiTag()+'</b><div class="aiq-log" aria-live="polite"></div>'
    +'<form class="aiq-f"><input type="text" maxlength="'+AI_ASK_LEN+'" placeholder="例：急ブレーキにならないコツは？" aria-label="AIコーチへの質問" enterkeyhint="send">'
    +'<button class="go" type="submit">送る</button></form><small class="aiq-n"></small></div>';
}
/* 結果が出たら呼ぶ（main.js の finish） */
function aiAfterResult(){if(!aiOn()||!S.W||!S.W.ai)return;aiComment();aiQA()}
function aiComment(){
  const box=$('aic');if(!box)return;
  aiPost('/comment',aiScoreBody()).then(j=>{
    const t=box.querySelector('.aic-t');
    if(j&&typeof j.comment==='string'&&j.comment&&t)t.textContent=j.comment;else box.hidden=true;   // うまくいかなければ、欄ごと消す
  });
}
function aiQA(){
  const box=$('aiq');if(!box)return;
  const log=box.querySelector('.aiq-log'),f=box.querySelector('form'),inp=f.querySelector('input'),btn=f.querySelector('button'),n=box.querySelector('.aiq-n');
  const past=[];let left=AI_ASK_MAX;
  const note=()=>{n.textContent=left?'あと '+left+' 問 聞けます（運転のことだけ）':'質問はここまで。次の練習のあとで、また聞いてね';if(!left){inp.disabled=true;btn.disabled=true}};
  note();
  f.onsubmit=e=>{
    e.preventDefault();
    const q=inp.value.trim().slice(0,AI_ASK_LEN);if(!q||!left)return;
    left--;inp.value='';inp.disabled=true;btn.disabled=true;
    log.insertAdjacentHTML('beforeend','<p class="aiq-q">'+esc(q)+'</p><p class="aiq-a">考えています<span class="qdot3"><i>.</i><i>.</i><i>.</i></span></p>');
    const a=log.lastElementChild;
    aiPost('/ask',Object.assign(aiScoreBody(),{q,past:past.slice(-2)})).then(j=>{
      if(j&&typeof j.answer==='string'&&j.answer){a.textContent=j.answer;past.push({q,a:j.answer})}
      else{a.textContent='ごめんね、いまは答えられませんでした。';left++}   // 答えられなかった分は、数に入れない
      inp.disabled=false;btn.disabled=false;note();
    });
  };
}

/* ---- 成長のふり返り：AIコーチの練習の点数を、毎回記録しておく（dc_hist。新しい20回分） ---- */
let aiHist=[];try{const o=JSON.parse(localStorage.getItem('dc_hist')||'[]');if(Array.isArray(o))aiHist=o}catch(e){}
function aiHistAdd(E,ty){
  if(S.total<30)return;   // 30秒未満は少なすぎるので記録しない
  const g={};E.g.forEach(x=>g[x.k]=x.s);
  aiHist.push({day:new Date().toLocaleDateString('sv'),g,ty:ty.k});aiHist=aiHist.slice(-20);
  try{localStorage.setItem('dc_hist',JSON.stringify(aiHist))}catch(e){}
}
const AI_REVIEW_MIN=3;   // ふり返りのボタンを出すのに必要な記録の数
/* ホームのカード（plan.js の weakHome）に出すふり返りの欄 */
function aiReviewHTML(){
  if(!aiOn()||aiHist.length<AI_REVIEW_MIN)return '';
  return '<div class="air" id="air"><button class="sub" id="airgo">📈 AIコーチに成長をふり返ってもらう（'+aiHist.length+'回分）'+aiTag()+'</button><p class="air-t" hidden></p></div>';
}
function aiReviewBind(){
  const b=$('airgo');if(!b)return;
  const t=$('air').querySelector('.air-t');
  // 同じ記録で前にふり返ったことがあれば、その文を出す（何度もAIに聞かない）
  let c=null;try{c=JSON.parse(localStorage.getItem('dc_review')||'null')}catch(e){}
  const show=s=>{t.textContent=s;t.hidden=false;b.hidden=true};
  if(c&&c.n===aiHist.length&&c.text){show(c.text);return}
  b.onclick=()=>{
    b.disabled=true;b.textContent='ふり返っています…';
    aiPost('/review',{hist:aiHist.slice(-8).map(r=>({day:r.day,g:r.g,ty:r.ty}))}).then(j=>{
      if(j&&typeof j.review==='string'&&j.review){show(j.review);try{localStorage.setItem('dc_review',JSON.stringify({n:aiHist.length,text:j.review}))}catch(e){}}
      else{b.disabled=false;b.textContent='📈 うまくいきませんでした。もう一度ためす'}
    });
  };
}

/* ---- 問診の自由記入：書いた不安を読んで、どの苦手に当たるかをAIが判断する（plan.js の analyze が呼ぶ）
   答え：{fears:['turn',...], reply:'気持ちを受けとめる一言'}。だめなら null ---- */
function aiFear(text){
  text=String(text||'').trim().slice(0,AI_MEMO_LEN);
  if(!aiOn()||!text)return Promise.resolve(null);
  return aiPost('/fear',{text},8000).then(j=>j&&Array.isArray(j.fears)?{fears:j.fears.filter(k=>k in FEAR),reply:typeof j.reply==='string'?j.reply:''}:null);
}

/* ---- デモの返事（AI_DEMO。中継サーバーがないあいだだけ使う） ----
   本物のAIではなく、点数とキーワードからルールで文を組み立てる。少し待ってから返して、考えているように見せる。 */
const AI_GN={handle:'ハンドルさばき',speed:'スピード感',pedal:'ペダルさばき',turn:'曲がり方',rules:'交通ルール',safe:'車間・安全'};
function aiDemo(path,b){
  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const E=S.W&&S.W.ai?S.W.ai.E:null,gs=E?E.g.filter(x=>x.s!==null).sort((a,b)=>b.s-a.s):[];
  const best=gs[0],worst=gs[gs.length-1];
  let out=null;
  if(path==='/comment'&&best){
    out={comment:best.n+'は'+best.s+'点。'+best.good+'ね、すばらしいです！'
      +(worst&&worst!==best&&worst.s<85?'いちばん伸びしろがあるのは'+worst.n+'（'+worst.s+'点）。次の練習では「'+worst.tip+'」を意識してみてください。':'どのジャンルも安定しているので、次はちがうルートにも挑戦してみよう。')
      +pick(['この調子で、少しずつ慣れていきましょう！','続けるほど、運転はもっと楽になりますよ。','次の練習も楽しみにしています！'])};
  }
  if(path==='/ask'){
    const q=String(b.q||'');
    const A=[
      [/ブレーキ|止ま|停止/,'ブレーキは、最初にじわっと踏んで、止まる直前に少しだけゆるめると、カックンとならずに止まれます。止まる場所の手前から、早めに準備するのがコツです。'],
      [/アクセル|発進|加速/,'アクセルは「じわっと」踏み始めるのがコツです。いきなり深く踏むと急発進になるので、スピードの数字を見ながら少しずつ足そう。'],
      [/右折|左折|曲が|交差点/,'曲がるときは「減速 → ウインカー → ハンドル」の順番です。交差点の30mくらい手前でウインカーを出して、ゆっくり曲がりましょう。'],
      [/ウインカー|方向指示/,'ウインカーは、曲がる30mくらい手前で出します。ゲームでは左右のボタン（キーボードなら Q・E）で出せますよ。'],
      [/信号|赤|黄/,'黄色の信号は「止まれ」が基本です。信号が見えたら早めにアクセルを離しておくと、あわてずに止まれます。'],
      [/スピード|速度|速|遅/,'制限速度の標識と、スピードの数字をときどき見くらべよう。まっすぐな道では、制限速度の少し下くらいがちょうどいいです。'],
      [/車間|前の車|距離|ぶつ/,'前の車とは、車2〜3台分あけるのが目安です。近づいてきたら、アクセルを離すだけでも距離がとれます。'],
      [/ハンドル|車線|ふらつ|はみ出|カーブ/,'ハンドルは小さく、少しずつ動かすのがコツです。目線を近くではなく、少し先に向けると、まっすぐ走りやすくなります。'],
      [/駐車|バック|車庫/,'駐車は、とにかくゆっくりが大事です。ブレーキで速さを調整しながら、少しずつハンドルを切ってみよう。'],
      [/坂|山/,'上り坂の発進では、ブレーキから足を離したら、すぐにアクセルを少し踏むと、後ろに下がりにくくなります。'],
      [/こわ|怖|不安|緊張/,'こわいと感じるのは、安全に気をつけている証拠です。まずはゆっくり走って、できたことを1つずつ増やしていきましょう。']
    ];
    const hit=A.find(a=>a[0].test(q));
    out={answer:hit?hit[1]:/運転|車|練習|コツ|点|苦手|どう/.test(q)&&worst?'今回は'+worst.n+'がいちばん伸びしろがありそうです。'+worst.tip+'。そこを意識するだけで、点数はぐっと上がりますよ。':'ごめんね、運転のことだけ答えられるよ。'};
  }
  if(path==='/fear'){
    const t=String(b.text||''),M=[
      ['turn',/右折|左折|曲が|交差点|対向/],['pedal',/発進|止ま|ブレーキ|アクセル|坂|エンスト/],['speed',/スピード|速|高速|合流|遅/],
      ['lane',/車線|カーブ|はみ出|ふらつ|雨|夜|細い|狭/],['dist',/車間|前の車|後ろ|まわり|歩行者|自転車|バイク|ぶつ|事故/],['park',/駐車|バック|車庫|停め/]];
    const f=M.filter(m=>m[1].test(t)).map(m=>m[0]).slice(0,3);
    out={fears:f,reply:f.length?'書いてくれてありがとう。「'+FEAR[f[0]].replace(/（.*?）/,'')+'」から、いっしょに練習していこう。':'運転で不安なことがあれば、また教えてね。'};
  }
  if(path==='/review'){
    const h=b.hist||[],a=h[0],z=h[h.length-1];
    if(a&&z){
      const d=Object.keys(AI_GN).filter(k=>a.g[k]!=null&&z.g[k]!=null).map(k=>[k,z.g[k]-a.g[k]]).sort((x,y)=>y[1]-x[1]);
      const up=d[0],low=Object.keys(AI_GN).filter(k=>z.g[k]!=null&&!(up&&up[1]>0&&k===up[0])).sort((x,y)=>z.g[x]-z.g[y])[0];
      out={review:'これまで'+h.length+'回の練習、おつかれさまでした。'
        +(up&&up[1]>0?'いちばん伸びたのは'+AI_GN[up[0]]+'で、'+a.g[up[0]]+'点から'+z.g[up[0]]+'点に上がりました。':'点数はまだ大きくは変わっていませんが、続けることで少しずつ慣れていきます。')
        +(low?'次は'+AI_GN[low]+'（いま'+z.g[low]+'点）を意識してみよう。':'')+'このペースで続ければ、きっと自信がついてきますよ！'};
    }
  }
  return new Promise(r=>setTimeout(()=>r(out),900+Math.random()*700));
}
