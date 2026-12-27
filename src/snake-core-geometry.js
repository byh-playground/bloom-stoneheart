// The core is persistent material independent of the current armor count.
// Its center must clear its actual radius even when attached to a short body.
export function snakeCoreHeight(contactScale,coreRadius){return Math.max(10*contactScale,coreRadius);}
// Primary chain root is at 9*scale, not the visible core sphere center.
// Preserve the exact old arithmetic where its historical 10*scale height is legal.
export function snakeCoreCenter(primaryRoot,contactScale,coreRadius){
 const nominal=10*contactScale;
 return{x:primaryRoot.x,y:primaryRoot.y,z:nominal>=coreRadius?primaryRoot.z+contactScale:primaryRoot.z-9*contactScale+snakeCoreHeight(contactScale,coreRadius)};
}
