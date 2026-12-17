/* 郊外：街の東にある「くねくね山道（坂道）」と、頂上の「駐車場」。
   山道は、街の東の端の交差点（右下側 z=350）から出て、坂を上って頂上の駐車場の横を通り、
   下りて街の東の端（右上側 z=-350）に戻ってくる。山道から街に入るところには「止まれ」がある。
   山道の形を変えたいときは HILL_PTS（[x, z, 高さ]）の点を動かす。点のあいだはなめらかな曲線でつながる。
   ※カーブをきつくしすぎると道の内側が折れ重なる（曲がりの半径は道の半分の幅 60 より大きく、100くらい以上に）。 */
const HILL_PTS=[
  [1110,350,0],[1330,352,0],[1560,480,12],[1820,620,30],[2080,590,45],[2180,420,57],[2290,270,69],
  [2450,240,81],[2610,110,90],[2600,-150,90],[2450,-330,85],[2220,-330,70],[2000,-420,52],
  [1760,-340,32],[1500,-400,14],[1280,-352,0],[1110,-350,0]
];
const HL={
  N:520,                   // 道を何個の点で表すか（多いほどなめらか）
  G:34,                    // 坂の効きの強さ（坂でどれだけ遅く・速くなるか）
  K:.75,                   // 道・駐車場のまわりの地面が下がっていく傾き
  RAIL_Y:4,                // この高さより上の道には、両側にガードレール
  LOT:{x0:2310,x1:2548,z0:-115,z1:65,y:90},   // 頂上の駐車場（平ら）。東側が道につながっている
  SPW:56,SPD:92            // 駐車スペースの幅・奥行き
};
/* ---- 道の中心線（点の列）を作る ---- */
const HCURVE=new THREE.CatmullRomCurve3(HILL_PTS.map(([x,z,y])=>new THREE.Vector3(x,y,z)),false,'centripetal');
const HP=HCURVE.getSpacedPoints(HL.N).map(v=>({x:v.x,y:v.y,z:v.z}));
HP.forEach((p,i)=>{   // 進む向き（th と同じ決め方：北が0、右回りが+）と、右向きのベクトル
  const a=HP[Math.max(0,i-1)],b=HP[Math.min(HP.length-1,i+1)];
  let dx=b.x-a.x,dz=b.z-a.z;const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l;
  p.fx=dx;p.fz=dz;p.rx=-dz;p.rz=dx;p.ang=Math.atan2(dx,-dz);
});
/* (x,z) にいちばん近い山道の場所：{d：中心線から右への距離, y：道の高さ, k：何番目の点, ang：道の向き}。遠ければ null */
function hillAt(x,z){
  if(x<FD.EDGE-20)return null;
  let bi=0,bd=1e18;
  for(let i=0;i<HP.length;i+=4){const p=HP[i],d=(p.x-x)**2+(p.z-z)**2;if(d<bd){bd=d;bi=i}}
  for(let i=Math.max(0,bi-4);i<=Math.min(HP.length-1,bi+4);i++){const p=HP[i],d=(p.x-x)**2+(p.z-z)**2;if(d<bd){bd=d;bi=i}}
  if(bd>600*600)return null;
  // となりの点とのあいだで、ちょうどの位置を出す
  const p=HP[bi],q=HP[Math.min(HP.length-1,bi+1)],o=HP[Math.max(0,bi-1)];
  const along=(x-p.x)*p.fx+(z-p.z)*p.fz,n=along>=0?q:o,seg=Math.hypot(n.x-p.x,n.z-p.z)||1;
  const t=clamp(Math.abs(along)/seg,0,1);
  return{d:(x-p.x)*p.rx+(z-p.z)*p.rz,y:p.y+(n.y-p.y)*t,k:bi,ang:p.ang};
}
const inLot=(x,z)=>x>HL.LOT.x0&&x<HL.LOT.x1&&z>HL.LOT.z0&&z<HL.LOT.z1;
const lotDist=(x,z)=>{const L=HL.LOT;return Math.hypot(Math.max(L.x0-x,0,x-L.x1),Math.max(L.z0-z,0,z-L.z1))};
/* 地面の高さ。いちばん近い「道」か「駐車場」の高さから、はなれるほど下がる。
   （いちばん高いほうではなく近いほうを使うので、上の道の土手が下の道をうめてしまうことがない） */
