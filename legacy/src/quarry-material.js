import {regionMargin} from "./region-readout.js";

// Offline-only quarry floor. World coordinates and the existing region
// classifier determine a feathered material transition. This does not
// encode elevation, blocked cells, pickups, or changes to the live world.
const PY=.62;
const left=960, top=-860, width=2100, height=1510;
const clamp=(v)=>Math.max(0,Math.min(1,v));
const smooth=v=>{v=clamp(v);return v*v*(3-2*v)};
const hash=(x,y,s=0)=>{let v=Math.imul(x+31,0x1f1f1f1f)^Math.imul(y-73,0x45d9f3b)^s;v=Math.imul(v^(v>>>16),0x45d9f3b);return((v^(v>>>16))>>>0)/4294967296};
const lerp=(a,b,t)=>a+(b-a)*t;
function noise(x,y,s){
 const a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),v=smooth(y-b);
 return lerp(lerp(hash(a,b,s),hash(a+1,b,s),u),lerp(hash(a,b+1,s),hash(a+1,b+1,s),u),v);
}
export function quarryMaterialWeight(x,y){
 // Region name and material map reference the same signed boundary. The
 // irregular optical feather is bounded to ~90 world units outside it.
 const distance=regionMargin({x,y},3,null);
 const warp=(noise(x*.0044,y*.0066,624)-.5)*62+(noise(x*.013,y*.018,958)-.5)*18;
 return .96*smooth((distance+42+warp)/178);
}
export const quarryMaterialBounds=Object.freeze({left,top,width,height});
function canvas(w,h){return typeof OffscreenCanvas!=="undefined"?new OffscreenCanvas(w,h):Object.assign(document.createElement("canvas"),{width:w,height:h})}
let cached=null,source=null;
export function paintQuarryMaterial(c,b,art){
 const im=art["quarry-ground-original"];if(!im||b.r<left||b.l>left+width||b.b<top||b.t>top+height)return;
 if(cached===null||source!==im){
  source=im;
  // One broad original artwork, no mosaicked tiles or repeated strips.
  // A low-frequency continuous mask is baked into the existing 40-tile
  // atlas with the rest of the environment, not a runtime texture pass.
  const w=1680,h=1208,cv=canvas(w,h),g=cv.getContext("2d");
  g.imageSmoothingEnabled=true;g.drawImage(im,0,0,w,h);
  const mw=465,mh=334,mask=canvas(mw,mh),m=mask.getContext("2d"),data=m.createImageData(mw,mh);
  for(let y=0;y<mh;y++)for(let x=0;x<mw;x++){
   const wx=left+(x+.5)*width/mw,wy=(top+(y+.5)*height/mh)/PY,
     i=(y*mw+x)*4,a=quarryMaterialWeight(wx,wy);
   data.data[i+3]=Math.round(a*255);
  }
  m.putImageData(data,0,0);g.globalCompositeOperation="destination-in";g.drawImage(mask,0,0,w,h);
  cached=cv;
 }
 c.save();c.globalCompositeOperation="source-over";c.drawImage(cached,left,top,width,height);c.restore();
}
