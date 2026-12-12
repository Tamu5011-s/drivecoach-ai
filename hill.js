/* 郊外：街の東にある「くねくね山道（坂道）」と、頂上の「駐車場」。
   山道は、街の東の端の交差点（右下側 z=350）から出て、坂を上って頂上の駐車場の横を通り、
   下りて街の東の端（右上側 z=-350）に戻ってくる。山道から街に入るところには「止まれ」がある。
   山道の形を変えたいときは HILL_PTS（[x, z, 高さ]）の点を動かす。点のあいだはなめらかな曲線でつながる。 */
const HILL_PTS=[
  [1110,350,0],[1330,352,0],[1560,500,8],[1800,610,20],[2010,500,30],[1960,300,38],[2160,185,46],
  [2400,250,55],[2590,90,60],[2585,-150,60],[2420,-330,57],[2170,-290,47],[1960,-460,35],
  [1710,-300,21],[1470,-420,9],[1270,-352,0],[1110,-350,0]
];
const HL={
  N:520,                   // 道を何個の点で表すか（多いほどなめらか）
  G:34,                    // 坂の効きの強さ（坂でどれだけ遅く・速くなるか）
  LOT:{x0:2290,x1:2530,z0:-125,z1:125,y:60},   // 頂上の駐車場（平ら）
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
  if(bd>400*400)return null;
  // となりの点とのあいだで、ちょうどの位置を出す
  const p=HP[bi],q=HP[Math.min(HP.length-1,bi+1)],o=HP[Math.max(0,bi-1)];
  const along=(x-p.x)*p.fx+(z-p.z)*p.fz,n=along>=0?q:o,seg=Math.hypot(n.x-p.x,n.z-p.z)||1;
  const t=clamp(Math.abs(along)/seg,0,1);
  return{d:(x-p.x)*p.rx+(z-p.z)*p.rz,y:p.y+(n.y-p.y)*t,k:bi,ang:p.ang};
}
const inLot=(x,z)=>x>HL.LOT.x0&&x<HL.LOT.x1&&z>HL.LOT.z0&&z<HL.LOT.z1;
/* 地面の高さ。道・駐車場の上はその高さ、外へはみ出すと土手にそって下がる */
function groundY(x,z){
  let y=0;
  const h=hillAt(x,z);
  if(h){const out=Math.abs(h.d)-FD.HALF;y=out<=0?h.y:Math.max(0,h.y-out)}
  const L=HL.LOT,ox=Math.max(L.x0-x,0,x-L.x1),oz=Math.max(L.z0-z,0,z-L.z1),out=Math.max(ox,oz);
  return Math.max(y,out<=0?L.y:Math.max(0,L.y-out));
}

