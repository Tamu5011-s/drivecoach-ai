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
  {k:'anx',q:'運転することへの不安は、どれくらい？',a:['😣 とても不安','😟 不安','😐 少し不安','🙂 あまり不安はない','😄 平気']}
];
let prof=null;
try{const o=JSON.parse(localStorage.getItem('dc_prof')||'null');
  if(o&&Array.isArray(o.fear)){if(!o.v&&o.lic!=null){o.lic++;o.v=2}prof=o}}catch(e){}   // 1問目に「運転したことがない」を足す前の答えは、番号を1つずらす
const never=()=>prof&&prof.lic===0;                                 // 運転したことがない
const longGap=()=>prof&&(prof.lic<=1||prof.last>=2);               // 運転したことがない・教習中、または1年以上運転していない
const gapWord=()=>never()?'はじめての運転':prof.lic===1?'教習中':'久しぶりの運転';

function quizOpen(done){
  const box=$('qz'),ans=prof?{lic:prof.lic,last:prof.last,fear:prof.fear.slice(),anx:prof.anx}:{fear:[]};
  let i=0;
  function draw(){
    const Q=QS[i];
    let h='<div class="qstep">質問 '+(i+1)+' / '+QS.length+'</div><div class="qbar"><i style="width:'+(i+1)/QS.length*100+'%"></i></div>'
      +'<h2 id="qz-h">'+Q.q+'</h2>'+(Q.sub?'<p class="note">'+Q.sub+'</p>':'')+'<div class="qopts">';
    if(Q.multi){
      Object.keys(FEAR).forEach(k=>h+='<button class="sub qo" data-v="'+k+'" aria-pressed="'+ans.fear.includes(k)+'">'+FEAR[k]+'</button>');
      h+='</div><button class="go qnext">'+(ans.fear.length?'次へ':'とくにない')+'</button>';
    }else{
      Q.a.forEach((t,v)=>h+='<button class="sub qo" data-v="'+v+'" aria-pressed="'+(ans[Q.k]===v)+'">'+t+'</button>');
      h+='</div>';
    }
    h+='<button class="qback">'+(i?'← もどる':'あとで答える')+'</button>';
    box.querySelector('.qcard').innerHTML=h;
    box.querySelectorAll('.qo').forEach(b=>b.onclick=()=>{
      if(Q.multi){const v=b.dataset.v,j=ans.fear.indexOf(v);if(j<0)ans.fear.push(v);else ans.fear.splice(j,1);draw()}
      else{ans[Q.k]=+b.dataset.v;next()}
    });
    const nx=box.querySelector('.qnext');if(nx)nx.onclick=next;
    box.querySelector('.qback').onclick=()=>{if(i){i--;if(QS[i].skip&&QS[i].skip(ans))i--;draw()}else close()};
    const f=box.querySelector('[aria-pressed=true]')||box.querySelector('.qo');if(f)f.focus();
  }
  function next(){
    if(i<QS.length-1){i++;if(QS[i].skip&&QS[i].skip(ans)){ans[QS[i].k]=3;i++}draw();return}   // 運転したことがない人には「最後に運転したのは？」を聞かない
    prof={v:2,lic:ans.lic,last:ans.last,fear:ans.fear,anx:ans.anx,at:Date.now()};
    try{localStorage.setItem('dc_prof',JSON.stringify(prof))}catch(e){}
    plan=null;try{localStorage.removeItem('dc_plan')}catch(e){}   // 答えが変わったので、メニューを組み直す
    close();
  }
  function close(){box.hidden=true;weakHome();if(done)done()}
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
    {t:'ウォームアップ',d:'ミッション「'+MS[wi].n+'」',go:()=>begin(wi)},
    {t:'本番',d:'AIコーチと街を走る（'+plan.focus.map(x=>WK[x].n).join('・')+'の課題）',go:()=>begin(MI('weak'))},
    park?{t:'駐車',d:'フリー走行で東の山道を登り、頂上の駐車場に止める',go:()=>begin(MI('free'))}
        :{t:'ふり返り',d:'本番の結果で、前回とくらべる',go:()=>begin(MI('weak'))}
  ];
}
/* 走り終わったときに呼ぶ：今日のステップを進めて、次のステップのボタンを返す（main.js の finish） */
function planDone(k,i){
  if(!prof||!plan)return null;
  const st=steps(),wi=warmIdx(plan.theme);
  if(k==='weak'){plan.done[1]=true;if(!prof.fear.includes('park'))plan.done[2]=true}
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
  if(ins.length)h+='<ul class="hc-ins">'+ins.map(t=>'<li>💡 '+t+'</li>').join('')+'</ul>';
  h+='<ol class="hc-steps">'+st.map((s,j)=>'<li class="'+(plan.done[j]?'done':j===n?'now':'')+'"><b>'+(plan.done[j]?'✓':j+1)+'</b><span>'+s.t+'<small>'+s.d+'</small></span></li>').join('')+'</ol>';
  h+=n<0?'<p class="hc-fin">🎉 今日のメニュー完了！おつかれさまでした。</p><button class="go hc-go" id="hcgo">もう一度、街で練習する</button>'
        :'<button class="go hc-go" id="hcgo">'+(plan.done.some(x=>x)?'つづける：':'練習を始める')+(plan.done.some(x=>x)?st[n].t:'')+'</button>';
  h+='<p class="hc-st">'+(w?'今の'+WK[k].n+' <span class="stars">'+stars(level(w.v))+'</span> '+trend(w):'まだ記録がありません。走ると、ここに結果が出ます')+'</p>';
  h+='<button class="hc-redo" id="hcredo">質問に答えなおす</button>';
  el.innerHTML=h;
  $('hcgo').onclick=n<0?()=>begin(MI('weak')):st[n].go;
  $('hcredo').onclick=quizOpen;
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
if(!prof||ALWAYS_ASK)welcomeOpen(()=>quizOpen(introOpen));else introOpen();
