import { faultBoundsAtY, inFault, groundSupportAt } from "./fault-site.js";
export function floodedBounds(site, surface) {
  const t=-surface/site.depth;
  if(!(t>0&&t<1))return null;
  return [site.y0+t*(site.northRampY-site.y0),site.y1-t*(site.y1-site.rampY)];
}
export function floodOpening(site,x,y,z,surface){
  return Number.isFinite(surface)&&inFault(site,x,y)&&groundSupportAt(site,[],x,y,z).z<surface;
}
export function waterShade(site,x,y,z,r,surface){
  if(!floodOpening(site,x,y,z,surface))return 1;
  const cap=Math.max(0,Math.min(1,(surface-z+r)/(2*Math.max(1,r))));
  return 1-.37*cap;
}
export function paintFlood(site,surface,tick,emit){
  const bounds=floodedBounds(site,surface);if(!bounds)return;
  const [y0,y1]=bounds,ys=[y0,...site.sections.map(s=>s.y).filter(y=>y>y0&&y<y1),site.northRampY,site.rampY,y1].filter(y=>y>=y0&&y<=y1).sort((a,b)=>a-b);
  const quad=(a,b,l,r)=>{const A=faultBoundsAtY(site,a),B=faultBoundsAtY(site,b);return [[A.left+l*(A.right-A.left),a,surface],[A.left+r*(A.right-A.left),a,surface],[B.left+r*(B.right-B.left),b,surface],[B.left+l*(B.right-B.left),b,surface]]};
  for(let i=1;i<ys.length;i++){
    const a=ys[i-1],b=ys[i];if(b-a<.1)continue;
    const depth=Math.max(0,surface-groundSupportAt(site,[],(faultBoundsAtY(site,(a+b)/2).left+faultBoundsAtY(site,(a+b)/2).right)/2,(a+b)/2,-site.depth).z);
    const mix=Math.min(1,depth/44);
    emit(quad(a,b,0,1),[.055+.025*(1-mix),.23+.085*(1-mix),.19+.06*(1-mix)],.26+.2*mix);
  }
  // Delicate reflection bands follow world geometry and actual shoreline.
  for (let i=0;i<Math.ceil((y1-y0)/14);i++){
    const a=y0+((i*14+tick*.13+Math.sin(i*2.7)*5)%(y1-y0));if(a<y0||a+4>y1)continue;
    const l=.08+.57*Math.sin(i*2.17)**2,r=Math.min(.93,l+.09+.19*Math.sin(i*1.7)**2);
    const intensity=.025+.045*Math.sin(i*1.9+tick*.05)**2;
    emit(quad(a,a+3.4,l,r),[.38,.63,.54],intensity);
    emit(quad(a+.8,a+1.8,l+.025,r-.025),[.61,.77,.65],intensity*.7);
  }
  for(const [a,b] of [[y0,y0+2],[y1-2,y1]])emit(quad(a,b,0,1),[.50,.65,.56],.21);
}
