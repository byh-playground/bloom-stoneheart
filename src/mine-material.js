// Offline-only authored mine art. No gameplay, per-frame paint or new collider.
// All ground/solid masks derive from the existing exact tunnel geometry passed
// by landscape.js. The final image is baked into the existing world atlas.
const X=-650,T=-830,R=1060,B=1670;
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
const make=(w,h)=>typeof OffscreenCanvas!=="undefined"?new OffscreenCanvas(w,h):Object.assign(document.createElement("canvas"),{width:w,height:h});
function path(c,points){c.beginPath();for(let i=0;i<points.length;i++){const[x,y]=points[i];if(i)c.lineTo(x,y);else c.moveTo(x,y);}c.closePath();}
function fill(c,points,col){path(c,points);c.fillStyle=col;c.fill();}
function line(c,points,col,w=1){if(points.length<2)return;c.beginPath();for(let i=0;i<points.length;i++){const[x,y]=points[i];if(i)c.lineTo(x,y);else c.moveTo(x,y);}c.strokeStyle=col;c.lineWidth=w;c.lineCap="round";c.lineJoin="round";c.stroke();}
function corridor(up,down){return [[X,up(X)],[800,up(800)],[R,up(R)],[R,down(R)],[800,down(800)],[X,down(X)]];}
function clipFloor(c,up,down){path(c,corridor(up,down));c.clip();}
function clipSolid(c,up,down){c.beginPath();c.rect(X,T,R-X,B-T);const p=corridor(up,down);p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.clip("evenodd");}
function radial(c,x,y,rx,ry,stops){c.save();c.translate(x,y);c.scale(rx,ry);const g=c.createRadialGradient(0,0,0,0,0,1);for(const[s,col]of stops)g.addColorStop(s,col);c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();}
function maskBand(im,w,h,side){
 const cv=make(w,h),c=cv.getContext("2d");c.imageSmoothingEnabled=true;c.drawImage(im,0,0,w,h);
 c.globalCompositeOperation="destination-in";
 const g=c.createLinearGradient(0,0,0,h);
 if(side<0){g.addColorStop(0,"rgba(0,0,0,0)");g.addColorStop(.08,"rgba(0,0,0,.77)");g.addColorStop(.19,"rgba(0,0,0,1)");g.addColorStop(1,"rgba(0,0,0,1)");}
 else{g.addColorStop(0,"rgba(0,0,0,.60)");g.addColorStop(.10,"rgba(0,0,0,1)");g.addColorStop(.70,"rgba(0,0,0,1)");g.addColorStop(1,"rgba(0,0,0,0)");}
 c.fillStyle=g;c.fillRect(0,0,w,h);
 const end=c.createLinearGradient(0,0,w,0);end.addColorStop(0,"rgba(0,0,0,0)");end.addColorStop(.10,"rgba(0,0,0,1)");end.addColorStop(1,"rgba(0,0,0,1)");c.fillStyle=end;c.fillRect(0,0,w,h);
 return cv;
}
// Same continuous source sample across both real boundary segments. Only the
// physical mouth's actual slope changes; no image stretch cut at x800.
function warpBand(c,cv,edge,side,from){
 const h=cv.height,w=cv.width,end=R;
 for(const [a,z]of [[from,800],[800,end]]){
  if(z<=a)continue;const sx=(a-from)/(end-from)*w,sw=(z-a)/(end-from)*w;
  const slope=(edge(z)-edge(a))/(z-a);
  c.save();c.transform(1,slope,0,1,a,edge(a)+(side<0?-h:0));
  c.drawImage(cv,sx,0,sw,h,0,0,z-a,h);c.restore();
 }
}
function edgeLine(edge,offset=0){return [[X,edge(X)+offset],[800,edge(800)+offset],[R,edge(R)+offset]];}
function contact(c,edge,side){
 // AO lives only on the already walkable floor, and only close to the
 // authoritative wall. A soft physical contact rather than a decorative wall.
 for(let i=9;i>=1;i--){const d=i*.85,pts=edgeLine(edge).concat(edgeLine(edge,-side*d).reverse());fill(c,pts,"rgba(20,34,35,"+(.018+.007*(1-i/9))+")");}
 line(c,edgeLine(edge),"rgba(37,53,51,.44)",.95);
}
function rimDetails(c,edge,side){
 // An uneven thin highlight on the solid-facing rim, not false collision.
 for(let x=-120,k=0;x<1050;x+=29+(k++%4)*13){
  const w=12+(k%5)*8,y0=edge(x)+side*(1.7+Math.sin(k*3.7)*.7),x1=Math.min(R,x+w),y1=edge(x1)+side*(1.8+Math.sin(k*1.9)*.65);
  line(c,[[x,y0],[(x+x1)*.5,(y0+y1)*.5+side*(.35+Math.sin(k*2)*.5)],[x1,y1]],"rgba(144,150,124,.30)",.85);
 }
}
// The front shelf's first true solid-facing bevel uses the existing lip's
// material (not a black rectangle). Exact edge follows the physical mouth.
function frontRim(c,im,edge,from){
 const w=R-from,h=17,cv=make(w,h),g=cv.getContext("2d");g.imageSmoothingEnabled=true;
 g.drawImage(im,0,Math.round(im.height*.12),im.width,Math.round(im.height*.15),0,0,w,h);
 g.globalCompositeOperation="destination-in";
 const a=g.createLinearGradient(0,0,0,h);a.addColorStop(0,"rgba(0,0,0,.64)");a.addColorStop(.26,"rgba(0,0,0,.84)");a.addColorStop(1,"rgba(0,0,0,0)");g.fillStyle=a;g.fillRect(0,0,w,h);
 const end=g.createLinearGradient(0,0,w,0);end.addColorStop(0,"rgba(0,0,0,0)");end.addColorStop(.10,"rgba(0,0,0,1)");end.addColorStop(1,"rgba(0,0,0,1)");g.fillStyle=end;g.fillRect(0,0,w,h);
 warpBand(c,cv,edge,1,from);
}
function wearRails(c,railY,up,down){
 c.save();clipFloor(c,up,down);
 // The existing track's exact centerline and original span. Grounded,
 // low-contrast weathered sleepers, not a fence or a new walkable obstacle.
 const full=[];for(let x=0;x<=925;x+=5)full.push([x,railY(x)]);
 for(const[w,alpha]of [[38,.022],[32,.04],[28,.065],[24,.07]])line(c,full,"rgba(44,43,35,"+alpha+")",w);
 for(let x=0,k=0;x<925;x+=22,k++){
  const y=railY(x),t=smooth((925-x)/140),a=.50*t*(.80+.20*Math.sin(k*2.7));
  if(a<.04)continue;
  c.save();c.translate(x,y);c.rotate(Math.sin(k*12.45)*.06);
  fill(c,[[-3.8,-12.7],[2.4,-13.6],[4,11],[1.2,14.5],[-3.1,13]],"rgba(50,44,37,"+a+")");
  line(c,[[-2.8,-11.5],[-1.6,1],[-1,12]],"rgba(144,126,94,"+(a*.78)+")",.85);
  c.restore();
 }
 for(const side of[-10,10])for(let x=0,k=0;x<925;x+=127,k++){
  const end=Math.min(x+121,925),p=[];for(let xx=x;xx<=end;xx+=5)p.push([xx,railY(xx)+side]);
  const a=smooth((925-(x+end)*.5)/95);
  line(c,p,"rgba(31,39,38,"+(.68*a)+")",3.2);
  line(c,p.map(([x,y])=>[x,y-.65]),"rgba(157,156,130,"+(.64*a)+")",1.1);
 }
 // Flat shallow scrape traces lie along the actual mine bed. Sparse
 // and nearly flush, they preserve the readability of real ore fragments.
 for(let i=0;i<28;i++){const x=25+i*31+(i%4)*7,y=railY(x)+(i%2?1:-1)*(18+(i%6)*3),d=9+(i%5)*5;
  line(c,[[x,y],[x+d*.5,y+.35*Math.sin(i)],[x+d,y-.6]],"rgba(80,77,64,.18)",.75);
 }
 c.restore();
}
function support(c,art,up,down){
 const im=art["mine-support"];if(!im)return;
 const list=[[230,.78],[571,.82]];
 // Pool of warm bounce on the actual floor, position from the existing
 // lamp, no luminous gameplay marker. Restrict to true traversable ground.
 c.save();clipFloor(c,up,down);for(const[x,k]of list){const y=up(x);radial(c,x,y+19,122*k,41*k,[[0,"rgba(225,174,99,.11)"],[.42,"rgba(216,156,79,.065)"],[1,"rgba(216,156,79,0)"]]);}c.restore();
 c.save();clipSolid(c,up,down);
 for(const[x,k]of list){
  const y=up(x)-.45,h=89*k,w=h*1.18;
  // Recess shadows follow the real timber feet and upright sockets;
  // no floating decal or black doorway rectangle. Same support position.
  for(const side of[-1,1]){
   radial(c,x+side*w*.35,y-h*.45,w*.17,h*.53,[[0,"rgba(14,26,26,.26)"],[.55,"rgba(14,26,26,.14)"],[1,"rgba(14,26,26,0)"]]);
   radial(c,x+side*w*.35,y-2,w*.20,4.4*k,[[0,"rgba(12,23,24,.49)"],[1,"rgba(12,23,24,0)"]]);
  }
  radial(c,x,y-h*.48,98*k,69*k,[[0,"rgba(230,177,99,.22)"],[.40,"rgba(220,160,77,.11)"],[1,"rgba(208,142,65,0)"]]);
  // Same real positions and near-original silhouette envelope on the back
  // wall. Transparent window reveals solid rock, never fake passage.
  c.drawImage(im,x-w*.5,y-h,w,h);
 }
 c.restore();
}
/** One continuous world-anchored substrate, not a repeating texture tile.
 * Preserve the original authored sample aspect; excess source is cropped,
 * never stretched to the tall portrait rectangle. Existing wall/lip masks
 * above this retain exact near-corridor relief and contact. */
