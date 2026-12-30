import { IRON_SADDLE } from './route-site.js';

// Giant's Legacy: immutable sRGB ground painting. The GameKit renderer bakes it once
// into its world-space atlas. Coordinates passed to this file are projected (y × .62);
// the mine's two visible edges are the simulation's actual playable limits.
// No items, doors, blocking objects or game state are invented by this layer.
const Y=.62,W=4100,H=2400*Y,TS=256;
const bounds=x=>100+Math.max(0,x-800)*.45;
const up=x=>(1200-bounds(x))*Y,down=x=>(1200+bounds(x))*Y;
const clamp=(a,lo=0,hi=1)=>Math.min(hi,Math.max(lo,a)), lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(x)=>{x=clamp(x);return x*x*(3-2*x)};
const hash=(x,y,s=0)=>{let v=Math.imul(x+17,0x1f1f1f1f)^Math.imul(y-73,0x45d9f3b)^s;v=Math.imul(v^(v>>>16),0x45d9f3b);return((v^(v>>>16))>>>0)/4294967296};
const noise=(x,y,s=0)=>{let a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),v=smooth(y-b);return lerp(lerp(hash(a,b,s),hash(a+1,b,s),u),lerp(hash(a,b+1,s),hash(a+1,b+1,s),u),v)};
const rnd=(seed)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
function poly(c,p,col){c.fillStyle=col;c.beginPath();c.moveTo(p[0][0],p[0][1]);for(let i=1;i<p.length;i++)c.lineTo(p[i][0],p[i][1]);c.closePath();c.fill()}
function line(c,p,col,w=1){c.strokeStyle=col;c.lineWidth=w;c.lineCap='round';c.lineJoin='round';c.beginPath();c.moveTo(p[0][0],p[0][1]);for(let i=1;i<p.length;i++)c.lineTo(p[i][0],p[i][1]);c.stroke()}
function oval(c,x,y,rx,ry,col,rot=0){c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,rot,0,Math.PI*2);c.fill()}
function radial(c,x,y,rx,ry,a,b){c.save();c.translate(x,y);c.scale(rx,ry);const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,a);g.addColorStop(1,b);c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()}
function intersects(b,x,y,r,s=r){return x+r>=b.l&&x-r<=b.r&&y+s>=b.t&&y-s<=b.b}
function windowFor(v){const z=Math.max(.01,v.zoom||1),hw=v.w/z/2+5,hh=v.h/z/2+5;return{l:v.x-hw,r:v.x+hw,t:v.y*Y-hh,b:v.y*Y+hh}}
function color(r,g,b,a){return 'rgba('+Math.round(r)+','+Math.round(g)+','+Math.round(b)+','+a+')'}
const squares=new Map();
function makeSurface(w,h){return typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(w,h):Object.assign(document.createElement('canvas'),{width:w,height:h})}
// Four broad visual basins. Soft ridgelines and hard strata are deliberately
// mixed, rather than filling the ground with equally-sized polygonal rocks.
function groundTile(tx,ty){
 const key=tx+','+ty;if(squares.has(key))return squares.get(key);
 // Continuous world-sampled substrate, authored by material/region and not a tiled texture.
 const N=160,cv=makeSurface(N,N),cc=cv.getContext('2d'),im=cc.createImageData(N,N),d=im.data,scale=TS/N;
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const x=tx*TS+(i+.5)*scale,p=ty*TS+(j+.5)*scale,y=p/Y;
  const broad=noise(x*.0019,y*.0024,3407),warp=noise(x*.006,y*.0069,29),mid=noise(x*.016,y*.021,387),fine=noise(x*.071,y*.083,74);
  const quarry=clamp(1-((x-1910)/750)**2-((y-550)/620)**2+(broad-.5)*.65);
  const mire=clamp(1-((x-2520)/900)**2-((y-1810)/760)**2+(broad-.46)*.77);
  const bone=clamp(1-((x-3330)/710)**2-((y-590)/620)**2+(broad-.47)*.65);
  // The entrance is a broad swept slate apron, then eroded branching tracks.
  const apron=clamp(1-((x-1215)/490)**2-((y-1200+(warp-.5)*130)/430)**2);
  const green=smooth((broad*.37+warp*.63-.31)/.47);
  const slate=[103,119,108],moss=[65,94,73];
  let r=lerp(slate[0],moss[0],green),g=lerp(slate[1],moss[1],green),b=lerp(slate[2],moss[2],green);
  r=lerp(r,170,quarry);g=lerp(g,125,quarry);b=lerp(b,82,quarry);
  r=lerp(r,69,mire);g=lerp(g,105,mire);b=lerp(b,105,mire);
  r=lerp(r,125,bone);g=lerp(g,139,bone);b=lerp(b,143,bone);
  const sheet=clamp(apron*(.83+.17*mid));
  r=lerp(r,137,sheet);g=lerp(g,132,sheet);b=lerp(b,113,sheet);
  // Brush weathered stone grain oriented along broad geological bedding, fine
  // granular moss edge only at transition. No painted height on the floor.
  const grain=(broad-.5)*19+(warp-.5)*17+(mid-.5)*12+(fine-.5)*13;
  const bedding=Math.sin(x*.038+y*.024+warp*4.3);
  const seam=Math.pow(Math.max(0,bedding),14)*(sheet*.75+quarry*.35)*8;
  const light=10*clamp(1-((x-1255)/510)**2-((y-1260)/570)**2);
  const west=smooth((1060-x)/260);r=lerp(r,53,west);g=lerp(g,63,west);b=lerp(b,63,west);
  const k=(j*N+i)*4;d[k]=r+grain+light+seam;d[k+1]=g+grain*.8+light*.83+seam*.88;d[k+2]=b+grain*.64+light*.52+seam*.68;d[k+3]=255;
 }
 cc.putImageData(im,0,0);squares.set(key,cv);return cv;
}
// Flat marks in the turf: blades have one lit face and a consistent cast shadow.
function groundMarks(c,b){
 const cell=32;for(let j=Math.floor(b.t/cell)-1;j<=Math.ceil(b.b/cell)+1;j++)for(let i=Math.floor(b.l/cell)-1;i<=Math.ceil(b.r/cell)+1;i++){
  const v=hash(i,j,8081),x=(i+hash(i,j,741))*cell,y=(j+hash(i,j,141))*cell;
  if(x<1025||x>W+30||y<0||y>H)continue;
  const marsh=(x-2350)**2/820**2+(y/Y-1850)**2/650**2<1;
  const quarry=(x-1880)**2/610**2+(y/Y-520)**2/600**2<1;
  const garden=noise(i*.18,j*.29,78);
  if(v<.43&&garden>.32){
   const col=marsh?'#658578':quarry?'#b59b6a':'#99a67b';
   const dark=marsh?'#496f64':quarry?'#937e58':'#718462';const h=3+v*11;
   line(c,[[x,y],[x-4,y+1],[x-11,y+1.3]],'rgba(45,64,65,.19)',1.2);
   poly(c,[[x-1,y],[x-3,y-h],[x+.8,y-.5]],dark);
   poly(c,[[x+.1,y],[x+3,y-h-1],[x+2,y-.7]],col);
   if(v<.18)poly(c,[[x+3,y],[x+6,y-h*.65],[x+4,y]],col);
  }else if(v>.77){
   const l=3+11*(v-.77)*4;
   line(c,[[x,y],[x+l*.5,y-.4],[x+l,y-1.7]],quarry?'rgba(229,203,153,.57)':'rgba(221,219,181,.37)',1);
   if(v>.94)line(c,[[x+2,y+1.8],[x+l*.6,y+1.4]],'rgba(55,78,78,.38)',1);
  }
 }
}
function roughRing(c,x,y,rx,ry,seed,fill){
 const r=rnd(seed),p=[];for(let i=0;i<46;i++){const a=i*Math.PI/23,rad=1+.055*Math.sin(a*3+seed)+.06*Math.cos(a*5+.3)+r()*.035;p.push([x+rx*Math.cos(a)*rad,y+ry*Math.sin(a)*rad]);}
 poly(c,p,fill);return p;
}
function marsh(c,b){
 const ponds=[[2295,1790,216,49],[2590,1900,285,53],[2500,1660,128,24],[2042,2010,115,24],[2800,1760,143,28],[2545,2060,125,22],[2860,1968,85,16]];
 for(let k=0;k<ponds.length;k++){
  let [x,wy,rx,ry]=ponds[k],y=wy*Y;if(!intersects(b,x,y,rx+32,ry+30))continue;
  const seed=509+k*898;
  const bank=roughRing(c,x,y+1,rx+13,ry+6,seed,'rgba(107,119,94,.7)');
  roughRing(c,x,y,rx+5,ry+2,seed,'#a3ad91');
  const shape=roughRing(c,x,y,rx,ry,seed,'#668f8d');
  c.save();c.clip();const g=c.createLinearGradient(0,y-ry,0,y+ry);g.addColorStop(0,'#547c7b');g.addColorStop(.42,'#6c9691');g.addColorStop(.83,'#8daea0');g.addColorStop(1,'#abc0a3');c.fillStyle=g;c.fillRect(x-rx*1.3,y-ry*1.3,rx*2.6,ry*2.6);
  const rr=rnd(seed+5);for(let n=0;n<42;n++){
   const a=x+(rr()*2-1)*rx,t=y+(rr()*2-1)*ry;
   line(c,[[a,t],[a+7+rr()*15,t],[a+24+rr()*26,t-1]],n%4?'rgba(199,213,184,.29)':'rgba(51,98,98,.22)',rr()*1.2+.6);
  }c.restore();
  const rr2=rnd(seed+6);for(let n=0;n<9;n++){let index=Math.floor(rr2()*bank.length),[px,py]=bank[index];for(let q=0;q<4;q++){
   const bx=px+(rr2()-.5)*15,by=py+(rr2()-.5)*4,h=7+rr2()*13;line(c,[[bx,by],[bx+(q-1.5),by-h*.65],[bx+(q-1.5)*1.7,by-h]],q%2?'#738777':'#587665',1.5);
  }}
 }
}
function quarry(c,b){
 if(!intersects(b,1910,570*Y,640,310))return;
 const rr=rnd(3974);
 for(let t=0;t<15;t++){
  const x=1540+rr()*635,y=(202+rr()*725)*Y,sw=32+rr()*120,sh=4+rr()*12;
  const p=[[x-sw,y+4],[x-sw*.7,y-sh*.5],[x+sw*.1,y-sh*.85],[x+sw*.68,y-sh*1.1],[x+sw,y-sh*.6],[x+sw*.58,y+sh*.15],[x-sw*.1,y+sh*.82]];
  poly(c,p,'rgba(157,121,82,.51)');line(c,p.slice(0,5),'rgba(230,196,140,.7)',2.6);line(c,p.slice(3,7),'rgba(100,91,78,.38)',2.2);
  line(c,[[x-sw*.74,y+2],[x-sw*.4,y-sh*.25],[x+sw*.26,y-sh*.47]],'rgba(211,172,113,.7)',1.4);
  if(t%2===0){const veins=[[x-sw*.5,y],[x-sw*.18,y-3],[x-sw*.07,y-6],[x+sw*.15,y-8]];line(c,veins,'#aa7f47',3.4);line(c,veins,'#e8be76',1.5);}
 }
}
// Sunken remains, not free-standing obstacles: the fossil belongs to the ground.
// Each long mineral rib is flat on its weathered bed with a dark fracture seam.
function fossil(c,b){
 const ox=3320,oy=558*Y;if(!intersects(b,ox,oy,570,225))return;
 c.save();c.translate(ox,oy);c.rotate(-.12);
 radial(c,0,0,451,142,'rgba(77,91,106,.40)','rgba(84,101,112,0)');
 const spine=[[-433,-20],[-382,-34],[-278,-32],[-176,-22],[-63,-1],[50,6],[184,16],[340,2],[405,-12]];
 line(c,spine,'rgba(82,100,107,.53)',25);line(c,spine,'#9fa79b',15);line(c,spine,'#c6c7ab',3);
 const rr=rnd(5938);
 for(let i=0;i<8;i++){const x=-312+i*82,y=-29+i*5;
  for(const sign of [-1,1]){
   if(i===1&&sign<0||i===6&&sign>0)continue;
   const reach=(52+71*Math.sin((i+.7)*Math.PI/8))*(.82+rr()*.28);
   const a=[x,y+sign*8],b=[x+13,y+sign*reach*.44],d=[x-5,y+sign*reach*.82],e=[x-39,y+sign*reach];
   const ext=18-i*.75;
   const upper=[a,b,d,e,[e[0]-4,e[1]+sign*2],[d[0]-ext,d[1]-sign*6],[b[0]-ext,b[1]+sign*3],[x-8,y+sign*8]];
   poly(c,upper.map(p=>[p[0]+2,p[1]+3]),'rgba(68,83,89,.53)');poly(c,upper,sign>0?'#afb2a0':'#a0aaa2');
   line(c,[a,b,d,e],'#d5d2b4',3.1);line(c,[[b[0]-3,b[1]],[d[0]-6,d[1]],[e[0]-2,e[1]]],'#bec1aa',1.7);
   line(c,[[b[0]-ext,b[1]+sign*3],[b[0]-7,b[1]-sign*1],[b[0]-4,b[1]+sign*3],[b[0]+1,b[1]+sign*4]],'#718381',2.2);
  }
 }
 for(let i=0;i<10;i++){let x=-330+i*65,y=-27+i*4;poly(c,[[x-12,y-6],[x-4,y-12],[x+15,y-7],[x+16,y+5],[x+2,y+9],[x-13,y+4]],i%3?'#b7baa7':'#aab7a8');line(c,[[x-12,y-6],[x-4,y-12],[x+15,y-7]],'#d7d2b6',2)}
 c.restore();
}
// Slanting sunlight binds the strata together. Cast bands stay very soft
// across the playable field; the most contrast belongs to moving actors.
function sun(c,b){
 if(b.l<1860&&b.r>950&&b.b>420&&b.t<1010){
  c.save();const s=c.createLinearGradient(980,480,1800,835);s.addColorStop(0,'rgba(241,203,134,0)');s.addColorStop(.26,'rgba(255,222,158,.17)');s.addColorStop(.74,'rgba(249,219,162,.05)');s.addColorStop(1,'rgba(239,232,179,0)');
  poly(c,[[1005,612],[1084,575],[1818,806],[1672,891]],s);c.restore();
 }
 const patches=[[1650,925,340,79],[2910,935,410,84],[3420,1092,360,70],[1730,195,315,62],[3850,580,330,66]];
 for(const [x,y,rx,ry] of patches)if(intersects(b,x,y,rx+30,ry+20))radial(c,x,y,rx,ry,'rgba(73,94,111,.12)','rgba(74,95,111,0)');
}
function tunnelOutline(c){c.beginPath();c.moveTo(-1600,up(0));c.lineTo(800,up(800));c.lineTo(1060,up(1060));c.lineTo(1060,down(1060));c.lineTo(800,down(800));c.lineTo(-1600,down(0));c.closePath()}
export function railY(x){return 1200*Y+4*Math.sin(x*.008)-12*Math.cos(.003*x)}
function rail(c,b){
 const start=Math.max(-12,Math.floor((b.l-30)/22)*22),end=Math.min(925,b.r+25);
 for(let x=start;x<end;x+=22){const y=railY(x);if(!intersects(b,x,y,20,26))continue;
  const n=hash(x,8,9);if(n>.9&&x>700)continue;
  c.save();c.translate(x,y);c.rotate(n*.12-.06);
  poly(c,[[-4.5,-15],[2.5,-16],[4.2,14],[2.5,17],[-3,17]],x>900?'rgba(102,91,71,.59)':'#514b43');
  line(c,[[-3.5,-14],[-2,1],[-1,15]],x>900?'rgba(186,159,108,.67)':'#776d58',1.5);c.restore();
 }
 for(const d of [-10,10]){
  for(let x=0;x<925;x+=128){if(x+130<b.l||x>b.r)continue;if(x>850&&hash(x,d,66)>.58)continue;
   const p=[];for(let xx=x;xx<=Math.min(x+120,925);xx+=8)p.push([xx,railY(xx)+d]);
   line(c,p,'rgba(48,51,49,.78)',4.6);line(c,p.map(z=>[z[0],z[1]-1.1]),x<800?'#928d72':'#a99d7b',1.5);
  }
 }
}
function cave(c,b){
 if(b.l>1320)return;
 // The passage remains open at the mouth, with the amber ground/grass fading in.
 const exit=1060;
 c.save();c.beginPath();c.rect(-4000,-3000,exit+4000,2600+H+2500);c.clip();
 const gr=c.createLinearGradient(0,0,1110,0);gr.addColorStop(0,'#242d32');gr.addColorStop(.48,'#33403f');gr.addColorStop(.76,'#404c43');gr.addColorStop(1,'#647869');
 c.fillStyle=gr;c.fillRect(Math.min(-10,b.l-5),b.t-5,Math.min(b.r,exit)-Math.min(-10,b.l-5)+6,b.b-b.t+10);
 // Split slate faces are cut into long diagonal slabs rather than a tile grid.
 const sx=78,sy=62;for(let j=Math.floor((b.t-70)/sy);j<Math.ceil((b.b+70)/sy);j++){
  for(let i=Math.floor((b.l-150)/sx);i<Math.min(17,Math.ceil((b.r+150)/sx));i++){
   const h=hash(i,j,345),x=i*sx+(j%2)*34+18*hash(i,j,85),y=j*sy+18*hash(i,j,317),w=55+h*65,d=28+h*48;
   const fac=.78+clamp(x/1100)*.35,q=21+52*hash(i,j,31);
   const rock=[[x-w*.55,y+5],[x-w*.15,y-d*.72],[x+w*.24,y-d],[x+w*.53,y-d*.89],[x+w*.38,y-d*.49],[x+w*.09,y+2],[x-w*.40,y+11]];
   poly(c,rock,color(q*fac*.97,(q+13)*fac,(q+14)*fac,.89));poly(c,[rock[0],rock[1],rock[2],[x+w*.04,y-d*.41]],color((q+16)*fac,(q+26)*fac,(q+25)*fac,.84));
   line(c,[rock[1],rock[2],rock[3]],color(q+53,q+64,q+54,.35),1.1);
   if(h>.74)line(c,[[x-w*.17,y-d*.4],[x+w*.02,y-d*.52],[x+w*.12,y-d*.74]],'rgba(156,171,144,.34)',1.1);
  }
 }
 // Clip the floor on top of the mountain to exactly the object's walking area.
 c.save();tunnelOutline(c);c.clip();
 const floor=c.createLinearGradient(0,0,1080,0);floor.addColorStop(0,'#404846');floor.addColorStop(.39,'#465651');floor.addColorStop(.70,'#58675b');floor.addColorStop(.89,'#7e8669');floor.addColorStop(1,'#959779');c.fillStyle=floor;c.fillRect(-1600,560,2800,390);
 for(let j=18;j<=27;j++)for(let i=Math.max(-1,Math.floor(b.l/36)-1);i<Math.min(31,Math.ceil(b.r/36)+1);i++){
  const x=(i+hash(i,j,46))*36,y=(j+hash(i,j,11))*33,h=hash(i,j,85);if(h>.3)line(c,[[x,y],[x+5+h*16,y-.8],[x+11+h*22,y-2.7]],h>.6?'rgba(152,150,124,.41)':'rgba(44,57,57,.38)',h*1.2+.4);
 }
 // Project the upper cliff's shade onto its own ground edge.
 for(let x=Math.max(-50,Math.floor(b.l/48)*48);x<Math.min(1075,b.r+48);x+=48){
  const t=up(x);const g=c.createLinearGradient(0,t-4,0,t+49);g.addColorStop(0,'rgba(16,31,37,.65)');g.addColorStop(.48,'rgba(23,39,43,.26)');g.addColorStop(1,'rgba(28,42,42,0)');c.fillStyle=g;c.fillRect(x,t-5,48,56);
 }
 c.restore();
 // Cliff rim & fault lines follow the widening tunnel contour. Rear wall
 // stays dark; foreground cut edge has small amber ledges facing the light.
 for(const which of [0,1]){
  let f=which?down:up,dir=which?1:-1;
  const ridge=[];for(let x=-30;x<=1064;x+=12){const edge=f(x),n=hash(Math.floor(x/12),which,134);ridge.push([x,edge+dir*(2+n*3)])}
  line(c,ridge,which?'#ac9c77':'#202d30',which?3.8:5);
  line(c,ridge.map(p=>[p[0],p[1]+dir*(which?6:13)]),which?'#786f59':'rgba(149,147,113,.68)',which?1.5:1.7);
  for(let x=20;x<1059;x+=69){const n=hash(x,which,201),r=9+15*n,h=6+n*15,t=f(x);if(!intersects(b,x,t,r*2,h*2))continue;
   poly(c,[[x-r,t+dir*7],[x-r*.3,t+dir*(7+h)],[x+r*.7,t+dir*(13+h)],[x+r,t+dir*(12+h*.32)],[x+2,t+dir*6]],which?'#807b67':'#505a51');
   line(c,[[x-r*.3,t+dir*(7+h)],[x+r*.7,t+dir*(13+h)],[x+r,t+dir*(12+h*.32)]],which?'#b0a580':'#75836d',1.1);
  }
 }
 // The mountain's open face outside the throat: broad art-directed planar escarpment.
 // Each layer is wholly outside the tunnel and on the west/impassable side.
 c.save();c.beginPath();c.rect(-4000,-2000,5060,4600);c.moveTo(-1600,up(0));c.lineTo(800,up(800));c.lineTo(1060,up(1060));c.lineTo(1060,down(1060));c.lineTo(800,down(800));c.lineTo(-1600,down(0));c.closePath();c.clip('evenodd');
 for(let j=Math.floor((b.t-70)/78);j<=Math.ceil((b.b+70)/78);j++){
  const y=j*78,w=38+hash(j,95,113)*50;
  poly(c,[[1060-w-30,y-16],[1045,y-49],[1060,y-33],[1060,y+64],[1030,y+87],[1060-w,y+44]],'#657d6b');
  poly(c,[[1044,y-32],[1060,y-34],[1060,y+64],[1030,y+87],[1048,y+26]],'#86957a');
  line(c,[[1060-w-13,y+1],[1047,y-42],[1058,y-33]],'#a7ac8a',2.2);
 }
 c.restore();c.restore();
 // A narrow railway gives a familiar sense of scale without a HUD or arrows.
 if(b.t<900&&b.b>560)rail(c,b);
}
// Patches of leaves from vegetation high above the battlefield; deliberately
// no painted trees on the field where players would expect a collision trunk.
function canopy(c,b){
 const jets=[[1290,200,53],[1520,1375,80],[2790,215,65],[3020,1220,69],[3860,900,83],[1220,998,36],[3400,920,45],[1870,850,39],[2110,1310,45],[2980,750,51]];
 for(let k=0;k<jets.length;k++){const [x,y,sz]=jets[k];if(!intersects(b,x,y,sz*2,sz))continue;
  const rr=rnd(945+k*99);for(let n=0;n<13;n++){const px=x+(rr()-.5)*sz*1.9,py=y+(rr()-.5)*sz*.63,rx=sz*(.14+rr()*.28);oval(c,px,py,rx,rx*.32,'rgba(59,88,88,.055)',-.21);}
 }
}
export function drawLandscape(c,view,frame){
 const b=windowFor(view);c.save();c.lineJoin='round';c.lineCap='round';
 for(let j=Math.floor(b.t/TS);j<=Math.floor(b.b/TS);j++){for(let i=Math.floor(b.l/TS);i<=Math.floor(b.r/TS);i++){
  const t=groundTile(i,j);c.imageSmoothingEnabled=true;c.drawImage(t,i*TS,j*TS,TS+3,TS+3);
 }}
 paintFieldMaterial(c,b,view.art||{});view.paintQuarryMaterial?.(c,b,view.art||{});paths(c,b);marshB(c,b);fossilB(c,b);canopy(c,b);foliage(c,b);paintMineRecess(c,b,view.art||{},view.paintMineMaterial);paintPortalMass(c,b,view.art||{});c.restore();
}
export function drawForeground(){}