function groundY(x,z){
  const h=hillAt(x,z),dr=h?Math.max(0,Math.abs(h.d)-FD.HALF):1e9,dl=lotDist(x,z);
  const y=dl<dr?HL.LOT.y-dl*HL.K:h?h.y-dr*HL.K:0;
  return Math.max(0,y);
}

/* ---- 見た目 ---- */
const M_YEL=new THREE.MeshLambertMaterial({color:0xf2b705,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
const M_LINE=new THREE.MeshLambertMaterial({color:0xffffff,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
const M_HROAD=new THREE.MeshLambertMaterial({color:0x3b4752,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
const M_RAIL=mat(0xdfe4e8),M_LOT=new THREE.MeshLambertMaterial({color:0x4a5560,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
function meshOf(pos,idx,m){
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  const me=new THREE.Mesh(g,m);gF.add(me);return me;
}
/* 中心線にそった、平らな帯（off＝中心から右への位置、w＝幅、dy＝道からの高さ） */
function ribbon(off,w,dy,m,i0,i1){
  const pos=[],idx=[];
  for(let i=i0;i<=i1;i++){
    const p=HP[i];
    for(const s of[-1,1]){const o=off+s*w/2;pos.push(p.x+p.rx*o,p.y+dy,p.z+p.rz*o)}
    if(i>i0){const a=(i-i0-1)*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}
  }
  return meshOf(pos,idx,m);
}
/* 中心線にそった、立っている帯（ガードレールの板） */
function wall(off,y0,y1,m,i0,i1){
  const pos=[],idx=[];
  for(let i=i0;i<=i1;i++){
    const p=HP[i];pos.push(p.x+p.rx*off,p.y+y0,p.z+p.rz*off, p.x+p.rx*off,p.y+y1,p.z+p.rz*off);
    if(i>i0){const a=(i-i0-1)*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}
  }
  const me=meshOf(pos,idx,m);me.material.side=THREE.DoubleSide;return me;
}
/* ガードレールがある場所か（道が高いところで、駐車場の入口ではない） */
function railAt(i,side){
  const p=HP[i];if(p.y<HL.RAIL_Y)return false;
  const o=(FD.HALF+30)*side;return!inLot(p.x+p.rx*o,p.z+p.rz*o)&&lotDist(p.x+p.rx*o,p.z+p.rz*o)>8;
}
(function buildHill(){
  const last=HP.length-1;
  // 地面：街の東側を、1枚のでこぼこの面で作る（道・駐車場のふちにぴったりつく）
  const X0=FD.EDGE,X1=2900,Z0=-1300,Z1=1300,ST=16,nx=Math.ceil((X1-X0)/ST),nz=Math.ceil((Z1-Z0)/ST);
  const pos=[],col=[],idx=[],cG=new THREE.Color(0x98c98d),cE=new THREE.Color(0x7f9a68);
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const x=X0+i*ST,z=Z0+j*ST,h=hillAt(x,z),onRoad=h&&Math.abs(h.d)<FD.HALF+4,y=groundY(x,z);
    pos.push(x,onRoad?y-.6:Math.max(.05,y),z);   // 道の下は少し低く（道が地面にうもれないように）
    const c=y>3?cE:cG;col.push(c.r,c.g,c.b);      // 高いところ（土手）は少し濃い色
    if(i&&j){const a=(j-1)*(nx+1)+i-1,b=a+1,c2=a+nx+1,d=c2+1;idx.push(a,c2,b,b,c2,d)}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();
  gF.add(new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true})));

  ribbon(0,FD.HALF*2,.62,M_HROAD,0,last);                // 道（はしは街の道路の高さ .6 とそろえる）
  ribbon(0,4,.7,M_YEL,6,last-6);                         // 中央線：黄色の実線＝はみ出し禁止（追い越しはできない）
  ribbon(FD.HALF-5,3,.7,M_LINE,0,last);ribbon(-FD.HALF+5,3,.7,M_LINE,0,last);   // 道のはしの白線
  // ガードレール：高いところの道の両側に、切れ目なく。柱は少しずつ間をあけて
  for(const side of[-1,1]){
    let s=-1;
    for(let i=0;i<=last+1;i++){
      const on=i<=last&&railAt(i,side);
      if(on&&s<0)s=i;
      if(!on&&s>=0){if(i-1-s>=2){wall((FD.HALF+3)*side,5,10,M_RAIL,s,i-1);for(let k=s;k<i;k+=4){const p=HP[k],o=(FD.HALF+3)*side;box(2.5,10,2.5,M_POLE,p.x+p.rx*o,p.y+5,p.z+p.rz*o,gF)}}s=-1}
    }
  }
  // 山道から街に入るところ：停止線と「止まれ」（どちらの出口も、西向きに街へ入る）
  [[FD.G[3],FD.G[2]],[FD.G[3],FD.G[1]]].forEach(([X,Z])=>{
    const H=FD.HALF;
    box(4,.3,H,M_WHITE,X+H+6,.67,Z+H/2,gF);
    sign(M_STOP,X+H+14,Z+H+9,-1,0,18,22);
  });
  // 木（道・駐車場から離れたところに。地面の高さに合わせて立てる）
  let seed=11;const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;
  for(let n=0,tries=0;n<80&&tries<1200;tries++){
    const x=1200+rnd()*1650,z=-1150+rnd()*2300,h=hillAt(x,z);
    if((h&&Math.abs(h.d)<FD.HALF+70)||lotDist(x,z)<50)continue;
    const s=14+rnd()*10,t=30+rnd()*25;box(s,t,s,M_TREE,x,groundY(x,z)+t/2-2,z,gF);n++;
  }
})();

/* ---- 頂上の駐車場：前向き駐車（車の頭を西に向けて、白線の枠に入れる） ---- */
const LOTS=[];   // 駐車スペース {x,z,th,y（高さ）,park（街の駐車場なら、その駐車場）}。街の駐車場の分は parking.js が足す
const PARKED=[]; // とまっている車（当たり判定用）
let lotGoal=null;
(function buildLot(){
  const L=HL.LOT,cx=(L.x0+L.x1)/2,cz=(L.z0+L.z1)/2,w=L.x1-L.x0,d=L.z1-L.z0;
  box(w,.5,d,M_LOT,cx,L.y+.35,cz,gF);                     // 舗装（まわりの地面は地形でつながる）
  const x0=L.x0+10,n=3,W=HL.SPW,D=HL.SPD,z0=cz-n*W/2;
  box(3,.3,n*W,M_LINE,x0,L.y+.7,cz,gF);                   // 奥の線
  for(let k=0;k<=n;k++)box(D,.3,3,M_LINE,x0+D/2,L.y+.7,z0+k*W,gF);   // 区切りの線
  for(let k=0;k<n;k++)LOTS.push({x:x0+D/2+4,z:z0+W/2+k*W,th:-Math.PI/2,y:L.y});
  // 西・南・北のふちに柵（東は道につながる入口）
  box(2,8,d,M_RAIL,L.x0+1,L.y+4,cz,gF);box(w,8,2,M_RAIL,cx,L.y+4,L.z0+1,gF);box(w,8,2,M_RAIL,cx,L.y+4,L.z1-1,gF);
  // 「P」の看板
  const P=signMat(x=>{x.fillStyle='#1d4fa3';x.fillRect(8,8,112,112);x.fillStyle='#fff';x.font='bold 92px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('P',64,70)});
  const sx=L.x0-8,sy=groundY(sx,cz);box(2.5,L.y+26-sy,2.5,M_POLE,sx,(L.y+26+sy)/2,cz,gF);
  const pl=new THREE.Mesh(new THREE.PlaneGeometry(20,20),P);pl.position.set(sx,L.y+34,cz);pl.rotation.y=Math.atan2(1,0);gF.add(pl);
})();
const M_PGOAL=new THREE.MeshBasicMaterial({color:0x2ecc71,transparent:true,opacity:.45});
const lotMark=box(HL.SPD-8,.6,HL.SPW-8,M_PGOAL,0,0,0,gF);lotMark.visible=false;
/* 駐車場をリセット：あいている枠のいくつかに車をとめて、残りから目標を1つ選ぶ（街の駐車場も入れて） */
function lotReset(){
  PARKED.forEach(o=>gF.remove(o.g));PARKED.length=0;
  const idx=LOTS.map((_,k)=>k).sort(()=>Math.random()-.5),nP=Math.max(1,Math.round(LOTS.length*.35));
  idx.slice(0,nP).forEach(k=>{
    const s=LOTS[k],def=CARS[Math.floor(Math.random()*CARS.length)],g=new THREE.Group();
    def.build(g,{'-1':[],'1':[]});g.position.set(s.x,s.y+.6,s.z);g.rotation.y=-s.th;gF.add(g);
    PARKED.push({g,x:s.x,z:s.z,th:s.th,s,...carDim(def)});
  });
  lotPick(idx.slice(nP));
}
function lotPick(free){lotSet(LOTS[free[Math.floor(Math.random()*free.length)]])}
/* 目標の枠を s にする（とまっている車があれば、どかす。AIコーチの練習のゴールにも使う） */
function lotSet(s){
  for(let k=PARKED.length-1;k>=0;k--)if(PARKED[k].s===s){gF.remove(PARKED[k].g);PARKED.splice(k,1)}
  lotGoal=s;lotMark.position.set(s.x,s.y+.75,s.z);lotMark.rotation.y=-s.th-Math.PI/2;lotMark.visible=true;
}
/* 目標の枠にきれいに入っているか（中心のずれと、向きのずれ） */
function lotIn(){
  if(!lotGoal)return false;
  const g=lotGoal,dx=S.px-g.x,dz=S.py-g.z;
  const e=Math.abs(wrapA(S.th-g.th));   // 前向き（e≈0）でも、バック駐車（e≈π）でもOK
  const al=dx*Math.sin(g.th)-dz*Math.cos(g.th),lat=dx*Math.cos(g.th)+dz*Math.sin(g.th);   // 枠の奥行きの向き・横の向きのずれ（どの向きの枠でも）
  return Math.abs(al)<14&&Math.abs(lat)<10&&(e<.22||e>Math.PI-.22);
}
/* 山道で、この先（約100先）どれだけ道が曲がっているか（ラジアン）。th は車の向き */
function hillTurnAhead(h,th){
  const dir=Math.cos(th-h.ang)>=0?1:-1,k2=clamp(h.k+dir*8,0,HP.length-1);
  return Math.abs(wrapA(HP[k2].ang-HP[h.k].ang));
}
/* ガードレール・駐車場の柵：車が外へ出ないように押しもどす。こすったら true。
   (px,py) は動く前の位置 */
function hillGuard(px,py){
  if(S.px<FD.EDGE-20)return false;
  const hw=carDim(CAR).hw;
  // 駐車場の西・南・北の柵
  if(inLot(px,py)&&!inLot(S.px,S.py)&&S.px<HL.LOT.x1-4){
    const L=HL.LOT;S.px=clamp(S.px,L.x0+hw,L.x1);S.py=clamp(S.py,L.z0+hw,L.z1-hw);S.v*=.9;return true;
  }
  if(inLot(S.px,S.py))return false;
  const h=hillAt(S.px,S.py);if(!h)return false;
  const lim=FD.HALF+1-hw,ad=Math.abs(h.d),s=Math.sign(h.d);
  if(ad<=lim||ad>FD.HALF+40||!railAt(h.k,s))return false;   // まだ道の中／もう外（駐車場の入口など）
  const p=HP[h.k],ex=ad-lim;S.px-=p.rx*s*ex;S.py-=p.rz*s*ex;S.v*=.96;
  return true;
}
