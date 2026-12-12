/* ミッションの内容と判定。ミッションを足す・直すときはここ。
   共通の道具（$ / clamp / stars）もここに置いています。 */
const $=id=>document.getElementById(id);
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n);
const MS=[
{k:'start',n:'なめらか発進',d:'時速30kmまで、急なアクセルなしで加速する。',g:'ゴール：なめらかに時速30kmに到達する',v0:0},
{k:'keep',n:'速度キープ',d:'時速30km±3を、合計8秒キープする。',g:'ゴール：時速30km±3を、合計8秒キープする',v0:30,lim:8},
{k:'stopS',n:'なめらか停止',d:'時速30kmから、強すぎないブレーキで止まる。',g:'ゴール：なめらかに止まる（時速0km）',v0:30},
{k:'lane',n:'車線キープ',d:'カーブでもレーン中央付近を、合計10秒走る。',g:'ゴール：レーン中央付近を、合計10秒走る',v0:30,lim:10},
{k:'turn',dir:1,n:'右折',d:'減速→右ウインカー→右へ。緑のゴールエリアまで。',g:'ゴール：右に曲がって、緑のエリアに入る',v0:24},
{k:'turn',dir:-1,n:'左折',d:'減速→左ウインカー→左へ。緑のゴールエリアまで。',g:'ゴール：左に曲がって、緑のエリアに入る',v0:24},
{k:'stopL',n:'停止線で停車',d:'停止線を越えず、緑のエリアでなめらかに止まる。',g:'ゴール：停止線の手前、緑のエリアで止まる',v0:24},
{k:'free',n:'🤖 フリー走行（AIコーチ）',d:'街を自由に走る。AIコーチが運転を見てアドバイスし、終わったら診断します。',g:'60秒以上走ると、診断でコインがもらえます',v0:0},
{k:'weak',n:'💪 苦手克服ドライブ',d:'AIコーチがあなたの苦手を見つけて、そこを集中して練習する課題を出します。',g:'',v0:0}
];
let best=MS.map(()=>0);
try{const b=JSON.parse(localStorage.getItem('dc_best2')||'[]');if(Array.isArray(b))best=MS.map((_,i)=>+b[i]||0)}catch(e){}

let sel=0,S={run:false,v:0,px:150,py:500,th:0,x:0,curve:0,w:0,scroll:0};