// Faint, broken meadow paths and exposed beds. Their edges are brushed and
// overgrown; they suggest possible itineraries rather than a compulsory lane.
const TRAILS=[
 [[1000,1200],[1180,1198],[1375,1177],[1535,1087],[1710,910],[1815,735],[1940,616]],
 [[1190,1200],[1370,1250],[1535,1362],[1680,1453],[1840,1595],[2050,1710],[2180,1743]],
 [[1580,1355],[1810,1304],[2000,1170],[2260,1080],[2480,1025],[2730,904],[3010,727],[3210,625]],
 [[2170,1730],[2340,1820],[2550,1950],[2795,1980],[3010,1845],[3150,1690]],
 ...IRON_SADDLE.trails
];
function ribbon(c,pts,widths,fill){
 const n=pts.length,a=[],b=[];for(let i=0;i<n;i++){const s=pts[Math.max(0,i-1)],t=pts[Math.min(n-1,i+1)],dx=t[0]-s[0],dy=t[1]-s[1],len=Math.hypot(dx,dy)||1,w=widths[i];
 a.push([pts[i][0]-dy/len*w,pts[i][1]+dx/len*w]);b.push([pts[i][0]+dy/len*w,pts[i][1]-dx/len*w]);}poly(c,a.concat(b.reverse()),fill);return a;
}
function paths(c,b){for(let k=0;k<TRAILS.length;k++){const data=TRAILS[k],p=[],rr=rnd(432+k);let ws=[];for(let j=0;j<data.length-1;j++){let [a,u]=data[j],[d,v]=data[j+1];for(let i=0;i<6;i++){let t=i/6;p.push([lerp(a,d,t),Y*(lerp(u,v,t)+(rr()-.5)*14)]);ws.push(10+rr()*12+Math.sin((j+t)*1.6)*6)}}ws=ws.map((w,i)=>w*(k===4?.68:k===5?1.35:1)*smooth(i/8)*smooth((ws.length-1-i)/8));ribbon(c,p,ws.map(s=>s*1.3),'rgba(152,144,116,.11)');ribbon(c,p,ws,'rgba(177,159,122,.15)');ribbon(c,p,ws.map(s=>s*.48),'rgba(205,182,135,.08)')}}
function jaggedPatch(x,y,rx,ry,rr,n=18){
 const p=[],skew=(rr()-.5)*.35;for(let j=0;j<n;j++){let t=j/n*Math.PI*2,rad=.77+.33*rr();const dx=Math.cos(t)*rx*rad,dy=Math.sin(t)*ry*rad;p.push([x+dx+skew*dy,y+dy+dx*.06]);}return p;
}
function turf(c,b){const cell=165;for(let j=Math.floor((b.t-80)/cell);j<=Math.ceil((b.b+80)/cell);j++)for(let i=Math.floor((b.l-190)/cell);i<=Math.ceil((b.r+190)/cell);i++){
 let rr=rnd((Math.imul(i,1234567)+Math.imul(j,615257)+75159)>>>0),x=(i+rr())*cell,y=(j+rr())*cell,rx=62+rr()*117,ry=15+rr()*38,p=jaggedPatch(x,y,rx,ry,rr,22);if(x<1100||!intersects(b,x,y,rx+5,ry+5))continue;
 let n=noise(i*.23,j*.32,8462);if(n<.54)continue;
 let q=(x-1850)**2/580**2+(y/Y-530)**2/550**2<1,m=(x-2460)**2/760**2+(y/Y-1850)**2/635**2<1;
 poly(c,p,q?'rgba(152,111,67,.11)':m?'rgba(74,108,85,.17)':'rgba(64,98,70,.15)');
 const s=p.slice(1,10);line(c,s,q?'rgba(213,180,111,.34)':'rgba(169,179,113,.28)',1.6);
 for(let a=0;a<16;a++){let xx=x+(rr()-.5)*rx*1.2,yy=y+(rr()-.5)*ry*1.05,ww=3+rr()*10;line(c,[[xx,yy],[xx+ww,yy-.6]],q?'rgba(201,163,98,.33)':'rgba(133,156,94,.28)',.75+rr()*.85)}
}}
function plant(c,x,y,s,kind,seed){
 const rr=rnd(seed),flip=rr()<.5?-1:1;c.save();c.translate(x,y);c.scale(s*flip,s);
 if(kind==='fern'||kind==='rosette'){
  oval(c,1,1,14,3.7,'rgba(55,72,67,.28)',-.04);const fern=kind==='fern';let cl=fern?['#547660','#68885e','#8ea266','#b1b678']:['#4b7563','#63886c','#80a17d','#afbd85'];
  const num=fern?7:6;for(let k=0;k<num;k++){let t=k/(num-1),ang=lerp(-.95,1.12,t)+(rr()-.5)*.29,len=lerp(13,26,rr()),end=[Math.sin(ang)*len,-Math.cos(ang)*len*.75+3],mid=[end[0]*.5,end[1]*.75-1],wid=fern?2:3.7;
   if(fern){
    line(c,[[0,1],mid,end],cl[k%2],1.1);
    for(let j=1;j<=6;j++){let f=j/7,xx=end[0]*f,yy=end[1]*(f*(1.5-.5*f))+1,ll=Math.sin(f*Math.PI)*5+.7,dx=Math.cos(ang)*ll,dy=Math.sin(ang)*ll*.65;
     for(let h of[-1,1])poly(c,[[xx,yy+1],[xx+h*dx+end[0]*.035,yy+h*dy-2.3],[xx+h*dx*.54,yy+h*dy-3.4],[xx+end[0]*.07,yy-2.6]],cl[(j+k+(h>0?1:0))%3]);
    }
   }else{const nx=Math.cos(ang)*wid,ny=Math.sin(ang)*wid*.7;
    poly(c,[[0,1],[mid[0]-nx,mid[1]-ny],end,[mid[0]+nx,mid[1]+ny]],cl[(k%2)+1]);
    poly(c,[[0,1],mid,end,[mid[0]+nx,mid[1]+ny]],cl[k%2]);line(c,[[mid[0]-nx,mid[1]-ny],end],cl[3],.8);
   }
  }
 }else if(kind==='flower'){
  oval(c,1,1,9,2.6,'rgba(54,70,55,.22)');for(let k=0;k<8;k++){let bx=(rr()-.5)*18,h=7+rr()*12,lean=2+rr()*5;line(c,[[bx*.3,1],[bx,-h*.52],[bx+lean,-h]],'#658362',1.05);
   let cx=bx+lean,cy=-h,r=.9+rr()*.7;oval(c,cx-r,cy+.5,r,r*.6,'#ddc78b');oval(c,cx+.4,cy-r,r,r*.85,'#efe1b3');oval(c,cx+r,cy+.4,r*1.1,r*.72,'#e3d8a4');oval(c,cx,cy+.4,r*.58,r*.55,'#c3904c');
  }
 }else if(kind==='reed'){
  oval(c,1,0,12,2.2,'rgba(49,81,69,.3)');for(let k=0;k<10;k++){let bx=(rr()-.5)*15,h=8+rr()*19,lean=(rr()-.4)*9;poly(c,[[bx-1,1],[bx+lean*.7,-h*.7],[bx+lean,-h],[bx+lean*.23,-h*.42],[bx+.7,1]],k%3===0?'#9ba96f':k%2?'#5f846c':'#7c956e');if(k<3){line(c,[[bx,0],[bx+lean,-h-3]],'#596f5c',1);line(c,[[bx+lean,-h-3],[bx+lean-.3,-h-7]],'#715c4c',2.3)}}
 }else{
  oval(c,.4,.5,9,2.4,'rgba(50,74,59,.19)');for(let k=0;k<10;k++){let x=(rr()-.5)*16,h=3+rr()*10,lean=1+rr()*5;poly(c,[[x,1],[x+lean,-h],[x+1,-h*.42],[x+1.7,1]],k%4===0?'#b2b47a':k%3?'#7e9b68':'#648561');}
 }c.restore();
}
function foliage(c,b){const cell=125;for(let j=Math.floor((b.t-38)/cell);j<=Math.ceil((b.b+38)/cell);j++)for(let i=Math.floor((b.l-64)/cell);i<=Math.ceil((b.r+64)/cell);i++){
 const rr=rnd((Math.imul(i+100,737819)+Math.imul(j+70,61877)+83968)>>>0),x=(i+rr())*cell,y=(j+rr())*cell;if(x<1080||x>W+10||y<0||y>H||!intersects(b,x,y,70,56))continue;
 const basin=noise(i*.19,j*.24,46),m=(x-2440)**2/750**2+(y/Y-1830)**2/650**2<1,q=(x-1880)**2/580**2+(y/Y-535)**2/520**2<1;
 const nearTrail=Math.abs(y/Y-(1220+80*Math.sin(x*.002)))<70;
 const count=nearTrail?0:basin>.60?3+Math.floor(rr()*4):basin>.48?2:0;
 for(let k=0;k<count;k++){let px=x+(rr()-.5)*75,py=y+(rr()-.5)*29,s=.39+rr()*.31,v=rr(),kind=m?(v<.48?'reed':v<.71?'rosette':'grass'):q?(v<.12?'flower':v<.25?'rosette':'grass'):v<.21?'fern':v<.37?'flower':v<.63?'rosette':'grass';plant(c,px,py,s,kind,rr()*0xffffffff>>>0)}
}}




