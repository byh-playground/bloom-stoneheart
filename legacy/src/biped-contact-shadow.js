/** Existing GameKit soft shadow, fed by the actual displayed biped sole.
 * No simulated foot/ground contact, actor movement or authoritative state.
 * The lower bank/ramp and water remain on the original presentation until
 * their actual physical support geometry is independently corrected. */
import {CONTACT_SKIN} from './gallery-articulated-contact.js';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export function bipedContactShadow(a,r,ground,zoom,nearFault=false){
 if(!a?.life||a.form!==0||a.n<2||a.air||a.roll||a.rollAngle||a.recover||a.hit||!a.grounded||a.groundId!==-1||a.groundZ!==0||ground!==0||nearFault||!r||r.owner!==a.id||r.special||r.spent||r.limb<0||r.limb>1||r.slot!==r.limb||r.region!==0||!(r.pieceSize>0)||![r.x,r.y,r.z,zoom].every(Number.isFinite)||zoom<=0)return null;
 const radius=r.pieceSize*.48,nominalInset=radius-r.pieceSize*6.5/14,gap=r.z-ground-radius,height=Math.max(0,gap)*zoom;
 // The existing ordinary flat sole is authored at 6.5*k and actual sphere
 // radius 6.72*k. That known slight overlap is not a new floor tolerance;
 // any deeper/inconsistent geometry receives only a soft ordinary shadow.
 // Latest real planted state is additionally gated by the interpolated
 // visible foot altitude, so a newly reported plant cannot darken air.
 const contact=!!r.planted&&a.contactCount>0&&gap>=-nominalInset-CONTACT_SKIN?clamp(1-Math.max(0,gap)/(radius*.18)):0,
   pressure=contact*(a.contactCount===1?1:.82),rad=radius*zoom*(1-.12*pressure);
 return {height,radius:rad,squash:.46,alpha:.23+.44*pressure,softness:.81-.30*pressure,heightScale:radius*zoom*.83,maxGrowth:.6,softnessGain:.18,contact,pressure,gap};
}
