/* AIコーチの「問診」と「今日の練習メニュー」（ホーム画面のカード）。
   ・問診：はじめに4つの質問（免許・最後の運転・怖い場面・不安の大きさ）に答えてもらう（dc_prof）
   ・今日のメニュー：「本人が怖いと思っていること」と「実際の運転データ（coach.js の苦手度）」の両方から、
     今日のテーマを1つ選び、理由といっしょに3ステップの練習を組む（dc_plan。1日ごとに組み直す）
   質問や、テーマの選び方を変えたいときはここ。 */

/* ---- 問診の質問 ---- */
const FEAR={   // 怖い場面 → 練習できる項目（coach.js の WK）。park はフリー走行の山の上の駐車場で練習
  turn:'交差点で曲がる（右折・左折）',
  pedal:'発進・止まる（アクセル・ブレーキ）',
  speed:'スピードの調整',
  lane:'車線からはみ出さない・カーブ',
  dist:'前の車との距離・まわりの車',
  park:'駐車'
};
const QS=[
  {k:'lic',q:'免許を取ってから、どれくらい？',a:['運転したことがない（免許もまだ）','まだ持っていない（教習中）','1年未満','1〜3年','3年以上']},
  {k:'last',q:'最後に車を運転したのは？',skip:a=>a.lic===0,a:['1か月以内','1年以内','1年以上前','免許を取ってから、ほとんど運転していない']},
  {k:'fear',q:'運転で、怖い・不安な場面は？',sub:'いくつ選んでもOK',multi:true},
  // 自由記入：AIコーチ（ai.js）が読んで、どの苦手に当たるかを判断する。中継サーバーがないときは聞かない
  {k:'memo',q:'ほかに、運転で不安なことはある？',sub:'自由に書いてね（なくてもOK・'+AI_MEMO_LEN+'字まで）。AIが読んで、練習メニューに入れます',text:true,skip:()=>!aiOn()},
  {k:'anx',q:'運転することへの不安は、どれくらい？',a:['😣 とても不安','😟 不安','😐 少し不安','🙂 あまり不安はない','😄 平気']}
];
let prof=null;
try{const o=JSON.parse(localStorage.getItem('dc_prof')||'null');
  if(o&&Array.isArray(o.fear)){if(!o.v&&o.lic!=null){o.lic++;o.v=2}prof=o}}catch(e){}   // 1問目に「運転したことがない」を足す前の答えは、番号を1つずらす
const never=()=>prof&&prof.lic===0;                                 // 運転したことがない
const longGap=()=>prof&&(prof.lic<=1||prof.last>=2);               // 運転したことがない・教習中、または1年以上運転していない
const gapWord=()=>never()?'はじめての運転':prof.lic===1?'教習中':'久しぶりの運転';

/* 問診の画面：まん中の光る丸（AIコーチ）が質問して、まわりに答えの吹き出しがふわふわ浮かぶ。
   吹き出しを選んで「AIに伝える」で次へ。最後は「分析する」→ AIコーチが分析する演出 → メニューができる */
