import {FAULT_SITE,GALLERY_SITE,LEGACY_FAULT_SITE} from "./fault-site.js";
// Exact native-only geometry identity for non-authoritative pure-result
// caches. No approximate coordinates, tick-age validity, or custom callbacks.
export const sameNativeValues=(a,b)=>a?.length===b.length&&b.every((v,i)=>Object.is(v,a[i]));
export const exactNativeValue=v=>JSON.stringify(v,(k,x)=>typeof x==="number"&&(!Number.isFinite(x)||Object.is(x,-0))?{"$numeric":Object.is(x,-0)?"-0":String(x)}:x===undefined?{"$undefined":1}:x);
const nativeSite=s=>!s||s===FAULT_SITE||s===GALLERY_SITE||s===LEGACY_FAULT_SITE;
const ordinary=rows=>Array.isArray(rows)&&Object.getPrototypeOf(rows)===Array.prototype&&rows.filter===Array.prototype.filter&&rows.map===Array.prototype.map&&rows.every===Array.prototype.every&&rows.some===Array.prototype.some&&rows[Symbol.iterator]===Array.prototype[Symbol.iterator];
export function exactNativeTerrainKey(w){
 if(w.canMemoInsertionGeometry?.()!==true||w.canMemoFlatRig?.()!==true||!ordinary(w.veins)||!ordinary(w.barriers)||(w.faultSites&&!ordinary(w.faultSites))||!nativeSite(w.fault)||w.faultSites?.some(s=>!nativeSite(s)))return null;
 const scan=w.floorQueryScan;
 // No memo on an uninitialized/custom native support list. Existing floor
 // calls must establish their original synchronous cache lifetime.
 if(scan){
  if(Object.getPrototypeOf(scan)!==Object.prototype||scan.veins!==w.veins||scan.length!==w.veins.length||!ordinary(scan.supports))return null;
  for(const name of ["veins","length","supports"]){const d=Object.getOwnPropertyDescriptor(scan,name);if(!d||!("value" in d)||!d.writable)return null;}
 }
 const k=[w.width,w.height,w.fault,!!w.faultSites,w.faultSites?.length??0,...(w.faultSites??[]),!!w.reef,!!scan];
 const veins=rows=>{k.push(rows.length);for(const v of rows)k.push(v.id,v.state,v.generation,v.support,v.x,v.y,v.size,v.height,v.base);};
 veins(w.veins);if(scan)veins(scan.supports);
 k.push(w.barriers.length);for(const v of w.barriers)k.push(v.id,v.broken,v.kind,v.x,v.y,v.r,v.need);
 return k;
}

