/** Native RGBA mineral asset mapping, presentation only. All occupied
 * identities, roles, physical centers and sizes come from published frame. */
export const NATURAL_ASPECT=Object.freeze(Array.from({length:13},()=>Object.freeze([1,1])));
const ROLES=['foot','rump','chest','shoulder','upper','fist','upper','lower','neck','brow','carapace','block','block'];
const METAL_ROLE=['chunk','slab','slab','chunk','wedge','chunk','wedge','wedge','wedge','wedge','slab','slab','slab'];
export function naturalRockRole(k,region,form=-1,segment=-1,last=-1) {
 if(k!==0)return METAL_ROLE[region]??'chunk';
 if(form===3&&segment>=0){
  if(segment===0)return 'snakehead';
  if(segment===1)return 'snakeneck';
  if(segment===last&&segment>1)return 'snaketail';
  return 'snakemid';
 }
 if(form===1&&region===9)return 'muzzle';
 if(form===2&&region===10)return 'carapace';
 return ROLES[region]??'block';
}
export const naturalRockKey=(k,role)=>'native-rock-'+k+'-'+role;
/** Source preprocess uniformly fits alpha in conservative sphere projection.
 * Renderer only scales source tile (including its true transparent padding)
 * to published diameter and applies existing real pose transforms. */
export function nativeRockCanvas(make,im,size=128) {
 if(!im)throw new Error('Missing authored native rock cut');
 const c=make(size,size),g=c.getContext('2d',{willReadFrequently:true});
 g.drawImage(im,0,0,size,size);
 return c;
}
/** Local genuine visible face highlight patch. Find an opaque interior
 * region on the brighter native surface. This is not a generated vein or
 * mineral silhouette; no event effect can leave the actual alpha. */
export function naturalFaceFacet(canvas) {
 const g=canvas.getContext('2d',{willReadFrequently:true}),w=canvas.width,h=canvas.height,p=g.getImageData(0,0,w,h).data;
 const inside=(x,y)=>p[(y*w+x)*4+3]>235;
 let best=null;
 for(let y=Math.floor(h*.30);y<=Math.floor(h*.57);y+=2)for(let x=Math.floor(w*.27);x<=Math.floor(w*.73);x+=2){
  const r=4;let good=true,sum=0;
  for(let dy=-r;dy<=r&&good;dy++)for(let dx=-r;dx<=r;dx++){
   if(!inside(x+dx,y+dy)){good=false;break;}
   const i=((y+dy)*w+x+dx)*4;sum+=.21*p[i]+.71*p[i+1]+.08*p[i+2];
  }
  if(good&&(!best||sum>best.sum))best={x,y,sum};
 }
 if(!best)return null;
 const {x,y}=best,q=(dx,dy)=>[(x+dx)/w-.5,(y+dy)/h-.5];
 // The paid-seat patch is unchanged. A fracture may light a larger genuine
 // face, but every pixel of that interior square must remain opaque.
 let fractureRadius=4;
 for(let r=5;r<=11;r++){let good=true;for(let dy=-r;dy<=r&&good;dy++)for(let dx=-r;dx<=r;dx++)if(!inside(x+dx,y+dy)){good=false;break;}if(!good)break;fractureRadius=r;}
 const f=fractureRadius/4;
 return {nativeFacet:true,bevel:[q(-4,-2),q(-1,-4),q(4,-3),q(2,3)],vein:[q(-3,-1),q(-1,-2),q(1,-1),q(3,-2)],fracture:[q(-4*f,-2*f),q(-f,-4*f),q(4*f,-3*f),q(2*f,3*f)]};
}
/** One true native crystal rock's opaque facets, remapped to the unique story
 * relic's dark jade + amber seam. Startup atlas material only: no per-frame
 * effect geometry, halo, external rune, changed source alpha or collider. */
export function relicMaterialCanvas(make,im){
 const c=nativeRockCanvas(make,im),g=c.getContext("2d",{willReadFrequently:true}),{width:w,height:h}=c,data=g.getImageData(0,0,w,h),p=data.data;
 // Existing amber zigzag identity, engraved strictly inside the actual cut.
 const seam=[[.39,.30],[.54,.40],[.46,.53],[.61,.62],[.46,.68]];
 const segmentDistance=(x,y,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(x-a[0]-u*dx,y-a[1]-u*dy);};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4;if(!p[i+3])continue;
  const light=(.2126*p[i]+.7152*p[i+1]+.0722*p[i+2])/255,v=Math.max(0,Math.min(1,(light-.13)/.77)),u=v*v;
  p[i]=10+39*v+104*u;p[i+1]=26+137*v+61*u;p[i+2]=32+124*v+47*u;
  const dist=Math.min(...seam.slice(1).map((b,j)=>segmentDistance((x+.5)/w,(y+.5)/h,seam[j],b)));
  if(p[i+3]>=245&&dist<.025){
   const inset=Math.max(0,1-dist/.025),hot=Math.max(0,1-dist/.0105);
   p[i]=p[i]*(1-.74*inset)+245*hot;p[i+1]=p[i+1]*(1-.78*inset)+147*hot;p[i+2]=p[i+2]*(1-.78*inset)+42*hot;
  }
 }
 g.putImageData(data,0,0);return c;
}