function projectedEdge(x,sg){return sg<0?up(x):down(x)}
// The mountain is layered like exposed, fractured basalt. The top and bottom
// margins take their shape from the actual playable throat (no rectangular image).
function passage(c,b,art){
 if(b.l>1320)return;
 const floorBase='#465855';
 // Solid western mountain with an aperture. The physical shear face is
 // at x=1060; the geological strata stop at uneven distances inside it.
 c.save();c.beginPath();c.rect(-4000,-5000,5060,11000);c.moveTo(-1600,up(0));c.lineTo(800,up(800));c.lineTo(1060,up(1060));c.lineTo(1060,down(1060));c.lineTo(800,down(800));c.lineTo(-1600,down(0));c.closePath();c.clip('evenodd');
 const face=c.createLinearGradient(0,100,1050,700);face.addColorStop(0,'#1c2b31');face.addColorStop(.48,'#263c3f');face.addColorStop(.75,'#384e4b');face.addColorStop(1,'#637866');
 c.fillStyle=face;c.fillRect(b.l-2,b.t-2,b.r-b.l+4,b.b-b.t+4);
 for(const sg of[-1,1]){
  const levels=[0,10,25,45,73,105,146,197,259,337,430,540,686,865,1115,1420,1900],cols=sg<0?['#405654','#576a60','#374c4d','#526961','#3b5251','#4a635c','#31484b','#405853','#2d4548','#374e4e','#2b4045','#30464a','#263b40','#2b4043','#273c3f','#283e41']:['#8d947c','#677a6e','#546963','#64796a','#425a56','#506860','#3c5352','#425d56','#344c4f','#3c5553','#2e4549','#344c4d','#293f44','#2f4447','#263b40','#2a4044'];
  for(let k=0;k<levels.length-1;k++){
   const off=levels[k],next=levels[k+1],p=[],end=[],g0=[];
   for(let x=-452;x<=1068;x+=16){const n=noise(x*.0045,k*.7,46),m=noise(x*.012,k*.27,145);const e=projectedEdge(x,sg);
    const edgeAt=(h,idx)=>h+Math.min(27,h*.235)*(Math.sin(x*.009+idx*.48)*.49+Math.sin(x*.021+idx*.26)*.17+2.1*(noise(x*.0056,idx*.83,749)-.5));
    const a=e+sg*edgeAt(off,k),d=e+sg*edgeAt(next,k+1);p.push([x,a]);end.push([x,d]);g0.push(n);
   }
   poly(c,p.concat([...end].reverse()),cols[k]);
   line(c,end,sg<0?'rgba(157,170,142,.39)':'rgba(175,184,146,.44)',k<5?1.65:1.1);
   for(let x=-50,seg=0;x<1060;seg++){let rr=rnd(Math.floor(k*571+seg*133+107*sg+3327)),aw=20+rr()*100,e=projectedEdge(x,sg),amp=3+rr()*6,yy=e+sg*lerp(off,next,.37+rr()*.23);if(intersects(b,x,yy,aw+35,23)){
    line(c,[[x,yy],[x+aw*.31,yy+sg*Math.sin(x*.017)*amp],[x+aw*.56,yy+sg*(amp*.5+2)],[x+aw,yy+sg*(1+amp*.2)]],k%2?'rgba(193,187,147,.22)':'rgba(18,41,46,.39)',1.2+rr()*1.5);
   }x+=aw+16+rr()*74;}
  }
  // Angular natural faults split the long rock bands. They are not rows of separate tiles.
  for(const [off,yOff]of [[65,5],[239,16],[518,0],[717,28],[925,10]]){
   const rr=rnd(off*69+(sg+2)*282);let x=off,yy=projectedEdge(x,sg)+sg*yOff,pts=[[x,yy]];
   for(let k=0;k<12;k++){x+=8+rr()*19-(k%4===3?24:0);yy+=sg*(9+rr()*21);pts.push([x,yy]);if(k===4)pts.push([x-4,yy+sg*8])}
   line(c,pts,'rgba(18,34,39,.65)',3.8);line(c,pts.map(([x,y])=>[x+2.1,y-.4]),'rgba(144,156,129,.61)',1.2);
  }
 }
 // Fine shale grain follows the main rock layers.
 for(let j=Math.floor(b.t/10)-1;j<Math.ceil(b.b/10)+1;j++)for(let i=Math.floor(b.l/17)-1;i<Math.min(63,Math.ceil(b.r/17)+1);i++){
  const v=hash(i,j,8646);if(v>.7)continue;const x=(i+hash(i,j,843))*17,y=(j+v)*10;
  line(c,[[x,y],[x+3+v*13,y-1.3-v*1.7]],v>.33?'rgba(177,185,154,.18)':'rgba(7,29,31,.21)',.8);
 }
 // Recessed rear gallery is painted with the previous game's actual HD-2D
 // mine art and cropped only inside solid geometry, never across the play floor.
 if(art['jade-bg']){
  const im=art['jade-bg'];c.save();
  c.beginPath();c.moveTo(-50,-800);c.lineTo(1030,-800);c.lineTo(1030,up(1030)-13);c.lineTo(800,up(800)-17);c.lineTo(-50,up(0)-15);c.closePath();c.clip();
  for(let x=-20;x<1020;x+=16){let a=smooth((1020-x)/230),srcX=(x+20)/1040*im.width,srcW=16/1040*im.width;
   c.globalAlpha=a*.88;c.drawImage(im,srcX,0,srcW,im.height,x,up(x)-340,16.8,329);
  }c.restore();
 }
 // Pale angular crystalline seams occur in deliberate clusters, along faults.
 for(const [xx,wy,sg,k]of [[162,1052,-1,0],[500,1060,-1,1],[718,1312,1,2],[880,978,-1,3],[410,1415,1,4]]){
  const yy=wy*Y;if(!intersects(b,xx,yy,95,59))continue;const rr=rnd(k+319);
  for(let a=0;a<3;a++){let x=xx+(rr()-.5)*58,y=yy+(rr()-.5)*20,p=[[x,y]];for(let j=0;j<4;j++){x+=8+rr()*16;y+=sg*(rr()*8-1);p.push([x,y])}line(c,p,'rgba(29,61,59,.85)',5);line(c,p,k%2?'rgba(205,167,106,.82)':'rgba(135,187,151,.77)',1.8);}
 }
 // On the sheer outside fracture, fragment tops form a broken crest rather
 // than a vertical chain of repeated identical stones.
 for(let j=-3;j<25;j++){
  const rr=rnd(5831+j*531),y=j*80+(rr()-.5)*35,w=16+rr()*84;let p=[[1060-w-20,y-45],[1048-w*.15,y-65],[1060,y-40],[1060,y+56],[1032-w*.2,y+83],[1055-w*.85,y+54]];
  poly(c,p,'rgba(139,154,121,.40)');line(c,[p[0],p[1],p[2]],'rgba(193,193,145,.77)',2);
 }
 c.restore();
 // Muted graded mine-bed, completely feathered into the outdoor material.
 c.save();tunnelOutline(c);c.clip();const floor=c.createLinearGradient(0,0,1060,0);floor.addColorStop(0,'#43534f');floor.addColorStop(.44,'#4b5c54');floor.addColorStop(.71,'rgba(91,105,88,.96)');floor.addColorStop(.88,'rgba(123,132,104,.63)');floor.addColorStop(1,'rgba(144,145,104,0)');c.fillStyle=floor;c.fillRect(-500,565,1600,402);
 // Curved projected ambient occlusion strips with continuous vertices.
 const upper=[];for(let xx=-512;xx<=1064;xx+=8)upper.push([xx,up(xx)]);
 for(let n=19;n>=1;n--){const ramp=n*1.7;{const pp=upper.map(([xx,y])=>[xx,y+ramp*(.73+.27*Math.sin(xx*.009))]);poly(c,upper.concat(pp.reverse()),'rgba(16,33,38,.031)');}}
 c.restore();
 // Scattered crystal outcrops occupy the solid walls and provide real parallax
 // scale cues against the chest sprites. The leaves on the cliff remain low.
 for(const [xx,sg,off,hh,tex]of [[45,-1,14,78,'column0'],[375,-1,14,57,'column0'],[696,-1,21,79,'column0'],[98,1,101,125,'column0'],[491,1,89,80,'column0'],[752,1,132,141,'column2'],[880,1,132,75,'column0']]){
  const edge=projectedEdge(xx,sg),yy=edge+sg*off;if(!intersects(b,xx,yy-hh/2,hh,hh))continue;
  const im=art[tex];if(im){c.save();c.globalAlpha=sg<0?.84:.94;c.drawImage(im,xx-hh*.47,yy-hh,hh*.94,hh);c.restore();}
 }
 // Supports and hanging lanterns are embedded in the actual rear collision band.
 for(const [x,scale]of [[230,.78],[571,.82]]){
  let y=up(x)-2,h=89*scale,w=98*scale;if(!intersects(b,x,y-h*.5,w,h))continue;
  radial(c,x,y-22,110*scale,62*scale,'rgba(236,174,83,.20)','rgba(186,124,62,0)');
  if(art['prop-support'])c.drawImage(art['prop-support'],x-w*.66,y-h*.95,w*1.32,h);
  else{
   for(let s of[-1,1]){let xx=x+s*w*.42;poly(c,[[xx-4,y],[xx+4,y],[xx+3-s*4,y-h*.88],[xx-3-s*4,y-h*.88]],'#69583f');line(c,[[xx-2,y],[xx-1-s*4,y-h*.88]],'#b79460',2.1);line(c,[[xx-s*4,y-h*.60],[xx-s*20,y-h*.92]],'#9b7a4a',5)}
   poly(c,[[x-w*.55,y-h*.94],[x+w*.52,y-h],[x+w*.56,y-h*.91],[x-w*.54,y-h*.83]],'#8b704a');line(c,[[x-w*.55,y-h*.94],[x+w*.52,y-h]],'#d0ac71',2);
   line(c,[[x+6,y-h*.9],[x+6,y-h*.65]],'#373e36',2);poly(c,[[x+2,y-h*.65],[x+9,y-h*.65],[x+11,y-h*.49],[x,y-h*.49]],'#ead39a');
  }
 }
 // The sunlit lip is an overgrown cliff; shrubs have actual stems and
 // height but stand on the unwalkable cliff, never in the player's tunnel.
 for(const sg of[-1,1])for(let k=0;k<5;k++){let rr=rnd(5754+k*1267+sg*17),x=1015+rr()*44,y=projectedEdge(x,sg)+sg*(8+rr()*255);
  if(intersects(b,x,y,37,56))plant(c,x,y,0.72+rr()*.48,rr()>.38?'fern':'rosette',rr()*0xffffffff>>>0);
 }
 // Short timber sleepers merge into weathered earth instead of stopping on a grid line.
 if(b.t<900&&b.b>555)rail(c,b);
 // Low fans of fallen shale spill onto the open slope near the entrance.
 for(const sg of[-1,1])for(let k=0;k<13;k++){
  const rr=rnd(43897+k*697+sg*17),x=1055+rr()*83,y=(sg<0?up(1060):down(1060))+sg*rr()*232;
  if(!intersects(b,x,y,31,16))continue;
  const size=2+rr()*9,p=[[x-size,y],[x-size*.3,y-size*.34],[x+size*.76,y-size*.28],[x+size,y],[x+size*.32,y+size*.23],[x-size*.55,y+size*.13]];
  poly(c,p,'rgba(91,109,95,.76)');line(c,p.slice(0,3),'rgba(192,193,153,.65)',.91);
 }
}
// Shallow drainage channel with irregular connected banks, silt bars and
// weathered reeds. Its bed remains visible because this terrain is walkable.
function marshB(c,b){
 const ox=2430,oy=1855*Y;if(!intersects(b,ox,oy,730,240))return;
 const flow=[[-690,70],[-610,65],[-522,39],[-453,45],[-359,52],[-272,38],[-218,12],[-141,18],[-77,4],[7,-11],[72,-4],[141,-19],[205,-62],[284,-71],[358,-66],[461,-102],[514,-120],[581,-115],[693,-143]].map(([x,y])=>[x+ox,y+oy]);
 let widths=[1,7,15,18,31,40,33,29,42,53,46,31,25,28,32,25,17,12,2];
 let bank=ribbon(c,flow,widths.map(x=>x*1.21),'#94a48b');ribbon(c,flow,widths.map(x=>x*1.09),'#acb29a');
 ribbon(c,flow,widths,'#749996');ribbon(c,flow.map(p=>[p[0],p[1]-.3]),widths.map(w=>w*.78),'#6e928f');
 for(let i=1;i<flow.length-1;i++){let [x,y]=flow[i],w=widths[i],rr=rnd(8771+i*75);
  if(!intersects(b,x,y,130,96))continue;
  for(let k=0;k<28;k++){const xx=x+(rr()-.5)*83,yy=y+(rr()-.5)*w*.98,ww=2+rr()*28;line(c,[[xx,yy],[xx+ww*.73,yy-.2],[xx+ww,yy-.76]],k%3?'rgba(174,199,174,.54)':'rgba(67,117,112,.45)',.7+rr())}
  if(i%2)for(let k=0;k<8;k++){const xx=bank[i][0]+(rr()-.5)*58,yy=bank[i][1]+(rr()-.5)*12;plant(c,xx,yy,.51+rr()*.72,'reed',rr()*0xffffffff>>>0)}
 }
 const bars=[[ox-257,oy+43,59,5],[ox-14,oy-22,49,5],[ox+341,oy-56,58,6]];
 for(const [xx,yy,rx,ry] of bars){let rr=rnd(xx);poly(c,jaggedPatch(xx,yy,rx,ry,rr,20),'#a1b099');for(let k=0;k<4;k++)plant(c,xx+(rr()-.5)*rx,yy+(rr()-.5)*ry,.53+rr()*.31,'reed',rr()*0xffffffff>>>0)}
}
// Instead of a fish-skeleton icon: two separated shoulder plates, the broken
// heart socket, a buried mask and the upper arm of a stone giant at field scale.
function fossilB(c,b){
 const ox=3330,oy=545*Y;if(!intersects(b,ox,oy,555,250))return;
 c.save();c.translate(ox,oy);c.rotate(-.12);
 radial(c,-37,4,405,160,'rgba(66,86,99,.31)','rgba(63,85,102,0)');
 const plate=(p,k,cracks=[])=>{
  const pal=[['#9eaaa4','#bfc2ac','#818f8a'],['#a8afa0','#c8c9b0','#8f9991'],['#97a49c','#b8c0a9','#778e89']];
  let [base,hi,lo]=pal[k%3];poly(c,p.map(([x,y])=>[x+1.6,y+3]),'rgba(69,84,90,.45)');poly(c,p,base);
  let mx=p.reduce((s,v)=>s+v[0],0)/p.length,my=p.reduce((s,v)=>s+v[1],0)/p.length;
  poly(c,[p[0],p[1],p[2],[mx,my]],hi);line(c,p.slice(0,Math.min(4,p.length)),hi,2.1);
  line(c,p.slice(Math.max(3,p.length-4)),lo,2.5);
  c.save();c.beginPath();c.moveTo(...p[0]);p.slice(1).forEach(v=>c.lineTo(...v));c.closePath();c.clip();
  const rr=rnd(423+k);for(let j=0;j<160;j++){const x=mx+(rr()-.5)*380,y=my+(rr()-.5)*135;line(c,[[x,y],[x+rr()*13+1,y-.7]],j%3?'rgba(209,208,181,.44)':'rgba(93,114,106,.53)',.9+rr()*.8)}
  for(const f of cracks){line(c,f,'#708781',2.4);line(c,f.map(([x,y])=>[x+.8,y+.7]),'rgba(205,205,177,.81)',.8)}c.restore();
 };
 plate([[-63,-159],[-10,-183],[45,-167],[58,-137],[39,-102],[-2,-86],[-45,-101],[-69,-126]],1,[[[-62,-139],[-31,-136],[-17,-143],[-9,-163]],[[19,-160],[10,-144],[21,-133],[7,-113]]]);
 // Its eyes are geological recesses under a fractured brow, not UI or loot.
 poly(c,[[-49,-136],[-23,-132],[-10,-121],[-29,-124],[-48,-127]],'#727f7d');poly(c,[[7,-125],[31,-134],[49,-138],[40,-126],[13,-117]],'#707e79');poly(c,[[-8,-129],[3,-128],[7,-111],[-8,-108],[-16,-113]],'#b4b8a3');
 plate([[-241,-76],[-202,-94],[-137,-90],[-62,-59],[-64,-31],[-92,-16],[-173,-24],[-225,-42]],4,[[[-198,-91],[-186,-61],[-166,-56],[-172,-29]]]);
 plate([[59,-57],[137,-90],[191,-84],[238,-57],[203,-31],[136,-21],[98,-25],[62,-39]],2,[[[145,-87],[144,-63],[120,-48],[122,-29]]]);
 plate([[-112,-23],[-71,-39],[-38,-33],[-55,-1],[-82,25],[-117,33],[-146,15]],5);plate([[54,-29],[87,-36],[146,-17],[162,8],[132,28],[90,22],[60,5]],3);
 plate([[-135,37],[-104,27],[-54,28],[-19,48],[-40,69],[-96,77],[-150,63],[-158,48]],7);
 plate([[38,39],[87,27],[126,37],[142,53],[123,67],[64,65],[18,54]],8);
 // A missing keystone gives this carcass a visible heart-shaped void.
 const hole=[[-40,-21],[-22,-40],[-5,-28],[14,-39],[40,-20],[36,2],[0,30],[-39,1]];poly(c,hole,'#768c84');line(c,hole.slice(0,5),'#9eaa97',5);line(c,hole.slice(4),'#bdc2a7',3);poly(c,[[-23,-13],[-12,-23],[-1,-16],[11,-22],[21,-10],[16,2],[-2,15],[-21,-1]],'#677f79');
 // Broken shoulder and hand lie on an oblique line, well apart.
 plate([[-267,-60],[-240,-56],[-219,-28],[-238,6],[-271,15],[-303,1],[-306,-29]],13);
 plate([[-323,0],[-298,-8],[-268,10],[-290,34],[-332,57],[-351,45]],17);
 plate([[-362,39],[-337,42],[-326,64],[-350,79],[-388,86],[-401,70]],16);
 for(let i=0;i<4;i++){let x=-383-i*5,y=72+i*7;plate([[x-1,y],[x-11,y-6],[x-39-i*4,y+1],[x-45-i*6,y+8],[x-34,y+13],[x-12,y+8]],20+i)}
 c.restore();
}