/* ---- 見た目 ---- */
const M_YEL=mat(0xf2b705),M_EARTH=mat(0x7f9a68),M_RAIL=mat(0xdfe4e8),M_LOT=mat(0x4a5560);
box(1000,1,2600,M_GRASS,2400,-.55,0,gF);   // 街の外の地面（街の地面のつづき）
/* 中心線にそった帯（off＝中心から右への位置、w＝幅、dy＝道からの高さ） */
function ribbon(off,w,dy,m,i0,i1){
  const pos=[],idx=[];
  for(let i=i0;i<=i1;i++){
    const p=HP[i];
    for(const s of[-1,1]){const o=off+s*w/2;pos.push(p.x+p.rx*o,p.y+dy,p.z+p.rz*o)}
    if(i>i0){const a=(i-i0-1)*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  const me=new THREE.Mesh(g,m);me.material.side=THREE.DoubleSide;gF.add(me);return me;
}
/* 土手（道のはしから地面まで、外へ下がる面） */
function bank(side){
  const pos=[],idx=[];
  HP.forEach((p,i)=>{
    const e=FD.HALF*side,f=(FD.HALF+p.y*1+2)*side;
    pos.push(p.x+p.rx*e,p.y+.2,p.z+p.rz*e, p.x+p.rx*f,0,p.z+p.rz*f);
    if(i){const a=(i-1)*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}
  });
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  gF.add(new THREE.Mesh(g,new THREE.MeshLambertMaterial({color:0x7f9a68,side:THREE.DoubleSide})));
}
(function buildHill(){
  const last=HP.length-1;
  bank(1);bank(-1);
  ribbon(0,FD.HALF*2,.35,M_ROAD,0,last);                 // 道
  ribbon(0,4,.45,M_YEL,6,last-6);                        // 中央線：黄色の実線＝はみ出し禁止（追い越しはできない）
  ribbon(FD.HALF-5,3,.45,M_WHITE,0,last);ribbon(-FD.HALF+5,3,.45,M_WHITE,0,last);   // 道のはしの白線
  // カーブの外側にガードレール（向きが大きく変わるところ）
  for(let i=8;i<last-8;i+=5){
    const a=HP[i-6],b=HP[i+6],turn=Math.atan2(Math.sin(b.ang-a.ang),Math.cos(b.ang-a.ang));
    if(Math.abs(turn)<.35||HP[i].y<6)continue;
    const p=HP[i],s=turn>0?-1:1,o=FD.HALF+6;          // 右に曲がるなら外側は左
    if(inLot(p.x+p.rx*o*s,p.z+p.rz*o*s))continue;
    box(3,8,3,M_POLE,p.x+p.rx*o*s,p.y+4,p.z+p.rz*o*s,gF);
    const r=box(1.5,4,14,M_RAIL,p.x+p.rx*o*s,p.y+8,p.z+p.rz*o*s,gF);r.rotation.y=-p.ang;
  }
  // 山道から街に入るところ：停止線と「止まれ」（どちらの出口も、西向きに街へ入る）
  [[FD.G[3],FD.G[2]],[FD.G[3],FD.G[1]]].forEach(([X,Z])=>{
    const H=FD.HALF;
    box(4,.3,H,M_WHITE,X+H+6,.67,Z+H/2,gF);
    sign(M_STOP,X+H+14,Z+H+9,-1,0,18,22);
  });
  // 木（道から離れたところに）
  let seed=11;const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;
  for(let n=0,tries=0;n<70&&tries<900;tries++){
    const x=1200+rnd()*1500,z=-1000+rnd()*2000,h=hillAt(x,z);
    if((h&&Math.abs(h.d)<FD.HALF+90)||inLot(x,z)||(x>HL.LOT.x0-40&&x<HL.LOT.x1+40&&z>HL.LOT.z0-40&&z<HL.LOT.z1+40))continue;
    const s=14+rnd()*10;box(s,30+rnd()*25,s,M_TREE,x,15,z,gF);n++;
  }
})();

/* ---- 頂上の駐車場：前向き駐車（車の頭を西に向けて、白線の枠に入れる） ---- */
const LOTS=[];   // 駐車スペース {x,z,th,car（とまっている車）}
const PARKED=[]; // とまっている車（当たり判定用）
let lotGoal=null;
(function buildLot(){
  const L=HL.LOT,cx=(L.x0+L.x1)/2,cz=(L.z0+L.z1)/2,w=L.x1-L.x0,d=L.z1-L.z0;
  box(w,L.y,d,M_EARTH,cx,L.y/2-.6,cz,gF);                 // 土台
  box(w,.5,d,M_LOT,cx,L.y+.2,cz,gF);                      // 舗装
  const x0=L.x0+10,n=4,W=HL.SPW,D=HL.SPD,z0=cz-n*W/2;
  box(3,.3,n*W,M_WHITE,x0,L.y+.55,cz,gF);                 // 奥の線
  for(let k=0;k<=n;k++)box(D,.3,3,M_WHITE,x0+D/2,L.y+.55,z0+k*W,gF);   // 区切りの線
  for(let k=0;k<n;k++)LOTS.push({x:x0+D/2+4,z:z0+W/2+k*W,th:-Math.PI/2});
  // 西・南・北のふちに柵
  box(2,8,d,M_RAIL,L.x0+1,L.y+4,cz,gF);box(w,8,2,M_RAIL,cx,L.y+4,L.z0+1,gF);box(w,8,2,M_RAIL,cx,L.y+4,L.z1-1,gF);
  // 「P」の看板
  const P=signMat(x=>{x.fillStyle='#1d4fa3';x.fillRect(8,8,112,112);x.fillStyle='#fff';x.font='bold 92px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('P',64,70)});
  sign(P,L.x0-8,cz,-1,0,20,L.y+26);                       // 入ってくる車から見える奥に
})();
const M_PGOAL=new THREE.MeshBasicMaterial({color:0x2ecc71,transparent:true,opacity:.45});
const lotMark=box(HL.SPD-8,.6,HL.SPW-8,M_PGOAL,0,0,0,gF);lotMark.visible=false;
/* 駐車場をリセット：2台をとめて、あいているところから目標を1つ選ぶ */
function lotReset(){
  PARKED.forEach(o=>gF.remove(o.g));PARKED.length=0;
  const idx=[0,1,2,3].sort(()=>Math.random()-.5);
  idx.slice(0,2).forEach(k=>{
    const s=LOTS[k],def=CARS[Math.floor(Math.random()*CARS.length)],g=new THREE.Group();
    def.build(g,{'-1':[],'1':[]});g.position.set(s.x,HL.LOT.y+.5,s.z);g.rotation.y=-s.th;gF.add(g);
    PARKED.push({g,x:s.x,z:s.z,th:s.th,...carDim(def)});
  });
  lotPick(idx.slice(2));
}
function lotPick(free){
  const f=free||LOTS.map((_,k)=>k).filter(k=>!PARKED.some(p=>p.x===LOTS[k].x&&p.z===LOTS[k].z));
  lotGoal=LOTS[f[Math.floor(Math.random()*f.length)]];
  lotMark.position.set(lotGoal.x,HL.LOT.y+.7,lotGoal.z);lotMark.visible=true;
}
/* 目標の枠にきれいに入っているか（中心のずれと、向きのずれ） */
function lotIn(){
  if(!lotGoal)return false;
  const g=lotGoal,dx=S.px-g.x,dz=S.py-g.z;
  return Math.abs(dx)<14&&Math.abs(dz)<10&&Math.abs(wrapA(S.th-g.th))<.22;
}
/* 山道で、この先（約100先）どれだけ道が曲がっているか（ラジアン）。th は車の向き */
function hillTurnAhead(h,th){
  const dir=Math.cos(th-h.ang)>=0?1:-1,k2=clamp(h.k+dir*8,0,HP.length-1);
  return Math.abs(wrapA(HP[k2].ang-HP[h.k].ang));
}