function common(dt){
  S.t+=dt;
  S.jerk=S.jerk*.9+((Math.abs(inp.a-S.pa)+Math.abs(inp.b-S.pb))/dt)*.1;S.pa=inp.a;S.pb=inp.b;
}
function stepS(dt,m){
  const k=m.k,a=inp.a,b=inp.b,s=inp.s;
  if(k==='lane'){S.v+=(30-S.v)*dt*2;S.curve=.6*Math.sin(S.t*.8)}
  else{S.v+=(accelF(a,S.v)-brakeF(b)-.6*S.v/30)*dt;S.curve=0}
  S.v=clamp(S.v,0,60);
  S.x+=(s*1.4-S.curve)*dt*(S.v/30);
  if(k!=='lane')S.x*=1-dt*2;
  S.x=clamp(S.x,-1.6,1.6);S.scroll+=S.v*dt*1.2;
  let good=false,msg='',done=null;
  if(k==='start'){
    good=S.jerk<3&&b<.2;
    msg=b>=.2?'ブレーキは踏まずに、アクセルをゆっくり。':S.jerk>=3?'アクセルを急に動かしています。':'なめらかな発進です。その調子！';
    if(S.v>=30)done=true;
  }else if(k==='keep'){
    good=Math.abs(S.v-30)<=3;
    msg=good?'時速30kmをキープできています。':S.v<27?'少し遅いです。アクセルを足して。':'少し速いです。アクセルを戻して。';
    if(S.good>=m.lim)done=true;
  }else if(k==='stopS'){
    good=b<.7&&S.jerk<3&&(b>.05||S.t<2);
    msg=b<=.05&&S.t>=2?'ブレーキを踏んで減速しよう。':b>=.7?'強すぎます。ブレーキをゆるめて。':S.jerk>=3?'ペダルの動きが急です。':'いいブレーキです。';
    if(S.v<=.3)done=true;
  }else{
    good=Math.abs(S.x)<.5;
    msg=good?'レーン中央付近を走れています。':S.x<0?'左に寄っています。右へハンドルを。':'右に寄っています。左へハンドルを。';
    if(Math.abs(S.x)>=1.5)done=false;else if(S.good>=m.lim)done=true;
  }
  return {good,msg,done};
}
function stepX(dt,m){
  const a=inp.a,b=inp.b,s=inp.s;
  S.v=clamp(S.v+(accelF(a,S.v)-brakeF(b)-.6*S.v/30)*dt,0,60);
  const g=clamp(1-(S.v-22)/20,.3,1);
  S.th+=s*g*S.v*.09*dt;
  const sp=S.v*1.8*dt;S.px+=Math.sin(S.th)*sp;S.py-=Math.cos(S.th)*sp;
  const px=S.px,py=S.py,fy=py-28;
  const onRoad=(px>120&&px<240)||(py>170&&py<290);
  let good=true,msg='',done=null;
  if(m.k==='stopL'){
    good=b<.7&&S.jerk<3;
    msg=b>=.7?'強すぎます。ブレーキをゆるめて。':S.jerk>=3?'ペダルの動きが急です。':fy<340&&S.v>12?'停止線が近い！ブレーキを。':'停止線の手前でなめらかに止まろう。';
    if(fy<290){done=false;msg='停止線を越えました。'}
    else if(S.v<=.3){if(fy<=360)done=true;else{good=false;msg='停止線までもう少し進もう。'}}
  }else{
    const d=m.dir,tgt=d*Math.PI/2;
    if(py>290&&Math.abs(S.th)<.3){
      if(py<400&&S.w!==d){good=false;msg=(d>0?'右':'左')+'折のウインカーを出そう。'}
      else if((py<330&&S.v>20)||(py<380&&S.v>22)){good=false;msg='交差点の手前で、もっと減速しよう。'}
      else if(S.jerk>=3){good=false;msg='ペダルの動きが急です。'}
      else if(Math.abs(px-150)>28){good=false;msg='左のレーンの中央を走ろう。'}
      else msg='いい流れです。交差点が近づいたらハンドルを。';
    }else{
      if(!onRoad){good=false;msg='道路からはみ出しています。'}
      else if(S.v>20){good=false;msg='曲がるには速すぎます。減速を。'}
      else if(S.v<3){good=false;msg='止まらずに曲がり切ろう。'}
      else if(Math.abs(S.th-tgt)<.3&&Math.abs(py-(d>0?200:260))>28){good=false;msg='車線の中央に戻そう。'}
      else msg='その調子で曲がり切ろう。';
    }
    S.off+=onRoad?0:dt;
    if(Math.abs(S.th-tgt)<.3&&((d>0&&px>250)||(d<0&&px<110)))done=true;
    else if(S.off>.8||S.th*d<-.6||Math.abs(S.th)>Math.abs(tgt)*1.5||py<-20){done=false;msg='うまく曲がれませんでした。'}
  }
  return {good,msg,done};
}
function step(dt){
  const m=MS[sel];common(dt);
  const r=m.k==='weak'?stepW(dt):m.k==='free'?stepF(dt):(m.k==='turn'||m.k==='stopL')?stepX(dt,m):stepS(dt,m);
  S.total+=dt;
  if(r.good){S.good+=dt;S.gt+=dt;if(S.gt>=1){S.combo++;S.gt=0;S.maxCombo=Math.max(S.maxCombo,S.combo)}}
  else{S.combo=0;S.gt=0}
  say(r.msg,r.good?'good':'bad');
  if(r.done!==null)finish(r.done);
}