// Actual entrance / saddle / quarry geology. All planar paint on walkable
// surfaces, never a fake cliff, pickup, trunk, or ledge. Existing iron saddle
// locations establish the bedding direction; the two erosion trails stay clear.
function paintGroundAprons(c,b){
 const fields=[
   {x:1210,y:1200*Y,rx:360,ry:175,angle:-.16,col:[133,132,111],seed:90},
   {x:1380,y:1210*Y,rx:200,ry:92,angle:.26,col:[113,130,123],seed:220},
   {x:1260,y:1540*Y,rx:225,ry:108,angle:-.2,col:[130,125,110],seed:519},
   {x:1930,y:1445*Y,rx:414,ry:206,angle:.06,col:[133,116,91],seed:762},
   {x:2630,y:1290*Y,rx:340,ry:212,angle:.18,col:[104,133,127],seed:1081}
 ];
 for(const q of fields){
  if(!intersects(b,q.x,q.y,q.rx+45,q.ry+50))continue;
  const rr=rnd(q.seed),cv=makeSurface(Math.ceil(q.rx*2.55),Math.ceil(q.ry*2.55)),g=cv.getContext('2d');
  g.translate(cv.width/2,cv.height/2);
  // One continuous erosion apron. Low relief fractured cells have close
  // packed shared edges, rather than disconnected slabs or bands.
  const DX=43,DY=26,pts=[];
  for(let j=-Math.ceil(q.ry*1.25/DY);j<=Math.ceil(q.ry*1.25/DY);j++)for(let i=-Math.ceil(q.rx*1.25/DX);i<=Math.ceil(q.rx*1.25/DX);i++)
    pts.push([(i+(rr()-.5)*.88)*DX,(j+(rr()-.5)*.95)*DY]);
  for(const [px,py] of pts){
   if((px/q.rx)**2+(py/q.ry)**2>1.45)continue;
   let verts=[[px-DX*1.5,py-DY*1.5],[px+DX*1.5,py-DY*1.5],[px+DX*1.5,py+DY*1.5],[px-DX*1.5,py+DY*1.5]];
   for(const [x,y] of pts){
    const dx=x-px,dy=y-py,dist=dx*dx+dy*dy;if(!dist||dist>DX*DX*13)continue;
    const val=p=>(p[0]-px)*dx+(p[1]-py)*dy-dist*.5,next=[];
    for(let i=0;i<verts.length;i++){
     const v=verts[i],u=verts[(i+1)%verts.length],dv=val(v),du=val(u);
     if(dv<=0)next.push(v);
     if((dv<=0)!==(du<=0)){const t=dv/(dv-du);next.push([lerp(v[0],u[0],t),lerp(v[1],u[1],t)]);}
    }verts=next;if(!verts.length)break;
   }
   if(verts.length<3)continue;
   const n=(rr()-.5)*23,base=q.col.map((v,i)=>v+n*[1,.84,.62][i]),sh=base.map(v=>v-8),hi=base.map(v=>v+6),path=verts.map(([x,y])=>[lerp(x,px,.022),lerp(y,py,.022)]);
   poly(g,path,color(...sh,1));g.save();g.beginPath();path.forEach((v,i)=>i?g.lineTo(...v):g.moveTo(...v));g.closePath();g.clip();
   const grad=g.createLinearGradient(px-10,py-15,px+10,py+15);grad.addColorStop(0,color(...hi,1));grad.addColorStop(.46,color(...base,1));grad.addColorStop(1,color(...sh,1));g.fillStyle=grad;g.fillRect(px-DX*2,py-DY*2,DX*4,DY*4);
   for(let j=0;j<7;j++){const x=px+(rr()-.5)*DX*1.5,y=py+(rr()-.5)*DY*1.3,l=2+rr()*10;line(g,[[x,y],[x+l*.6,y-.4],[x+l,y-.9]],j%3?'rgba(199,195,159,.20)':'rgba(56,72,66,.18)',.62+rr()*.45);}
   g.restore();
   // Hairline seams and restrained upper edge reflected light, no thick outlines.
   line(g,path.concat([path[0]]),'rgba(52,69,63,.23)',.75);
   line(g,path.slice(0,Math.min(3,path.length)),'rgba(206,199,166,.23)',.7);
  }
  // The exposed sheet feathers into actual moss ground, ragged but continuous.
  g.globalCompositeOperation='destination-in';g.save();g.scale(q.rx,q.ry);
  const mask=g.createRadialGradient(0,0,.40,0,0,1.13);mask.addColorStop(0,'rgba(0,0,0,.70)');mask.addColorStop(.60,'rgba(0,0,0,.57)');mask.addColorStop(.82,'rgba(0,0,0,.26)');mask.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=mask;g.fillRect(-1.4,-1.4,2.8,2.8);g.restore();
  c.save();c.translate(q.x,q.y);c.rotate(q.angle);c.drawImage(cv,-cv.width/2,-cv.height/2);c.restore();
 }
}
// The two silhouette shoulders at the mine mouth are the real impassable
// rock mass. Paint substantial fractured planes inside that mask only. Warm
// outer surfaces and cool recessed planes give a true foreground/rear reading
// without adding full-screen postprocess, projection changes or occluders.
function paintThreshold(c,b){
 if(b.r<740||b.l>1420)return;
 // Shadow opens toward the sunlit apron and is feathered; the silhouette
 // and all physically impassable area are constrained by the actual mask.
 for(const sg of [-1,1])radial(c,1080,projectedEdge(1060,sg)+sg*32,162,104,'rgba(24,44,47,.28)','rgba(39,60,58,0)');
 c.save();c.beginPath();c.rect(-4000,-5000,5060,11000);c.moveTo(-1600,up(0));c.lineTo(800,up(800));c.lineTo(1060,up(1060));c.lineTo(1060,down(1060));c.lineTo(800,down(800));c.lineTo(-1600,down(0));c.closePath();c.clip('evenodd');
 // One tall eroded basalt shoulder each side, fracture faces run diagonally
 // into the mountain. Many small tonal facets share a single organic mass.
 for(const sg of [-1,1]){
  const rim=projectedEdge(1060,sg),rr=rnd(247+(sg+1)*173);
  const q=(x,y)=>[1060+x,rim+sg*y];
  const mass=[q(-179,4),q(-157,33),q(-177,59),q(-143,101),q(-158,146),q(-120,195),q(-135,261),q(-65,347),q(0,369),q(0,0)];
  const grad=c.createLinearGradient(884,rim,1060,rim+sg*205);
  grad.addColorStop(0,sg<0?'#263e42':'#3f5553');grad.addColorStop(.59,sg<0?'#3b5353':'#5c7061');grad.addColorStop(1,sg<0?'#617267':'#7b8471');poly(c,mass,grad);
  c.save();c.beginPath();mass.forEach((v,i)=>i?c.lineTo(...v):c.moveTo(...v));c.closePath();c.clip();
  const planes=[
   [[-173,7],[-128,11],[-102,80],[-135,105],[-177,58]],
   [[-128,11],[-65,25],[-56,92],[-102,80]],
   [[-65,25],[0,0],[0,83],[-56,92]],
   [[-135,105],[-102,80],[-69,124],[-92,190],[-157,150]],
   [[-102,80],[-56,92],[-19,154],[-69,124]],
   [[-56,92],[0,83],[0,171],[-19,154]],
   [[-92,190],[-69,124],[-19,154],[-41,235],[-119,222]],
   [[-19,154],[0,171],[0,247],[-41,235]],
   [[-119,222],[-41,235],[-29,312],[-67,348],[-141,267]],
   [[-41,235],[0,247],[0,369],[-67,348],[-29,312]]
  ];
  for(let k=0;k<planes.length;k++){
   const path=planes[k].map(v=>q(...v)),t=(rr()-.5)*26,base=sg<0?[52,74,73]:[79,98,85],rgb0=base.map((v,i)=>v+t*[1,.8,.63][i]+(k%3===2?11:0));
   const g=c.createLinearGradient(path[0][0],path[0][1],path[2][0],path[2][1]);g.addColorStop(0,color(...rgb0.map(v=>v+13),1));g.addColorStop(.53,color(...rgb0,1));g.addColorStop(1,color(...rgb0.map(v=>v-10),1));poly(c,path,g);
   line(c,path.slice(0,3),'rgba(170,179,148,.30)',1.2);line(c,path.slice(2),'rgba(19,43,46,.39)',1.5);
   c.save();c.beginPath();path.forEach((v,i)=>i?c.lineTo(...v):c.moveTo(...v));c.closePath();c.clip();
   const xs=path.map(v=>v[0]),ys=path.map(v=>v[1]),minX=Math.min(...xs),minY=Math.min(...ys),maxX=Math.max(...xs),maxY=Math.max(...ys);
   for(let j=0;j<85;j++){const x=lerp(minX,maxX,rr()),y=lerp(minY,maxY,rr()),l=4+rr()*15;line(c,[[x,y],[x+l*.38,y+sg*1.2],[x+l,y+sg*3.7]],j%4?'rgba(168,181,154,.13)':'rgba(18,41,43,.18)',.65+rr()*.3);}
   c.restore();
  }
  // Lichen on the sunward seams, small clustered low greens, no repeated bright teeth.
  for(let k=0;k<22;k++){const x=976+rr()*79,y=rim+sg*(22+rr()*270);if(rr()>.55)continue;radial(c,x,y,8+rr()*10,4+rr()*6,'rgba(137,161,112,.40)','rgba(133,155,106,0)');if(k%4===0)plant(c,x,y,.35+rr()*.28,'fern',(rr()*0xffffffff)>>>0);}
  c.restore();
 }
 c.restore();
}

