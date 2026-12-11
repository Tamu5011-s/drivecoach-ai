/* コイン・ガチャ・ガレージ。コインの量や確率を変えたいときはここ。 */
let save={coins:30,owned:['kei'],cur:'kei'};   // はじめのコインは30（ガチャ1回分）
try{const o=JSON.parse(localStorage.getItem('dc_save')||'null');
  if(o&&Array.isArray(o.owned))save={coins:+o.coins||0,owned:o.owned.filter(id=>CARS.some(c=>c.id===id)),cur:o.cur}}catch(e){}
if(!save.owned.includes('kei'))save.owned.push('kei');
if(!save.owned.includes(save.cur))save.cur='kei';
const GACHA_COST=30,WEIGHT={SR:10,R:30},RN={N:'ノーマル',R:'レア',SR:'スーパーレア'};  // SR10%・R30%・残りN
function persist(){try{localStorage.setItem('dc_save',JSON.stringify(save))}catch(e){}}
function renderCoins(){document.querySelectorAll('.coin').forEach(e=>e.textContent=save.coins)}
function addCoins(n){save.coins+=n;persist();renderCoins()}
function gmsg(t){$('gm').innerHTML=t}
const tag=c=>'<span class="rar-'+c.rarity+'">'+RN[c.rarity]+'</span>';

function renderGarage(){
  const L=$('gl');L.innerHTML='';
  CARS.forEach(c=>{
    const own=save.owned.includes(c.id),b=document.createElement('button');b.className='mission';
    b.innerHTML=own?'<div><b>'+c.name+'</b><span>'+tag(c)+'</span></div><div>'+(save.cur===c.id?'乗車中':'乗る')+'</div>'
                   :'<div><b>？？？</b><span>'+tag(c)+'</span></div><div>未獲得</div>';
    if(own)b.onclick=()=>{save.cur=c.id;persist();setCar(c.id);preview(c.id);renderGarage()};
    L.appendChild(b);
  });
}
function pull(){
  if(save.coins<GACHA_COST){gmsg('コインが足りません。ミッションをクリアしてためよう。');return}
  save.coins-=GACHA_COST;
  const r=Math.random()*100,rar=r<WEIGHT.SR?'SR':r<WEIGHT.SR+WEIGHT.R?'R':'N';
  const pool=CARS.filter(c=>c.rarity===rar),c=pool[Math.floor(Math.random()*pool.length)];
  if(save.owned.includes(c.id)){save.coins+=GACHA_COST/2;gmsg('ダブり！ '+tag(c)+' '+c.name+'（'+GACHA_COST/2+'コイン返却）')}
  else{save.owned.push(c.id);gmsg('NEW！ '+tag(c)+' '+c.name+' が出た！')}
  persist();renderCoins();preview(c.id);renderGarage();
}
/* 回転する車のプレビュー（別のキャンバス） */
const pv=$('pv'),pr=new THREE.WebGLRenderer({canvas:pv,antialias:true}),ps=new THREE.Scene(),pcam=new THREE.PerspectiveCamera(40,pv.width/pv.height,1,1000);
pr.setSize(pv.width,pv.height,false);ps.background=new THREE.Color(SKY);
ps.add(new THREE.AmbientLight(0xffffff,.8));
const pl=new THREE.DirectionalLight(0xffffff,.7);pl.position.set(80,120,100);ps.add(pl);
box(200,1,200,M_ROAD,0,-.5,0,ps);
pcam.position.set(0,70,135);pcam.lookAt(0,16,0);
let pg=null;
function preview(id){
  if(pg)ps.remove(pg);
  const def=CARS.find(c=>c.id===id)||CARS[0];
  pg=new THREE.Group();def.build(pg,{'-1':[],'1':[]});ps.add(pg);
}
/* ホーム画面の車（同じプレビューを、ホーム用のキャンバスにも描きます） */
const hv=$('hv'),hr=new THREE.WebGLRenderer({canvas:hv,antialias:true});hr.setSize(hv.width,hv.height,false);
function spin(dt){if(!pg)return;pg.rotation.y+=dt*.8;if(!$('garage').hidden)pr.render(ps,pcam);if(!$('home').hidden)hr.render(ps,pcam)}
function hideAll(){['home','menu','garage','game'].forEach(id=>$(id).hidden=true)}
function showGarage(){hideAll();$('garage').hidden=false;renderGarage();preview(save.cur);gmsg('ガチャを回すと、新しい車が出ます。')}
function showHome(){hideAll();$('home').hidden=false;preview(save.cur);$('hcar').textContent=CAR.name;renderCoins();weakHome()}
function showMenu(){hideAll();$('menu').hidden=false;buildList()}
$('hstart').onclick=showMenu;$('hgarage').onclick=showGarage;$('mhome').onclick=showHome;
$('pull').onclick=pull;$('gback').onclick=showHome;$('ghome').onclick=showHome;
setCar(save.cur);renderCoins();
