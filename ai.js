/* 本物のAI（Claude）を使うところは、このファイルだけ。ほかは全部、計算とルールで動いている。
   ・結果のコメント：AIコーチの練習が終わったら、点数を見てひとことコメントを書く（aiComment）
   ・AIへの質問：結果を見ながら、運転のことを質問できる。1回の練習につき AI_ASK_MAX 問まで（aiQA）
   ・問診の自由記入：不安を自由に書くと、どの苦手に当たるかをAIが判断して、練習メニューに入れる（aiFear。plan.js が使う）
   ・成長のふり返り：何回分かの点数を読んで、成長をふり返る（aiReview。ホームのカードから）
   AIには、中継サーバー（ai-worker フォルダ。Cloudflare Worker）を通して聞く。
   APIキーは中継サーバーにだけあって、このゲームには入っていない。送るのは点数・回数と、本人が書いた短い文だけ（名前などは送らない）。
   AI_URL が空のとき・つながらないときは、AIの欄やボタンを出さない（ほかはいつもどおり動く）。
   中継サーバーを作ったら、そのURL（https://〜.workers.dev。最後の / はなし）をここに書く。 */
const AI_URL='';
const AI_WAIT=15000;   // これ以上待っても返ってこなければ、あきらめる（ミリ秒）
const AI_ASK_MAX=3;    // 1回の練習で、AIに質問できる数
const AI_ASK_LEN=60;   // 質問の長さ（文字）
const AI_MEMO_LEN=100; // 問診の自由記入の長さ（文字）

/* 中継サーバーの窓口（/comment・/ask・/fear・/review）に送って、答え（JSON）を受け取る。だめなら null */
function aiPost(path,body,wait){
  if(!AI_URL)return Promise.resolve(null);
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
  if(!AI_URL)return '';
  return '<div class="aic" id="aic" aria-live="polite"><b>🤖 AIコーチのコメント</b><p class="aic-t">コメントを書いています<span class="qdot3"><i>.</i><i>.</i><i>.</i></span></p></div>'
    +'<div class="aiq" id="aiq"><b>💬 AIコーチに質問する</b><div class="aiq-log" aria-live="polite"></div>'
    +'<form class="aiq-f"><input type="text" maxlength="'+AI_ASK_LEN+'" placeholder="例：急ブレーキにならないコツは？" aria-label="AIコーチへの質問" enterkeyhint="send">'
    +'<button class="go" type="submit">送る</button></form><small class="aiq-n"></small></div>';
}
/* 結果が出たら呼ぶ（main.js の finish） */
function aiAfterResult(){if(!AI_URL||!S.W||!S.W.ai)return;aiComment();aiQA()}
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
  if(!AI_URL||aiHist.length<AI_REVIEW_MIN)return '';
  return '<div class="air" id="air"><button class="sub" id="airgo">📈 AIコーチに成長をふり返ってもらう（'+aiHist.length+'回分）</button><p class="air-t" hidden></p></div>';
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
  if(!AI_URL||!text)return Promise.resolve(null);
  return aiPost('/fear',{text},8000).then(j=>j&&Array.isArray(j.fears)?{fears:j.fears.filter(k=>k in FEAR),reply:typeof j.reply==='string'?j.reply:''}:null);
}