function paintFieldMaterial(c,b,art){
 const im=art['ground-paint-original'];if(!im)return;
 // Intentionally overlapping nonrepeating broad geographical material patches.
 // The real playable ground remains flat and unobstructed; no height encoded.
 const patches=[
  [1225,1200*Y,630,365,-.12,.68,'source-over'],
  [1540,580*Y,610,340,.31,.76,'soft-light'],
  [1900,1445*Y,650,370,.18,.67,'soft-light'],
  [2470,900*Y,680,382,-.49,.73,'soft-light'],
  [2770,1840*Y,700,440,.53,.63,'soft-light'],
  [3330,550*Y,640,330,-.41,.68,'soft-light'],
  [3770,1370*Y,660,430,.29,.72,'soft-light'],
  [1500,2020*Y,610,290,-.24,.68,'soft-light'],
  [2520,300*Y,670,280,.26,.68,'soft-light']
 ];
 for(let i=0;i<patches.length;i++){
  const [x,y,rx,ry,angle,alpha,mode]=patches[i];if(!intersects(b,x,y,rx+110,ry+110))continue;
  const cv=makeSurface(Math.ceil(rx*2),Math.ceil(ry*2)),g=cv.getContext('2d');g.translate(cv.width/2,cv.height/2);
  // Crop/rotate once per authored material zone, then feather its boundaries.
  const step=385,dim=620;
  for(let iy=-Math.ceil(ry/step);iy<=Math.ceil(ry/step);iy++)for(let ix=-Math.ceil(rx/step);ix<=Math.ceil(rx/step);ix++){
   const sw=makeSurface(dim,dim),sg=sw.getContext('2d');sg.translate(dim/2,dim/2);sg.rotate(angle+(ix+iy)*.14);
   sg.drawImage(im,-dim*.8,-dim*.8,dim*1.6,dim*1.6);
   sg.globalCompositeOperation='destination-in';const f=sg.createRadialGradient(0,0,dim*.20,0,0,dim*.5);f.addColorStop(0,'rgba(0,0,0,1)');f.addColorStop(.6,'rgba(0,0,0,.84)');f.addColorStop(1,'rgba(0,0,0,0)');sg.fillStyle=f;sg.fillRect(-dim,-dim,dim*2,dim*2);
   const jx=(hash(ix,iy,i+50)-.5)*60,jy=(hash(ix,iy,i+81)-.5)*46;g.drawImage(sw,ix*step+jx-dim/2,iy*step+jy-dim/2);
  }
  g.globalCompositeOperation='destination-in';g.save();g.scale(rx,ry);
  const mask=g.createRadialGradient(0,0,.26,0,0,1);mask.addColorStop(0,'rgba(0,0,0,1)');mask.addColorStop(.52,'rgba(0,0,0,.96)');mask.addColorStop(.74,'rgba(0,0,0,.66)');mask.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=mask;g.fillRect(-1,-1,2,2);g.restore();
  c.save();c.globalAlpha=alpha;c.globalCompositeOperation=mode;c.drawImage(cv,x-rx,y-ry);c.restore();
 }
}
function paintCliffMaterial(c,b,art){
 const im=art['cliff-paint-original'];if(!im||b.r<450||b.l>1060)return;
 c.save();c.beginPath();c.rect(-4000,-5000,5060,11000);c.moveTo(-1600,up(0));c.lineTo(800,up(800));c.lineTo(1060,up(1060));c.lineTo(1060,down(1060));c.lineTo(800,down(800));c.lineTo(-1600,down(0));c.closePath();c.clip('evenodd');
 // Distinct sections from the original cliff painting, placed on the actual
 // rear/foreground impassable shoulders only, never covering moving actors.
 const patches=[
  {x:530,y:up(1060)-345,w:540,h:404,sx:270,sy:30,sw:1402,sh:830,alpha:.95,sg:-1},
  {x:490,y:down(800)-86,w:580,h:604,sx:0,sy:65,sw:1260,sh:870,alpha:.91,sg:1}
 ];
 for(const q of patches){
  if(!intersects(b,q.x+q.w/2,q.y+q.h/2,q.w/2+5,q.h/2+5))continue;
  const cv=makeSurface(q.w,q.h),g=cv.getContext('2d');g.drawImage(im,q.sx,q.sy,q.sw,q.sh,0,0,q.w,q.h);
  g.globalCompositeOperation='destination-in';
  const fade=g.createLinearGradient(0,0,q.w,0);fade.addColorStop(0,'rgba(0,0,0,0)');fade.addColorStop(.24,'rgba(0,0,0,.52)');fade.addColorStop(.55,'rgba(0,0,0,.96)');fade.addColorStop(1,'rgba(0,0,0,1)');g.fillStyle=fade;g.fillRect(0,0,q.w,q.h);
  const endFade=g.createLinearGradient(0,0,0,q.h);
  if(q.sg<0){endFade.addColorStop(0,'rgba(0,0,0,0)');endFade.addColorStop(.24,'rgba(0,0,0,1)');endFade.addColorStop(1,'rgba(0,0,0,1)');}
  else{endFade.addColorStop(0,'rgba(0,0,0,1)');endFade.addColorStop(.82,'rgba(0,0,0,1)');endFade.addColorStop(1,'rgba(0,0,0,0)');}
  g.fillStyle=endFade;g.fillRect(0,0,q.w,q.h);
  c.globalAlpha=q.alpha;c.drawImage(cv,q.x,q.y);
 }
 c.restore();
}

