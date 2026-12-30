// One stone-faced persistent core, not an invented attached plate. The
// assembled skin is permitted only where real retained mineral geometry
// meets the core. An actual lost brow/chest leaves its real exposed crystal.
export function stoneHeadContact(a,pieces){
 if(!a.n||!Number.isFinite(a.hz))return false;
 const x=a.coreX??a.x,y=a.coreY??a.y,z=a.hz,rad=10*(a.coreScale??1);
 return pieces.some(r=>r.owner===a.id&&!r.special&&r.pieceSize>0&&
   (a.form===3?r.segment===0||r.segment===1:r.region===2||r.region===8||r.region===9)&&
   Math.hypot(r.x-x,r.y-y,r.z-z)<=rad+r.pieceSize*.48);
}
// Shape of the persistent actual core surface. All vertices stay inside its
// unit spherical envelope. The different assembled bodies provide the real
// larger shells; these silhouettes do not extend their collision geometry.
// Eye emission belongs to actual retained HEAD mineral(s), not a permanent
// floating jewel. A disconnected/lost/foreign/shot plate has no host entry.
export function headSurfaceHosts(a,pieces){
 if(!a.n)return {hosts:[],visible:new Map()};
 const x=a.coreX??a.x,y=a.coreY??a.y,z=a.hz,R=10*(a.coreScale??1);
 const bx=a.bodyX??a.fx??1,by=a.bodyY??a.fy??0,fx=a.faceX??a.fx??bx,fy=a.faceY??a.fy??by;
 const rows=pieces.filter(r=>r.owner===a.id&&!r.special&&r.pieceSize>0&&
   (a.form===3?r.segment===0:r.region===9)).map(r=>({r,gap:Math.hypot(r.x-x,r.y-y,r.z-z)-R-r.pieceSize*.48,side:(r.x-x)*by-(r.y-y)*bx})).filter(q=>q.gap<=0).sort((u,v)=>u.gap-v.gap||u.r.serial-v.r.serial);
 let hosts=[];
 if(rows.length){
   if(a.form===3)hosts=[rows.find(q=>q.r.slot===0)??rows[0]];
   else if(a.form===1||a.form===2){const left=rows.find(q=>q.side<0),right=rows.find(q=>q.side>=0);hosts=[left,right].filter(Boolean);}
   else hosts=[rows[0]];
 }
 const visible=new Map();
 if(fy>=.35){for(const q of hosts)visible.set(q.r.id,{count:hosts.length===1?2:1,side:0});}
 else if(fy>-.65&&Math.abs(fx)>.45&&hosts.length){
   // Only the nearer actual head surface shows its lateral eye. Normal
   // actor/part depth still handles any occlusion by actual rocks/terrain.
   const q=hosts.slice().sort((u,v)=>(v.r.y+.62*v.r.z)-(u.r.y+.62*u.r.z)||u.r.serial-v.r.serial)[0];visible.set(q.r.id,{count:1,side:Math.sign(fx)});
 }
 return {hosts:hosts.map(q=>q.r.id),visible};
}
export function paintOwnedHeadEye(q,a,w,h,wet,poly){
 if(!q)return;
 const c=a.id===0?[1,.64,.13]:a.id===1?[.86,.29,.88]:a.rank>=65?[1,.27,.21]:[.38,.75,.92],
   alpha=Math.max(.45,wet),n=q.count===2?[-.20,.20]:[q.side*.13],squint=a.hit>0?.62:1;
 for(const u of n){const x=u*w,y=.095*h,ww=(q.count===2?.14:.25)*w,hh=.17*h;
   poly([[x-ww,y-hh*.62],[x+ww*.88,y-hh*.9],[x+ww,y+hh*.55],[x-ww*.80,y+hh*.75]],[.055,.066,.062,.98*alpha]);
   poly([[x-ww*.72,y-hh*.18],[x+ww*.66,y-hh*.39],[x+ww*.51,y+hh*.32*squint],[x-ww*.57,y+hh*.40*squint]],[...c,.98*alpha]);
   poly([[x-ww*.27,y-hh*.02],[x+ww*.25,y-hh*.18],[x+ww*.19,y+hh*.08],[x-ww*.19,y+hh*.13]],[1,.94,.73,.88*alpha]);
 }
}
const PROFILES=[
 {side:.67,front:.57,back:.48,nose:.44,top:.59,bottom:.54}, // cragged human brow
 {side:.65,front:.76,back:.48,nose:.43,top:.48,bottom:.49}, // blunt mammal muzzle
 {side:.79,front:.58,back:.45,nose:.56,top:.32,bottom:.35}, // low arachnid mask
 {side:.69,front:.82,back:.43,nose:.31,top:.37,bottom:.35}, // tapered serpent wedge
];
const unit=p=>{const d=Math.hypot(...p);return d>1?p.map(v=>v/d):p;},mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t),dot=(a,b)=>a.reduce((x,v,i)=>x+v*b[i],0),sub=(a,b)=>a.map((x,i)=>x-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function stoneHeadMesh(form){
 const p=PROFILES[form]??PROFILES[0],xy=[[-p.nose,p.front],[p.nose,p.front],[p.side,p.front*.20],[p.side*.88,-p.back*.75],[p.side*.40,-p.back],[-p.side*.48,-p.back],[-p.side*.92,-p.back*.68],[-p.side,p.front*.18]],
 ring=(k,z)=>xy.map(([s,f],i)=>unit([s*k,f*k,z+(i===3||i===7?.025:0)])),mid=ring(1,.035),top=ring(.73,p.top),low=ring(.79,-p.bottom),faces=[];
 for(let i=0;i<8;i++){const j=(i+1)%8;faces.push({p:[top[i],top[j],mid[j],mid[i]],upper:true});faces.push({p:[mid[i],mid[j],low[j],low[i]],eye:i===0,eyeSide:i===1?1:i===7?-1:0});}
 faces.push({p:top,upper:true},{p:low});return faces;
}
const rgb=(v)=>`rgb(${v.map(x=>Math.max(0,Math.min(255,Math.round(x)))).join(',')})`;
export function paintStoneHead(g,form,palette,d,expression,texture=null,showEyes=true){
 const a=d*Math.PI/4,fx=Math.cos(a),fy=Math.sin(a),world=([s,f,z])=>[s*fy+f*fx,-s*fx+f*fy,z],project=p=>{const x=world(p);return[32+x[0]*30,32+(x[1]*.62-x[2])*29];},camera=[0,1,.62],light=[-.58,-.32,.75],faces=[];
 for(const f of stoneHeadMesh(form)){const w=f.p.map(world),c=w.reduce((s,p)=>s.map((v,i)=>v+p[i]/w.length),[0,0,0]);let n=cross(sub(w[1],w[0]),sub(w[2],w[0]));if(dot(n,c)<0)n=n.map(x=>-x);const l=Math.hypot(...n)||1;n=n.map(x=>x/l);if(dot(n,camera)<=-1e-8)continue;faces.push({...f,depth:dot(c,camera),shade:.52+Math.max(0,dot(n,light))*.48});}
 faces.sort((a,b)=>a.depth-b.depth);
 const path=pts=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();};
 for(const f of faces){const pts=f.p.map(project),minX=Math.min(...pts.map(q=>q[0])),maxX=Math.max(...pts.map(q=>q[0])),minY=Math.min(...pts.map(q=>q[1])),maxY=Math.max(...pts.map(q=>q[1]));if(maxX-minX<.1||maxY-minY<.1)continue;
  const col=[108,111,105].map(x=>x*f.shade),grad=g.createLinearGradient(minX,minY,maxX,maxY);grad.addColorStop(0,rgb(col.map(x=>x*1.20+8)));grad.addColorStop(1,rgb(col.map(x=>x*.83)));path(pts);g.fillStyle=grad;g.fill();
  if(texture){g.save();g.clip();g.globalAlpha=.67;g.drawImage(texture,0,0,64,64);g.restore();g.save();path(pts);g.clip();g.fillStyle=`rgba(23,30,30,${Math.max(0,(1-f.shade)*.46)})`;g.fillRect(minX,minY,maxX-minX,maxY-minY);g.restore();}
  // Actual core surface edges, not independent glowing fragments.
  path(pts);g.strokeStyle=rgb(col.map(x=>x*.65));g.lineWidth=.65;g.stroke();
  if(f.upper){g.beginPath();g.moveTo(pts[0][0],pts[0][1]);g.lineTo(pts[1][0],pts[1][1]);g.strokeStyle='rgba(213,209,186,.34)';g.lineWidth=.80;g.stroke();}
  const frontEyes=fy>=.5&&f.eye,sideEye=Math.abs(fx)>.7&&Math.abs(fy)<.5&&f.eyeSide===Math.sign(-fx);
  if(showEyes&&(frontEyes||sideEye)){
   // A shallow angular recess cut in this single existing facet. Eye slits
   // are projected on its real local plane and disappear when it faces away.
   const at=(u,v)=>project(mix(mix(f.p[0],f.p[1],u),mix(f.p[3],f.p[2],u),v));
   for(const side of frontEyes?[-1,1]:[f.eyeSide]){const u=sideEye?(side<0?.71:.29):side<0?.27:.73,w=sideEye?.22:form===3?.15:form===1?.16:.19,close=expression===1?.13:expression===2?.23:.32,eye=[at(u-w,.20),at(u+w,.13),at(u+w*.86,.53),at(u-w*.84,.58)];path(eye);g.fillStyle='#202326';g.fill();
    const slit=[at(u-w*.67,.29),at(u+w*.68,.24),at(u+w*.50,.24+close),at(u-w*.49,.29+close)];path(slit);g.fillStyle=palette.mid;g.fill();g.beginPath();g.moveTo(...at(u-w*.32,.31));g.lineTo(...at(u+w*.31,.28));g.strokeStyle=palette.light;g.lineWidth=.85;g.stroke();}
  }
 }
}
