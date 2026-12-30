/** Presentation of the EXISTING remote extraction action. Low-vein mining
 * does not require a physical strike: a four-mineral biped has feet, pelvis
 * and chest, no arm, and can mine with every constituent separated from ore.
 * Use rotation of the real spherical body/core surfaces around their own
 * immutable published centers. Never translate a rock to the hit, invent a
 * limb, move a planted sole, alter a collider, or invent a release event. */
import {tickTime,STEP,REFERENCE_STEP_MS} from './time.js';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=x=>x*x*(3-2*x);
const BLOCK=a=>!a.life||!a.n||a.air||a.roll||a.rollAngle||a.evade||a.recover||a.hit||a.wind||a.aim>=0;
const finiteHit=e=>[e.hitX,e.hitY,e.hitZ].every(Number.isFinite);
export function miningMotion(a,f,events,time){
 if(!f.phase||BLOCK(a))return null;
 const node=a.mineWind>0?f.veins?.find(v=>v.id===a.mineTarget&&v.state===1):null;
 // Release and recoil are authorized only by a real same-owner ordinary
 // mine event. Intent alone never fakes a hit. Depletion may clear target.
 const release=events.findLast(e=>e.type==='mine'&&e.cause==='mine'&&e.who===a.id&&Number.isSafeInteger(e.tick)&&finiteHit(e)&&time>=tickTime(e.tick)&&time-tickTime(e.tick)<145&&(!node||e.what===node.id&&e.generation===node.generation)&&f.veins?.some(v=>v.id===e.what&&v.generation===e.generation));
 if(!node&&!release)return null;
 const dx=(release?release.hitX:node.x)-(a.coreX??a.x),dy=(release?release.hitY:node.y)-(a.coreY??a.y),L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,
  sign=Math.abs(ux)>.08?Math.sign(ux):uy<0?-1:1,
  weight=.32+.68*(1-clamp(Math.hypot(a.vx||0,a.vy||0)/140));
 // Timer uses the existing authored reference units. Interpolate its current
 // valid remaining wind only to the next actual 20-Hz boundary, never fire.
 const p=node?clamp((11-a.mineWind+clamp(time-tickTime(f.tick),0,STEP)/REFERENCE_STEP_MS)/11,0,.98):0;
 const age=release?time-tickTime(release.tick):null;
 // An unarmed biped visibly braces before the actual event. Reach full
 // opposing torque early enough to HOLD the real load, then reverse only
 // on the authority event. The heart faces/leans toward the target while
 // the chest winds against it; both pivot about their exact sphere centers.
 const armless=a.form===0&&a.n<=5;
 const torque=armless?(release?(age<42?-1+2.02*smooth(age/42):age<78?1.02:1.02*(1-smooth(clamp((age-78)/67)))):-smooth(clamp(p/.58))):(release?(age<50?-1+1.9*smooth(age/50):.9*(1-smooth(clamp((age-50)/95)))):-smooth(p));
 const amp=armless?-.76:[.46,.32,.36,.39][a.form]??.4;
 return {target:release?.what??node.id,generation:release?.generation??node.generation,phase:release?(age<(armless?78:50)?'release':'settle'):'prepare',progress:p,age,ux,uy,sign,weight,torque,heartAngle:sign*torque*amp*weight,focus:release?age<(armless?20:80):p>.13};
}
/** True minerals are spherical for contact and have meaningful visible facet
 * rotation. The effort differs by existing anatomy: torso counter-twist,
 * mammalian fore/aft loading, arthropod radial counter-twist, serpentine
 * rotational tension wave along the real primary/parent chain. No fake feet. */
export function miningRockAngle(a,r,m,parent=null){
 if(!m||r.special||r.owner!==a.id||r.planted||r.region===0)return 0;
 const {torque,weight,sign,ux,uy}=m,q=torque*weight;
 if(a.form===0){
  // Real pelvis and chest in the four-stone form oppose each other, even
  // before an actual shoulder/arm mineral exists. All pivots stay local.
  const region=r.region,amp=a.n<=5?(region===1?-.84:region===2?1.42:.78):(region===1?-.43:region===2?.92:region===3?.67:region===4||region===5?.75:region===8||region===9?.48:.27);
  return q*sign*amp;
 }
 if(a.form===1){
  if(r.limb>=0)return 0;
  const fore=(r.x-a.x)*(a.bodyX??a.fx??1)+(r.y-a.y)*(a.bodyY??a.fy??0),k=fore>0?.82:-.44;
  return q*sign*k;
 }
 if(a.form===2){
  if(r.limb>=0)return 0;
  const cross=(r.x-a.x)*uy-(r.y-a.y)*ux,side=Math.abs(cross)>.5?Math.sign(cross):sign;
  return q*side*(r.region===2?.88:.64);
 }
 if(a.form===3){
  const segment=r.segment>=0?r.segment:parent?.segment;if(!(segment>=0))return 0;
  const order=segment/Math.max(1,Math.min(12,a.n)-1),delay=order*.30;
  const wave=m.phase==='prepare'?-smooth(clamp((m.progress-delay)/(1-delay))):m.age===null?0:(m.age<50+55*order?-1+1.9*smooth(clamp((m.age-55*order)/50)):.9*(1-smooth(clamp((m.age-50-55*order)/95))));
  return sign*wave*weight*.61*(1-.28*order)*(segment%2===0?1:-1);
 }
 return 0;
}