// Real vertical mountain cut casts a soft shadow toward the field and has
// a narrow dark return face inside the authored impassable geometry. This
// binds the original painted relief to the actual edge, rather than reading
// as a hard pasted rectangular image. Purely baked light.
function paintCliffEdge(c,b){
 if(b.r<1000||b.l>1160)return;
 for(const sg of [-1,1]){
  const y=projectedEdge(1060,sg),r=340;
  c.save();c.beginPath();c.rect(1060,sg<0?y-r:y,82,r);c.clip();
  const sh=c.createLinearGradient(1060,0,1142,0);sh.addColorStop(0,'rgba(22,44,45,.41)');sh.addColorStop(.45,'rgba(29,57,52,.18)');sh.addColorStop(1,'rgba(29,57,52,0)');c.fillStyle=sh;c.fillRect(1060,sg<0?y-r:y,82,r);c.restore();
  c.save();c.beginPath();c.rect(1024,sg<0?y-r:y,36,r);c.clip();
  const grad=c.createLinearGradient(1024,0,1060,0);grad.addColorStop(0,'rgba(47,67,65,0)');grad.addColorStop(.46,'rgba(36,59,58,.17)');grad.addColorStop(1,'rgba(19,41,43,.61)');c.fillStyle=grad;c.fillRect(1024,sg<0?y-r:y,36,r);c.restore();
 }
}

