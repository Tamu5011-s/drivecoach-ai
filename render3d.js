/* 3D表示（Three.js）。道路・車・建物・ゴールの見た目とカメラ。 */
const cv=$('cv'),stg=cv.parentElement;
let camTh=0,lw=0,lh=0,fpv=false;
const dark=false,SKY=0xbfd9ee;   // 3Dの世界は、パソコンのダークモードに関係なく昼の明るさにする
const renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true});
const scene=new THREE.Scene();scene.background=new THREE.Color(SKY);scene.fog=new THREE.Fog(SKY,450,1100);
const cam=new THREE.PerspectiveCamera(62,1,1,2000);
scene.add(new THREE.AmbientLight(0xffffff,.75));
const sun=new THREE.DirectionalLight(0xffffff,.6);sun.position.set(200,400,150);scene.add(sun);
const mat=c=>new THREE.MeshLambertMaterial({color:c});
const M_ROAD=mat(dark?0x2a333b:0x3b4752),M_GRASS=mat(dark?0x2c4733:0x78a572),M_WHITE=mat(0xffffff),M_TREE=mat(0x2f7d43);
const box=(w,h,d,m,x,y,z,g)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);g.add(o);return o};
const gS=new THREE.Group(),gX=new THREE.Group();scene.add(gS,gX);
/* 直線コース */
box(3000,1,3000,M_GRASS,0,-.5,-800,gS);
const seg=[],dsh=[],post=[];
for(let i=0;i<70;i++){const g=new THREE.Group();box(120,.6,21,M_ROAD,0,.3,0,g);box(4,.8,21,M_WHITE,-58,.4,0,g);box(4,.8,21,M_WHITE,58,.4,0,g);g.position.z=260-i*20;gS.add(g);seg.push(g)}
for(let i=0;i<44;i++)dsh.push(box(4,.9,14,M_WHITE,0,.45,0,gS));
for(let i=0;i<20;i++)for(const sx of[-1,1]){const o=box(10,30,10,M_TREE,0,15,0,gS);o.userData={i,sx};post.push(o)}
function upS(){
  const sc=S.scroll*2.5,K=S.curve*110,f=d=>K*(d/800)*(d/800);
  seg.forEach((g,i)=>{g.position.x=f(i*20-260)});
  dsh.forEach((o,i)=>{const d=i*30-270-(sc%30);o.position.set(f(d),.45,-d)});
  post.forEach(o=>{const d=o.userData.i*60-240-(sc%60);o.position.set(f(d)+o.userData.sx*100,15,-d)});
}
/* 交差点コース（座標は2D版と同じ：x=東、z=南、車は北向きで発進） */
box(6000,1,6000,M_GRASS,200,-.5,200,gX);
box(120,.6,3000,M_ROAD,180,.3,200,gX);box(3000,.6,120,M_ROAD,200,.3,230,gX);
for(let z=-1200;z<1500;z+=30)if(z<150||z>290)box(4,.3,16,M_WHITE,180,.65,z+8,gX);
for(let x=-1200;x<1500;x+=30)if(x<100||x>240)box(16,.3,4,M_WHITE,x+8,.65,230,gX);
[[119,-565,1470],[241,-565,1470],[119,995,1410],[241,995,1410]].forEach(([x,z,l])=>box(3,.3,l,M_WHITE,x,.65,z,gX));
[[169,-590,1420],[169,970,1460],[291,-590,1420],[291,970,1460]].forEach(([z,x,l])=>box(l,.3,3,M_WHITE,x,.65,z,gX));
box(60,.3,5,M_WHITE,150,.65,298,gX);
[[50,60,0xb8a99a,50],[310,60,0x9fb3c8,70],[50,400,0xc4b7a6,60],[310,400,0xa8b8a0,45]].forEach(([x,z,c,h])=>box(90,h,90,mat(c),x,h/2,z,gX));
const M_GOAL=new THREE.MeshBasicMaterial({color:0x2ecc71,transparent:true,opacity:.55});
function mkGoal(x,z,w,d,beam){const g=new THREE.Group();box(w,.6,d,M_GOAL,x,1,z,g);if(beam)box(6,130,6,M_GOAL,x,65,z,g);gX.add(g);return g}
const goalR=mkGoal(290,200,80,56,true),goalL=mkGoal(70,260,80,56,true),goalSt=mkGoal(150,330,60,59,false);
function prog(){
  const m=MS[sel],k=m.k,c=v=>clamp(v,0,1);
  if(k==='start')return c(S.v/30);
  if(k==='keep'||k==='lane')return c(S.good/m.lim);
  if(k==='stopS')return c(1-S.v/30);
  if(k==='stopL')return c((472-(S.py-28))/176);
  if(k==='weak')return weakProg();
  if(k==='free')return c(S.total/FD.MIN_TIME);
  return(S.py>290&&Math.abs(S.th)<.3)?c((500-S.py)/210)*.5:.5+.5*c(Math.abs(S.th)/(Math.PI/2));
}
/* 自車（形は cars.js で定義） */
let CAR=CARS[0],car,wk;
function setCar(id){
  if(car)scene.remove(car);
  CAR=CARS.find(c=>c.id===id)||CARS[0];
  car=new THREE.Group();car.rotation.order='YXZ';wk={'-1':[],'1':[]};CAR.build(car,wk);scene.add(car);   // YXZ：向きのあとに坂の傾き
}
setCar('kei');
function fit(){
  const w=stg.clientWidth,h=stg.clientHeight;
  if(w>0&&h>0&&(w!==lw||h!==lh)){lw=w;lh=h;renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()}
}
function render(){
  const k=MS[sel].k,F=k==='free'||k==='weak',X=(k==='turn'||k==='stopL'||F),E=CAR.eye;
  gS.visible=!X;gX.visible=X&&!F;gF.visible=F;goalR.visible=X&&k==='turn'&&MS[sel].dir>0;goalL.visible=X&&k==='turn'&&MS[sel].dir<0;goalSt.visible=k==='stopL';
  if(X){
    const Y=F?(S.y||0):0;   // 山道・駐車場の高さ
    car.position.set(S.px,Y,S.py);car.rotation.y=-S.th;car.rotation.x=F?(S.pitch||0):0;
    camTh+=Math.atan2(Math.sin(S.th-camTh),Math.cos(S.th-camTh))*.12;   // 近いほうに回る（南向きで角度が±180°をまたいでも一回転しない）
    if(fpv){
      const fx=Math.sin(S.th),fz=-Math.cos(S.th),rx=Math.cos(S.th),rz=Math.sin(S.th);
      const up=Math.tan(F?(S.pitch||0):0)*200;
      cam.position.set(S.px+rx*E.x+fx*E.z,Y+E.y,S.py+rz*E.x+fz*E.z);cam.lookAt(S.px+rx*E.x+fx*200,Y+E.y-4+up,S.py+rz*E.x+fz*200);
    }else{
      const fx=Math.sin(camTh),fz=-Math.cos(camTh);
      cam.position.set(S.px-fx*140,Y+85,S.py-fz*140);cam.lookAt(S.px+fx*90,Y+5,S.py+fz*90);
    }
  }else{
    // 左側通行：車は左車線（中央線と左の白線のまん中）を走る。S.x=±1.5 で白線・中央線をまたぐ
    upS();const LX=-29,x=LX+S.x*20;
    car.position.set(x,0,0);car.rotation.y=0;car.rotation.x=0;
    if(fpv){cam.position.set(x+E.x,E.y,-E.z);cam.lookAt(x+E.x,E.y-4,-200)}
    else{cam.position.set(LX+S.x*12,85,150);cam.lookAt(LX+S.x*8,5,-120)}
  }
  const fv=fpv?78:62;if(cam.fov!==fv){cam.fov=fv;cam.updateProjectionMatrix()}
  const on=Math.floor(performance.now()/350)%2===0;
  $('wki').textContent=(fpv&&S.w&&on)?(S.w<0?'◀ ウインカー':'ウインカー ▶'):'';
  wk[-1].forEach(o=>o.visible=S.w<0&&on);wk[1].forEach(o=>o.visible=S.w>0&&on);
  renderer.render(scene,cam);
}
