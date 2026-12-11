/* 車の種類。新しい車は CARS に1つ足すだけで増やせます（ガチャ用に rarity も持たせています）。
   座標の単位：x=左右、y=高さ、z=前後（マイナスが前）。eye は運転席視点のカメラ位置。 */
const CARS=[
{id:'kei',name:'軽自動車',rarity:'N',eye:{x:7,y:28,z:0},
 build(g,wk){
  const W=mat(0xf4f4ee),GL=mat(0x2b3a47),RD=mat(0xd22b2b),YL=mat(0xfff3b0),PL=mat(0xf2c200),OR=mat(0xff9a1a),BK=mat(0x111111);
  box(30,16,52,W,0,11,0,g);                                     // ボディ
  box(28,15,38,GL,0,26.5,2,g);                                  // 窓（背の高い軽ワゴン）
  box(30,2,42,W,0,35,2,g);                                      // ルーフ
  box(7,4,1.5,YL,-9,14,-26.5,g);box(7,4,1.5,YL,9,14,-26.5,g);   // ヘッドライト
  box(7,4,1.5,RD,-9,14,26.5,g);box(7,4,1.5,RD,9,14,26.5,g);     // テールライト
  box(12,6,1.5,PL,0,7,-26.5,g);box(12,6,1.5,PL,0,9,26.5,g);     // 黄色いナンバー（軽の目印）
  for(const[x,z]of[[-15,-16],[15,-16],[-15,16],[15,16]]){
    const w=new THREE.Mesh(new THREE.CylinderGeometry(6,6,5,14),BK);w.rotation.z=Math.PI/2;w.position.set(x,6,z);g.add(w)}
  for(const sx of[-1,1])for(const z of[-26,26])wk[sx].push(box(3,4,2,OR,sx*13.5,11,z,g)); // ウインカー
 }}
];

/* ---- ここから下：ガチャで出る車 ---- */
/* 普通の乗用車は std() で作ります。w=幅 l=長さ h=車体の高さ / cw,cl,ch=窓部分の幅・長さ・高さ / cz=窓の前後位置 */
function std(g,wk,o){
  const GL=mat(0x2b3a47),RD=mat(0xd22b2b),YL=mat(0xfff3b0),OR=mat(0xff9a1a),BK=mat(0x111111),PL=mat(0xf5f5f5),C=mat(o.c),R=o.r?mat(o.r):C;
  const {w,l,h,cw,cl,ch,cz}=o,wr=o.wr||6,ly=3+h*.6,top=3+h;
  box(w,h,l,C,0,3+h/2,0,g);box(cw,ch,cl,GL,0,top+ch/2,cz,g);box(cw+2,2,cl+3,R,0,top+ch+1,cz,g);
  box(w*.22,4,1.5,YL,-w*.3,ly,-l/2,g);box(w*.22,4,1.5,YL,w*.3,ly,-l/2,g);
  box(w*.22,4,1.5,RD,-w*.3,ly,l/2,g);box(w*.22,4,1.5,RD,w*.3,ly,l/2,g);
  box(12,6,1.5,PL,0,7,-l/2,g);box(12,6,1.5,PL,0,8,l/2,g);
  for(const sx of[-1,1])for(const sz of[-1,1]){const t=new THREE.Mesh(new THREE.CylinderGeometry(wr,wr,5,14),BK);t.rotation.z=Math.PI/2;t.position.set(sx*w/2,wr,sz*l*.3);g.add(t)}
  for(const sx of[-1,1])for(const z of[-l/2,l/2])wk[sx].push(box(3,4,2,OR,sx*(w/2-1.5),3+h*.3,z,g));
  if(o.extra)o.extra(g);
}
const stdCar=(id,name,rarity,o)=>({id,name,rarity,eye:{x:o.w*.23,y:3+o.h+o.ch*.55,z:-o.cz},build:(g,wk)=>std(g,wk,o)});
CARS.push(
{id:'keitora',name:'軽トラ',rarity:'N',eye:{x:7,y:23,z:14},
 build(g,wk){
  const W=mat(0xdfe9f2),GL=mat(0x2b3a47),RD=mat(0xd22b2b),YL=mat(0xfff3b0),PL=mat(0xf2c200),OR=mat(0xff9a1a),BK=mat(0x111111);
  box(30,8,52,W,0,7,0,g);                                    // 荷台の土台
  box(30,18,22,W,0,20,-14,g);box(31,8,16,GL,0,23,-14,g);     // キャビンと窓
  box(2,6,28,W,-14,14,13,g);box(2,6,28,W,14,14,13,g);box(30,6,2,W,0,14,25,g); // 荷台のあおり
  box(7,4,1.5,YL,-9,14,-25.5,g);box(7,4,1.5,YL,9,14,-25.5,g);
  box(7,4,1.5,RD,-12,8,26.5,g);box(7,4,1.5,RD,12,8,26.5,g);
  box(12,6,1.5,PL,0,7,-26.5,g);box(12,6,1.5,PL,0,6,26.5,g);  // 黄色いナンバー
  for(const[x,z]of[[-15,-16],[15,-16],[-15,16],[15,16]]){const w=new THREE.Mesh(new THREE.CylinderGeometry(6,6,5,14),BK);w.rotation.z=Math.PI/2;w.position.set(x,6,z);g.add(w)}
  for(const sx of[-1,1])for(const z of[-26,26])wk[sx].push(box(3,4,2,OR,sx*13.5,10,z,g));
 }},
stdCar('compact','コンパクトカー','N',{c:0xd8362f,w:32,l:56,h:13,cw:29,cl:30,ch:12,cz:4}),
stdCar('sedan','セダン','R',{c:0x2b3550,w:34,l:72,h:12,cw:30,cl:32,ch:10,cz:6}),
stdCar('van','ミニバン','R',{c:0xb9c0c8,w:36,l:64,h:18,cw:33,cl:46,ch:16,cz:4}),
stdCar('sports','スポーツカー','SR',{c:0xffd400,r:0x222222,w:38,l:68,h:9,cw:30,cl:22,ch:8,cz:5,
 extra:g=>{const D=mat(0x222222);box(34,2,6,D,0,19,31,g);box(2,6,3,D,-12,16,31,g);box(2,6,3,D,12,16,31,g)}})
);