// The collision mouth is a straight cut at x=1060 and the playable aperture
// widens from x800. Preserve those true base edges. The irregular alpha
// silhouettes are separate elevated rock masses fitted wholly to the solid
// side, not a rectangular photograph clipped at the collision boundary.
function paintPortalMass(c,b,art){
 if(b.r<500||b.l>1180)return;
 const im=art['cliff-paint-original'],gnd=art['ground-paint-original'];
 const slope=.45*Y;
 // Substrate on the solid side: lower fractured rock shelf joins the
 // sculptural shoulders to the exact collision contact, not a pasted wall.
 c.save();c.beginPath();c.rect(-4000,-5000,5060,11000);c.moveTo(-1600,up(0));c.lineTo(800,up(800));c.lineTo(1060,up(1060));c.lineTo(1060,down(1060));c.lineTo(800,down(800));c.lineTo(-1600,down(0));c.closePath();c.clip('evenodd');
 if(gnd){
  for(const sg of [-1,1]){
   const y=projectedEdge(1060,sg);
   const cv=makeSurface(300,460),g=cv.getContext('2d');g.drawImage(gnd,0,0,300,460);
   g.fillStyle=sg<0?'rgba(24,50,53,.46)':'rgba(38,55,48,.34)';g.fillRect(0,0,300,460);
   g.globalCompositeOperation='destination-in';const f=g.createLinearGradient(0,0,300,0);f.addColorStop(0,'rgba(0,0,0,0)');f.addColorStop(.34,'rgba(0,0,0,.80)');f.addColorStop(.66,'rgba(0,0,0,.67)');f.addColorStop(.90,'rgba(0,0,0,.24)');f.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=f;g.fillRect(0,0,300,460);
   c.drawImage(cv,760,sg<0?y-370:y-85);
  }
 }
 // Real low outer foot, inside x<=1060, varies in silhouette but maintains
 // a continuous contact against the true straight physical cut.
 for(const sg of [-1,1]){
  const rim=projectedEdge(1060,sg),rr=rnd(916+(sg+1)*101);
  const path=[],inner=[];for(let j=0;j<=14;j++){const y=rim+sg*(j*25),inset=22+rr()*62;path.push([1059-rr()*25,y+sg*(rr()-.5)*9]);inner.push([1060-inset,y+sg*(rr()-.5)*13]);}
  const p=path.concat(inner.reverse());poly(c,p,sg<0?'rgba(35,59,59,.26)':'rgba(57,75,62,.23)');
  // irregular small angular geological faces are kept inside the nonwalkable
  // foot and not rendered as collectible stones.
  for(let j=0;j<10;j++){const y=rim+sg*(16+j*34+rr()*15),len=12+rr()*40,x=1060-len*1.1;
   poly(c,[[x-15,y+sg*8],[x,y-sg*9],[1059-rr()*12,y-sg*6],[1059-rr()*9,y+sg*13],[x+len*.45,y+sg*21]],sg<0?'rgba(85,111,102,.31)':'rgba(117,126,96,.31)');
   }
 }
 // Deep rear shoulder: alpha silhouette braces the aperture. The shear maps
 // its lowest image coordinate to the real sloped corridor edge, not to a
 // clipping rectangle. Foreground mass uses the same actual slope but is
 // raised away from the walkable area, so no actor gets falsely occluded.
 const rear=art['portal-shoulder-0'],front=art['portal-shoulder-1'];
 if(rear){
  c.save();c.transform(1,-slope,0,1,790,up(800)-320-4);c.drawImage(rear,0,0,268,320);c.restore();
 }
 if(front){
  c.save();c.transform(1,slope,0,1,790,down(800)+4);c.drawImage(front,0,0,268,276);c.restore();
 }
 c.restore();
 // Continuous contact AO follows the REAL ground edge of the mouth.
 // No rectangle, polygon strip, or fake opacity plane: one offline
 // world-space distance field of the actual authored projected boundary.
 paintMouthContact(c,b);
 // Warmth from the actual opening: local baked light, not postprocess.
 radial(c,1070,1200*Y,210,104,'rgba(239,206,142,.075)','rgba(239,206,142,0)');
}