function quizOpen(done){
  const box=$('qz'),card=box.querySelector('.qcard'),ans=prof?{lic:prof.lic,last:prof.last,fear:prof.fear.slice(),anx:prof.anx,memo:prof.memo||''}:{fear:[],memo:''};
  let i=0;
  const orb='<div class="qorb" aria-hidden="true"><i></i><i></i>'+ICON_WHEEL+'</div>';
  const steps=()=>QS.filter(q=>!(q.skip&&q.skip(ans))),pos=()=>steps().indexOf(QS[i]);
  function draw(){
    const Q=QS[i],n=steps().length,last=i===QS.length-1;
    const opts=Q.text?[]:Q.multi?Object.keys(FEAR).map(k=>[k,FEAR[k],ans.fear.includes(k)]):Q.a.map((t,v)=>[v,t,ans[Q.k]===v]);
    let h='<div class="qtop"><button class="qback">'+(i?'← もどる':'')+'</button>'
      +'<div class="qdots" aria-label="質問 '+(pos()+1)+' / '+n+'">'+Array.from({length:n},(_,j)=>'<i class="'+(j<pos()?'on':j===pos()?'now':'')+'"></i>').join('')+'</div>'
      +'<button class="qskip">あとで ✕</button></div>'
      +'<div class="qcoach">'+orb+'<p class="qsay" id="qz-h">'+Q.q+'</p>'+(Q.sub?'<p class="qsub">'+Q.sub+'</p>':'')+'</div>'
      +(Q.text?'<div class="qtxt"><textarea maxlength="'+AI_MEMO_LEN+'" rows="3" placeholder="例：雨の日の合流がこわい／バックで駐車するとあせる" aria-label="運転で不安なこと（自由記入）">'+esc(ans.memo)+'</textarea><small class="qtxt-n"></small></div><button class="qgo"></button>':'')
      +(Q.text?'':'<div class="qbubs'+(opts.length%2?' odd':'')+'">'
      +opts.map((o,j)=>'<button class="qb" data-v="'+o[0]+'" aria-pressed="'+o[2]+'" style="--j:'+j+'"><span aria-hidden="true">✦</span>'+o[1]+'</button>').join('')
      +'</div><button class="qgo"></button>');
    card.innerHTML=h;
    const go=card.querySelector('.qgo');
    function upd(){   // 選んだ吹き出しの見た目と、下のボタンの文字・押せるかどうか
      card.querySelectorAll('.qb').forEach(b=>b.setAttribute('aria-pressed',Q.multi?ans.fear.includes(b.dataset.v):ans[Q.k]===+b.dataset.v));
      const has=Q.multi||Q.text||ans[Q.k]!=null;
      go.disabled=!has;
      go.textContent=last?'🔍 分析する':(Q.multi&&!ans.fear.length)||(Q.text&&!ans.memo.trim())?'とくにない':'AIに伝える';
      const tn=card.querySelector('.qtxt-n');if(tn)tn.textContent=ans.memo.length+' / '+AI_MEMO_LEN;
    }
    card.querySelectorAll('.qb').forEach(b=>b.onclick=()=>{
      if(Q.multi){const v=b.dataset.v,j=ans.fear.indexOf(v);if(j<0)ans.fear.push(v);else ans.fear.splice(j,1)}
      else ans[Q.k]=+b.dataset.v;
      upd();
    });
    const ta=card.querySelector('.qtxt textarea');if(ta)ta.oninput=()=>{ans.memo=ta.value;upd()};
    go.onclick=next;upd();
    card.querySelector('.qback').onclick=()=>{if(i){i--;if(QS[i].skip&&QS[i].skip(ans))i--;draw()}};
    card.querySelector('.qskip').onclick=close;
    const f=ta||card.querySelector('.qb[aria-pressed=true]')||card.querySelector('.qb');if(f)f.focus({preventScroll:true});
  }
  function next(){
    if(i<QS.length-1){i++;if(QS[i].skip&&QS[i].skip(ans)){if(QS[i].k==='last')ans.last=3;i++}draw();return}   // 運転したことがない人には「最後に運転したのは？」を聞かない
    const prev=prof;
    prof={v:2,lic:ans.lic,last:ans.last,fear:ans.fear,anx:ans.anx,memo:(ans.memo||'').trim().slice(0,AI_MEMO_LEN),at:Date.now()};
    if(prev&&prev.memo===prof.memo&&prev.aiFear){prof.aiFear=prev.aiFear;prof.aiReply=prev.aiReply}   // 自由記入が前と同じなら、AIにもう一度は聞かない
    try{localStorage.setItem('dc_prof',JSON.stringify(prof))}catch(e){}
    plan=null;try{localStorage.removeItem('dc_plan')}catch(e){}   // 答えが変わったので、メニューを組み直す
    analyze();
  }
  /* AIコーチが分析する演出 → 「メニューができました」 → 閉じる。
     自由記入があれば、そのあいだに AI（ai.js の aiFear）が読んで、当てはまる苦手を「怖い場面」に足す */
  function analyze(){
    card.innerHTML='<div class="qan">'+orb+'<p class="qsay" id="qz-h">AIコーチが分析中<span class="qdot3"><i>.</i><i>.</i><i>.</i></span></p>'
      +'<p class="qsub">あなたの答えから、今日の練習メニューを作っています</p></div>';
    card.classList.add('busy');
    const t0=Date.now();
    (prof.aiFear?Promise.resolve({fears:prof.aiFear,reply:prof.aiReply}):aiFear(prof.memo)).then(r=>{
      if(r){
        const add=r.fears.filter(k=>!prof.fear.includes(k));
        prof.fear=prof.fear.concat(add);prof.aiFear=r.fears;prof.aiReply=r.reply||'';
        try{localStorage.setItem('dc_prof',JSON.stringify(prof))}catch(e){}
      }else{delete prof.aiFear;delete prof.aiReply}
      setTimeout(()=>{   // 演出は、少なくとも1.8秒は見せる
        card.querySelector('.qsay').textContent='メニューができました！';
        card.querySelector('.qsub').textContent=r&&r.reply?'🤖 '+r.reply:'ホームのカードで、今日の練習を見てみよう';
        card.classList.add('ready');box.classList.add('ready');   // ハンドルと一緒に、背景も緑に
        setTimeout(close,r&&r.reply?3200:1200);                  // AIの一言があれば、読めるように長めに出す
      },Math.max(0,1800-(Date.now()-t0)));
    });
  }
  function close(){box.classList.add('out');setTimeout(()=>{box.hidden=true;box.classList.remove('out');card.classList.remove('busy','ready');box.classList.remove('ready');weakHome();if(done)done()},400)}
  box.hidden=false;draw();
}

