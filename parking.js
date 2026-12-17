/* 街の駐車場（コインパーキング）。場所は freedrive.js の FD.PARKS。
   ・道路わきのブロックに作る。入口（in）は道路がある側で、奥の壁ぞいに白線の枠が並ぶ（前向きに入れる）
   ・枠は hill.js の LOTS に足すので、フリー走行の「緑の枠に駐車」は、山の上の駐車場と同じように街でもできる
   ・FD.PARKS の0番目は、AIコーチの練習のゴール（coach.js） */
const PK_IN={e:[-1,0],w:[1,0],n:[0,1],s:[0,-1]};   // 入口の側 → 奥の壁の向き（駐車場の中から見て）
(function buildParks(){
  const D=HL.SPD,Wd=HL.SPW,Y=.55;
  const P=signMat(x=>{x.fillStyle='#1d4fa3';x.fillRect(8,8,112,112);x.fillStyle='#fff';x.font='bold 92px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('P',64,70)});
  const M_CURB=mat(0xc9ced3),M_PAVE=new THREE.MeshLambertMaterial({color:0x4f5963,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  FD.PARKS.forEach(p=>{
    const [bx,bz]=PK_IN[p.in],tx=-bz,tz=bx;            // b：奥の壁の向き、t：壁にそった向き
    const w=p.x1-p.x0,d=p.z1-p.z0,cx=(p.x0+p.x1)/2,cz=(p.z0+p.z1)/2;
    const hb=(Math.abs(bx)*w+Math.abs(bz)*d)/2,Lw=Math.abs(bx)*d+Math.abs(bz)*w;
    box(w,.5,d,M_PAVE,cx,.3,cz,gF);                      // 舗装
    // 入口以外の3つのふちに、低い縁石
    [['e',p.x1,cz,3,d],['w',p.x0,cz,3,d],['n',cx,p.z0,w,3],['s',cx,p.z1,w,3]].forEach(([s,x,z,a,b])=>{if(s!==p.in)box(a,4,b,M_CURB,x,2,z,gF)});
    const n=Math.floor((Lw-24)/Wd),s0=-n*Wd/2,bk=[cx+bx*(hb-8),cz+bz*(hb-8)];   // 枠の数・奥の白線の位置
    const th=Math.atan2(bx,-bz);                          // 前向きに入れたときの車の向き（奥の壁を向く）
    box(bx?3:n*Wd,.3,bx?n*Wd:3,M_LINE,bk[0],Y+.1,bk[1],gF);   // 奥の線
    for(let k=0;k<=n;k++){                                // 区切りの線
      const u=s0+k*Wd;box(bx?D:3,.3,bx?3:D,M_LINE,bk[0]-bx*D/2+tx*u,Y+.1,bk[1]-bz*D/2+tz*u,gF);
    }
    for(let k=0;k<n;k++){                                 // 枠（hill.js の LOTS に足す）
      const u=s0+Wd/2+k*Wd;
      LOTS.push({x:bk[0]-bx*(D/2+4)+tx*u,z:bk[1]-bz*(D/2+4)+tz*u,th,y:0,park:p});
    }
    // 入口の角に「P」の看板（道路から見えるように）
    const ex=cx-bx*hb,ez=cz-bz*hb,sx=ex+tx*(Lw/2-6),sz=ez+tz*(Lw/2-6);
    box(2.5,30,2.5,M_POLE,sx,15,sz,gF);
    const pl=new THREE.Mesh(new THREE.PlaneGeometry(20,20),P);pl.position.set(sx,36,sz);pl.rotation.y=Math.atan2(-bx,-bz);gF.add(pl);
    [1,-1].forEach(s=>{const q=pl.clone();q.rotation.y+=s*Math.PI/2;gF.add(q)});   // 道路のどちらの向きから走ってきても見えるように
  });
})();
/* 街の駐車場 p の中で、あいている枠を1つ（なければどれか） */
function parkFree(p){
  const all=LOTS.filter(s=>s.park===p),free=all.filter(s=>!PARKED.some(c=>c.s===s));
  const a=free.length?free:all;return a[Math.floor(Math.random()*a.length)];
}
