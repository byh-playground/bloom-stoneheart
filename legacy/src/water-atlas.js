import { faultBoundsAtY, groundSupportAt } from "./fault-site.js";
const PY=.62,RES=1.25,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
function hash(x,y){let n=Math.imul(x+357,0x45d9f3b)^Math.imul(y+901,0x27d4eb2d);n=Math.imul(n^(n>>>16),0x45d9f3b);return((n^(n>>>16))>>>0)/4294967295;}
function noise(x,y){const ix=Math.floor(x),iy=Math.floor(y),tx=smooth(0,1,x-ix),ty=smooth(0,1,y-iy);return mix(mix(hash(ix,iy),hash(ix+1,iy),tx),mix(hash(ix,iy+1),hash(ix+1,iy+1),tx),ty);}
export function waterAtlasExtent(site,surface){
 const y0=site.y0+(-surface/site.depth)*(site.northRampY-site.y0),y1=site.y1-(-surface/site.depth)*(site.y1-site.rampY);
 const left=site.x0-2,top=y0*PY-surface-2,width=Math.ceil((site.x1-left+2)*RES),height=Math.ceil(((y1-y0)*PY+4)*RES);
 return {left,top,width,height,y0,y1};
}
// Single packed texture atlas family; actual world surface projection, actual
// flood opening and depth, no scene copy, no synthetic height map.
export function waterAtlasRows(raster,site,surface,prefix="gallery-water"){
 const e=waterAtlasExtent(site,surface),rows=[];
 const count=e.width*e.height;
 // Precompute immutable world-space material/shoreline, plus actual projected
 // bank opening so foreground cliff cutaway is not silently replaced.
 const pixels=new Float32Array(count*6);
 for(let y=0;y<e.height;y++){
   const py=e.top+(y+.5)/RES,wy=(py+surface)/PY,bankY=py/PY,b=faultBoundsAtY(site,wy),opening=faultBoundsAtY(site,bankY);
   for(let x=0;x<e.width;x++){
     const wx=e.left+(x+.5)/RES,i=(x+y*e.width)*6;
     const shore=Math.min(wx-b.left,b.right-wx,(wy-e.y0)*.85,(e.y1-wy)*.85);
     if(shore<-.7)continue;
     const floor=groundSupportAt(site,[],wx,wy,-site.depth).z,depth=Math.max(0,surface-floor);
     if(depth<.01)continue;
     pixels[i]=depth;pixels[i+1]=shore;pixels[i+2]=wx;pixels[i+3]=wy;
     pixels[i+4]=smooth(-.6,.8,Math.min(wx-opening.left,opening.right-wx,(bankY-site.y0)*PY,(site.y1-bankY)*PY));
     pixels[i+5]=smooth(-.7,.6,shore);
   }
 }
 for(const overflow of [false,true]){
   const c=raster(e.width,e.height),g=c.getContext("2d"),im=g.createImageData(e.width,e.height);
   for(let i=0;i<count;i++){
     const j=i*6,d=pixels[j];if(!d)continue;
     const sd=pixels[j+1],x=pixels[j+2],y=pixels[j+3],mask=(overflow?1-pixels[j+4]:pixels[j+4])*pixels[j+5],depth=smooth(0,Math.max(6,site.depth+surface),d);
     // Low-frequency environmental tint allows actual rock texture to remain.
     const broad=noise(x*.023,y*.024),drift=noise(x*.053+9,y*.037-7),grain=noise(x*.21,y*.17);
     const shoreFade=(1-smooth(0,13,sd))*(.5+.5*noise(x*.075,y*.068)),whiteBand=Math.exp(-Math.pow((sd-(1.4+noise(x*.12,y*.11)*2.5))/1.9,2))*smooth(.44,.79,drift);
     const dark=mix(54,24,depth),base=[dark*.63, dark+31,dark+40];
     const luminous=(broad-.5)*22+(drift-.5)*9+(grain-.5)*4;
     // Wet shoreline reads as a luminous thin material seam (not an outline on dry ground).
     const waterline=Math.exp(-Math.pow((sd-1.2)/1.35,2))*(.45+.55*noise(x*.095+7,y*.075));
     const shallowLight=(1-smooth(0,14,d))*.26;
     // Real shallow water on a walkable incline is transparent enough to
     // see its continuous bedrock. At the physical depth contour, fade toward
     // the exposed ramp rather than paint an opaque horizontal pool edge.
     const shallowBed=smooth(.12,9,d);
     const alpha=clamp(((mix(.13,.63,depth)*shallowBed)+shoreFade*.10+whiteBand*.12+waterline*.15+shallowLight*.36*shallowBed)*mask)*255;
     im.data[i*4]=clamp(base[0]+luminous+whiteBand*80+shoreFade*9+waterline*98,0,255);
     im.data[i*4+1]=clamp(base[1]+luminous+whiteBand*73+shoreFade*12+waterline*81,0,255);
     im.data[i*4+2]=clamp(base[2]+luminous+whiteBand*65+shoreFade*12+waterline*76,0,255);
     im.data[i*4+3]=alpha;
   }
   g.putImageData(im,0,0);rows.push({name:prefix+(overflow?"-overflow":"-surface"),source:c,width:c.width,height:c.height});
 }
 // Four smooth loop phases use short organic highlights, no whole-width
 // lines. The small overlay occupies only the real surface; no GPU screen copy.
 for(let frame=0;frame<4;frame++){
   const time=frame*Math.PI/2,c=raster(e.width,e.height),g=c.getContext("2d"),im=g.createImageData(e.width,e.height);
   for(let i=0;i<count;i++){
     const j=i*6,d=pixels[j];if(!d)continue;
     const sd=pixels[j+1],x=pixels[j+2],y=pixels[j+3],mask=pixels[j+4]*pixels[j+5];
     const cloud=noise(x*.041+17,y*.028+29),curl=noise(x*.057,y*.052);
     // Variable curved segments resembling interrupted surface ripples.
     const v=Math.sin(y*.24+x*.067+curl*4.2+Math.sin(x*.083-time)*.9+time);
     const crest=smooth(.87,.998,v)*smooth(.46,.79,cloud)*(1-smooth(20,54,d)*.40)*smooth(2,9,sd);
     const drift=smooth(.1,.9,Math.sin(x*.022+y*.031+time)*.5+.5);
     const second=Math.sin(y*.18-x*.10+curl*3.1-time);
     const fleck=smooth(.92,1,second)*smooth(.62,.86,cloud)*smooth(2,8,sd);
     const a=(crest*.24+fleck*.10+smooth(.71,.91,cloud)*drift*.035)*mask;
     im.data[i*4]=142;im.data[i*4+1]=173;im.data[i*4+2]=162;im.data[i*4+3]=Math.round(a*255);
   }
   g.putImageData(im,0,0);rows.push({name:prefix+"-glint-"+frame,source:c,width:c.width,height:c.height});
 }
 return rows;
}
export function drawWaterAtlas({site,surface,prefix="gallery-water",S,zoom,draw,regions,cut=0,tick=0}){
 if(!regions?.[prefix+"-surface"])return false;
 const e=waterAtlasExtent(site,surface),[x,y]=S(e.left+e.width/(RES*2),(e.top+e.height/(RES*2)+surface)/PY,surface),w=e.width/RES*zoom,h=e.height/RES*zoom;
 if(cut>.015)draw(prefix+"-overflow",x,y,w,h,cut*.68);
 draw(prefix+"-surface",x,y,w,h);
 const phase=tick/13,frame=Math.floor(phase)%4,t=smooth(0,1,phase-Math.floor(phase));
 draw(prefix+"-glint-"+frame,x,y,w,h,1-t);
 draw(prefix+"-glint-"+((frame+1)%4),x,y,w,h,t);
 return true;
}