/* ---- 今日のテーマを選ぶ ----
   点数 = 本人の不安（怖いと答えた項目。不安が大きいほど高い）＋ 運転データの苦手度。
   データがまだない項目は、本人の答えだけで決める。 */
function themeScores(){
  const anx=prof&&prof.anx!=null?prof.anx:2;
  return WK_KEYS.map(k=>{
    const f=prof&&prof.fear.includes(k)?.3+.1*(4-anx):0,d=weak[k]?weak[k].v:null;
    let sc=f*.8+(d===null?0:d);
    if(!f&&d===null)sc=k==='pedal'?(longGap()?.06:.03):k==='turn'?.04:0;   // 何もわからないときの基本（久しぶりなら発進・停止から）
    return {k,sc,f:f>0,d};
  }).sort((a,b)=>b.sc-a.sc);
}
const today=()=>new Date().toLocaleDateString('sv');
let plan=null;
try{const o=JSON.parse(localStorage.getItem('dc_plan')||'null');if(o&&o.day===today()&&WK[o.theme])plan=o}catch(e){}
function savePlan(){try{localStorage.setItem('dc_plan',JSON.stringify(plan))}catch(e){}}
function makePlan(){
  const s=themeScores(),t=s[0];
  const u=s[1],ok=u.d!==null&&u.d<WEAK_LINE;            // データでできている項目は、2つめのテーマにしない
  const focus=[t.k].concat(u.sc>=.3&&!ok?[u.k]:[]);
  plan={day:today(),theme:t.k,focus,done:[false,false,false]};savePlan();
}
/* 苦手克服ドライブ（coach.js）が使う：今日のテーマ */
function planFocus(){return prof&&plan?plan.focus:null}