function solidMaterial(c,im,x,y,w,h,alpha,focusX=.5){
 if(!im||w<=0||h<=0)return;
 const scale=Math.max(w/im.width,h/im.height),sw=w/scale,sh=h/scale,sx=(im.width-sw)*focusX,sy=(im.height-sh)*.5;
 c.save();c.globalAlpha=alpha;c.drawImage(im,sx,sy,sw,sh,x,y,w,h);c.restore();
}
function deepSolid(c,art,up,down){
 // The two independent actual geological sources occupy different physical
 // solid sides, clipped by the unchanged corridor. No duplicate cave mouth,
 // stock, props or collision geometry. The original relief remains above.
 const upper=Math.max(up(X),up(800),up(R)),lower=Math.min(down(X),down(800),down(R));
 solidMaterial(c,art["cliff-paint-original"],X,T,R-X,upper-T,.66,.43);
 solidMaterial(c,art["mine-rear-original"],X,lower,R-X,B-lower,.62,.54);
}
export function paintMineMaterial(c,b,art,{up,down,railY}){
 if(!art["mine-rear-interior-original"]||!art["mine-lip-original"]||!art["mine-bed-original"])return false;
 c.save();
 // Broad solid substrate under authored relief. It only fills the old
 // mine region and the original portal transition mask is applied after.
 const base=c.createLinearGradient(0,T,0,B);base.addColorStop(0,"#213436");base.addColorStop(.32,"#293d3f");base.addColorStop(.59,"#35494a");base.addColorStop(1,"#253a3a");c.fillStyle=base;c.fillRect(X,T,R-X,B-T);
 c.save();clipSolid(c,up,down);
 deepSolid(c,art,up,down);
 const from=-230,w=R-from;
 // The back wall is now an enclosed mined cavern with vertical ribs and
 // ceiling recess. The foreground is a distinct low, subdued rock shelf.
 const rear=maskBand(art["mine-rear-interior-original"],w,250,-1),lip=maskBand(art["mine-lip-original"],w,330,1);
 warpBand(c,rear,up,-1,from);warpBand(c,lip,down,1,from);
 frontRim(c,art["mine-lip-original"],down,from);
 rimDetails(c,up,-1);rimDetails(c,down,1);
 c.restore();
 c.save();clipFloor(c,up,down);
 const bed=art["mine-bed-original"];c.drawImage(bed,X,up(R)-30,R-X,down(R)-up(R)+60);
 const shade=c.createLinearGradient(X,0,R,0);shade.addColorStop(0,"rgba(30,45,44,.37)");shade.addColorStop(.52,"rgba(32,46,43,.25)");shade.addColorStop(.78,"rgba(47,54,45,.13)");shade.addColorStop(1,"rgba(199,171,114,.045)");c.fillStyle=shade;c.fillRect(X,up(R)-35,R-X,down(R)-up(R)+70);
 // Actual vertical solid-to-floor contact appears only after the flat
 // walkable material; broad rock faces remain outside the collision path.
 contact(c,up,-1);contact(c,down,1);
 c.restore();
 wearRails(c,railY,up,down);
 support(c,art,up,down);
 c.restore();
 return true;
}