export function mineProjectedBounds(x){return {upper:up(x),lower:down(x),exit:1060};}
function paintMineRecess(c,b,art,authored){
 if(b.l>1060)return;
 // Offscreen authoring only. Blend the older cavern interior behind the
 // opaque irregular shoulder and leave the real aperture ground connected.
 const X=-650,T=-830,W=1710,H=2500,cv=makeSurface(W,H),g=cv.getContext('2d');
 g.translate(-X,-T);if(!authored?.(g,b,art,{up,down,railY}))passage(g,b,art);
 g.globalCompositeOperation='destination-in';
 const f=g.createLinearGradient(675,0,1058,0);f.addColorStop(0,'rgba(0,0,0,1)');f.addColorStop(.25,'rgba(0,0,0,.98)');f.addColorStop(.56,'rgba(0,0,0,.60)');f.addColorStop(.82,'rgba(0,0,0,.18)');f.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=f;g.fillRect(X,T,W,H);
 c.drawImage(cv,X,T);
}

function paintMouthContact(c,b){
 // Actual tunnel footprint projected by PY; both sloping aperture edges and
 // east-facing sides are continuous segments at the real collision cut.
 const X=600,R=1150,T=Math.max(-830,Math.floor(b.t)-80),B=Math.min(H+750,Math.ceil(b.b)+80),cw=R-X,ch=B-T;
 if(ch<=0||b.r<X||b.l>R)return;
 const seg=[
  [[-650,up(0)],[800,up(800)]],[[800,up(800)],[1060,up(1060)]],
  [[-650,down(0)],[800,down(800)]],[[800,down(800)],[1060,down(1060)]],
  [[1060,-1000],[1060,up(1060)]],[[1060,down(1060)],[1060,H+1000]]
 ].map(([a,z])=>{const dx=z[0]-a[0],dy=z[1]-a[1];return [a[0],a[1],dx,dy,dx*dx+dy*dy]});
 const cv=makeSurface(cw,ch),g=cv.getContext('2d'),im=g.createImageData(cw,ch),d=im.data;
 for(let j=0;j<ch;j++)for(let i=0;i<cw;i++){
  const x=X+i+.5,y=T+j+.5;let ds=Infinity;
  for(const [ax,ay,dx,dy,l2] of seg){const t=clamp(((x-ax)*dx+(y-ay)*dy)/l2),ex=x-ax-t*dx,ey=y-ay-t*dy;ds=Math.min(ds,ex*ex+ey*ey);}
  // Same value at d=0 on either side. The shadow narrows on the rock,
  // widens on the actual ground, and has compact smooth support.
  const solid=x<1060&&(y<up(x)||y>down(x)),sigma=solid?11:24;
  const t=Math.sqrt(ds)/(sigma*3.25),alpha=(1-smooth(t))*Math.exp(-ds/(2*sigma*sigma))*.235*smooth((x-610)/195);
  if(alpha<1/255)continue;const k=(j*cw+i)*4;d[k]=25;d[k+1]=43;d[k+2]=42;d[k+3]=Math.round(255*alpha);
 }
 g.putImageData(im,0,0);c.drawImage(cv,X,T);
}