/* ウォームアップのミッション（テーマ → MS の番号） */
function warmIdx(k){
  const m={turn:MS.findIndex(x=>x.k==='turn'),pedal:MI('start'),speed:MI('keep'),lane:MI('lane'),dist:MI('stopS')}[k];
  return m;
}
/* テーマを選んだ理由（AIコーチの言葉） */
function reason(k){
  const n='「'+WK[k].n+'」',w=weak[k],f=prof.fear.includes(k),dHi=w&&w.v>=WEAK_LINE;
  const ev=w&&w.d?'この前の運転で、'+w.d+'ありました。':w?'データでの苦手度は'+pct(w.v)+'です。':'';
  if(f&&!w)return (longGap()?gapWord()+'ですね。':'')+n+'が不安とのことなので、まずはここから。基本の練習で、ゆっくり感覚をつかもう。';
  if(f&&dHi)return '不安に感じていて、データでも苦手が出ています。'+ev+'今日はここを集中して練習しよう。';
  if(f)return n+'は不安とのことですが、データではよくできています（苦手度'+pct(w.v)+'）。自信を持って大丈夫。今日は確かめながら慣れていこう。';
  if(dHi)return '不安は少ないようですが、'+ev+'自分では気づきにくい苦手なので、今日はここを練習しよう。';
  return longGap()?gapWord()+'なので、まずは'+n+'の基本から始めよう。':'まずは基本の'+n+'から始めよう。';
}
/* 「不安」と「データ」のずれ（AIコーチが気づいたこと） */
function insights(theme){
  const r=[];
  prof.fear.forEach(k=>{if(k!==theme&&weak[k]&&weak[k].n>=2&&weak[k].v<WEAK_LINE)r.push('不安だと答えた「'+WK[k].n+'」は、データではよくできています。')});
  WK_KEYS.forEach(k=>{if(k!==theme&&!prof.fear.includes(k)&&weak[k]&&weak[k].v>=.45)r.push('「'+WK[k].n+'」は、気づきにくい苦手かもしれません。')});
  return r.slice(0,2);
}
const level=v=>v<WEAK_LINE?3:v<.5?2:1;
function trend(w){if(!w||w.p==null)return'';const d=w.p-w.v;return d>.02?'<b class="up">前回より↑</b>':d<-.02?'<b class="down">前回より↓</b>':''}

/* 今日の3ステップ */
function steps(){
  const k=plan.theme,wi=warmIdx(k),park=prof.fear.includes('park');
  return [
    {t:'ウォームアップ',d:'ミッション「'+MS[wi].n+'」',go:()=>begin(wi,true)},
    {t:'本番',d:'AIが選んだルートを走って、'+(rtGoalKind(plan.focus)==='park'?'最後は駐車場の緑の枠に駐車':'最後は駐車場に入って止まる')+'（'+plan.focus.map(x=>WK[x].n).join('・')+'をチェック）',go:()=>begin(MI('weak'))},
    park?{t:'駐車',d:'フリー走行で東の山道を登り、頂上の駐車場に止める',go:()=>begin(MI('free'))}
        :{t:'ふり返り',d:'本番の結果で、前回とくらべる',go:()=>begin(MI('weak'))}
  ];
}
/* 走り終わったときに呼ぶ：今日のステップを進めて、次のステップのボタンを返す（main.js の finish） */
function planDone(k,i){
  if(!prof||!plan)return null;
  const st=steps(),wi=warmIdx(plan.theme);
  if(k==='weak'){plan.done[1]=true;if(!prof.fear.includes('park')||(S.W&&S.W.goal==='park'&&S.W.done))plan.done[2]=true}   // 本番の最後に駐車できたら、駐車のステップもできたことにする
  else if(k==='free'&&prof.fear.includes('park')&&S.F&&S.F.parks)plan.done[2]=true;
  else if(i===wi)plan.done[0]=true;
  else return null;
  savePlan();
  const n=plan.done.indexOf(false);
  return n<0?null:{label:'次へ：'+st[n].t,go:st[n].go};
}

/* ---- ホーム画面のカード ---- */
const ICON_WHEEL='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/><path d="M3 11h6.5M14.5 11H21M12 14.4V21.5" stroke="currentColor" stroke-width="2.4"/></svg>';
function weakHome(){
  const el=$('hcoach');
  modeLabel();
  if(!prof){
    el.innerHTML='<h2 class="hc-t">あなたに合った練習を<br>AIコーチが作ります</h2>'
      +'<p class="hc-r">まず4つの質問に答えてください（30秒）。運転のブランクや、怖いと感じる場面から、今日の練習メニューを組み立てます。</p>'
      +'<button class="go hc-go" id="hcgo">質問に答える</button>';
    $('hcgo').onclick=quizOpen;return;
  }
  if(!plan)makePlan();
  const k=plan.theme,w=weak[k],st=steps(),n=plan.done.indexOf(false),ins=insights(k);
  let h='<h2 class="hc-t">今日は「'+WK[k].n+'」<br>を練習しよう</h2><p class="hc-r">'+reason(k)+'</p>';
  // 問診の自由記入を、AIコーチがどう読んだか（ai.js）
  if(prof.memo&&prof.aiFear)h+='<p class="hc-memo">📝 「'+esc(prof.memo)+'」<br><small>'+(prof.aiFear.length?'→ AIコーチが「'+prof.aiFear.map(x=>FEAR[x]).join('」「')+'」の練習に入れました':'→ AIコーチが読みました')+'</small></p>';
  if(ins.length)h+='<ul class="hc-ins">'+ins.map(t=>'<li>💡 '+t+'</li>').join('')+'</ul>';
  h+='<ol class="hc-steps">'+st.map((s,j)=>'<li class="'+(plan.done[j]?'done':j===n?'now':'')+'"><b>'+(plan.done[j]?'✓':j+1)+'</b><span>'+s.t+'<small>'+s.d+'</small></span></li>').join('')+'</ol>';
  h+=n<0?'<p class="hc-fin">🎉 今日のメニュー完了！おつかれさまでした。</p><button class="go hc-go" id="hcgo">もう一度、街で練習する</button>'
        :'<button class="go hc-go" id="hcgo">'+(plan.done.some(x=>x)?'つづける：':'練習を始める')+(plan.done.some(x=>x)?st[n].t:'')+'</button>';
  h+='<p class="hc-st">'+(w?'今の'+WK[k].n+' <span class="stars">'+stars(level(w.v))+'</span> '+trend(w):'まだ記録がありません。走ると、ここに結果が出ます')+'</p>';
  h+=aiReviewHTML();   // AIコーチの成長のふり返り（ai.js。記録が3回分たまったら）
  h+='<button class="hc-redo" id="hcredo">質問に答えなおす</button>';
  el.innerHTML=h;
  $('hcgo').onclick=n<0?()=>begin(MI('weak')):st[n].go;
  $('hcredo').onclick=quizOpen;aiReviewBind();
}
/* 「操作方法：〜」の表示を、今の操作に合わせる */
function modeLabel(){const b=document.querySelector('.hmode [aria-pressed=true]');if(b&&$('hmodecur'))$('hmodecur').textContent=b.textContent}
document.querySelectorAll('.hmode [data-mode]').forEach(b=>b.addEventListener('click',()=>setTimeout(modeLabel,0)));
document.querySelector('.hc-ico').innerHTML=ICON_WHEEL;

/* ---- 初めて開いたとき：AIコーチの紹介 → 問診 → （スマホなら）操作を選ぶ画面（input.js の introOpen） ---- */
/* 完成するまでは、開くたびに問診と操作を選ぶ画面を出す（前の答えは選んだ状態で出る）。
   公開して落ち着いたら false にすると、初めてのときだけになる。 */
const ALWAYS_ASK=true;
/* 最初の画面：AIコーチの紹介。「はじめる」でふわっと消えて、問診へ */
function welcomeOpen(done){
  const box=$('welcome');box.hidden=false;box.classList.remove('out');
  const go=$('wlgo');go.focus({preventScroll:true});
  go.onclick=()=>{box.classList.add('out');setTimeout(()=>{box.hidden=true;done()},450)};
}
/* 拡大を消すためにページを読みなおしたとき（input.js の leaveZoom）は、紹介・問診を出さずに行き先を開く */
let BACK=null;try{BACK=sessionStorage.getItem('dc_back');sessionStorage.removeItem('dc_back')}catch(e){}
if(BACK){}else if(!prof||ALWAYS_ASK)welcomeOpen(()=>quizOpen(introOpen));else introOpen();
