import {tickTime} from "./time.js";
import { coreRadius } from "./world-display-shared.js";
import { floodOpening } from "./water-look.js";
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
/**
 * Presentation-only water events. A ripple is emitted at a realized intersection
 * of the body/core with the actual water height; no collision or movement is
 * altered. Fully dry actors and deep submerged limbs do not create surface wakes.
 */
export function createWaterMotion(){
  const last=new Map(),ripples=[];
  let prior=-1;
  return {
    update(site,surface,frame,parts){
      if(!Number.isFinite(surface)||frame.tick<prior){last.clear();ripples.length=0;prior=-1;}
      if(!Number.isFinite(surface))return ripples;
      const tick=Math.floor(frame.tick),timeMs=frame.timeMs??tickTime(tick);
      if(tick===prior)return ripples;
      prior=tick;
      for(let i=ripples.length-1;i>=0;i--)if(timeMs-ripples[i].timeMs>833.333333333)ripples.splice(i,1);
      for(const a of frame.actors){
        if(!a.life){last.delete(a.id);continue;}
        let contact=null,best=Infinity;
        const consider=(x,y,z,r)=>{
          if(!Number.isFinite(z))return;
          const d=Math.abs(z-surface);
          if(d>r||d>=best||!floodOpening(site,x,y,z,surface))return;
          best=d;contact={x,y,z,r};
        };
        const coreR=coreRadius(a);
        consider(a.coreX??a.x,a.coreY??a.y,a.hz,coreR);
        for(const r of parts[a.id]??[])if(r.pieceSize>0)consider(r.x,r.y,r.z,r.pieceSize*.48);
        const old=last.get(a.id),speed=Math.hypot(a.vx||0,a.vy||0),entered=!!contact&&old&&!old.contact;
        if(contact&&(entered||(speed>10&&(!old||timeMs-old.emittedMs>=200)))){
          const r={x:contact.x,y:contact.y,z:surface,tick,timeMs,entry:!!entered,dir:Math.atan2(a.vy||0,a.vx||0),strength:clamp(speed/120,.22,1)};
          ripples.push(r);if(ripples.length>64)ripples.shift();
          last.set(a.id,{contact,emittedMs:timeMs});
        }else last.set(a.id,{contact,emittedMs:old?.emittedMs??-Infinity});
      }
      return ripples;
    },
  };
}
export function paintWaterMotion(ripples,timeMs,S,zoom,stroke,ell){
  for(const r of ripples){
    const age=(timeMs-r.timeMs)/800;
    if(age<0||age>1)continue;
    const radius=(r.entry?5:4)+age*(r.entry?22:13),opacity=(1-age)**1.4*(r.entry?.70:.44)*r.strength;
    // Broken organic arc follows the physical X/Y plane. Direction is from
    // actual motion, not a static target ring; entry ripples expand outward.
    const start=r.entry?-.38:r.dir+Math.PI*.55,end=r.entry?Math.PI*1.9:r.dir+Math.PI*1.45;
    let prev=null;
    for(let j=0;j<=8;j++){
      const t=start+(end-start)*j/8,rr=radius*(1+.06*Math.sin(j*1.7+r.timeMs*.0123));
      const p=S(r.x+Math.cos(t)*rr,r.y+Math.sin(t)*rr,r.z);
      if(prev)stroke(prev[0],prev[1],p[0],p[1],Math.max(.7,zoom*.8),[.60,.88,.89,opacity*Math.sin(Math.PI*j/9)]);
      prev=p;
    }
    if(r.entry&&age<.38)for(let j=0;j<4;j++){
      const angle=r.dir+j*Math.PI/2+.4,travel=3+age*19;
      const [x,y]=S(r.x+Math.cos(angle)*travel,r.y+Math.sin(angle)*travel,r.z+Math.sin(age/.38*Math.PI)*7);
      ell(x,y,1.2*zoom,.8*zoom,[.70,.94,.96,(1-age/.38)*opacity]);
    }
  }
}
// Tiny meniscus highlights follow actual loose stone/water intersections.
 // These are surface reflections, not objective markers. They never stand in
 // for a collectible, and only the nearest visible water contacts are drawn.
export function floatingSurfaceContacts(site,surface,stones,camera,max=12){
  if(!Number.isFinite(surface))return [];
  const out=[];
  for(const r of stones){
    if(r.owner>=0||r.spent||r.shot||r.special)continue;
    const radius=r.shedSize>0?Math.max(3,r.shedSize*.48):3;
    if(Math.abs(r.z-surface)>radius+.8||!floodOpening(site,r.x,r.y,r.z,surface))continue;
    const d=Math.hypot(r.x-camera.x,r.y-camera.y);
    if(d>280)continue;
    out.push({x:r.x,y:r.y,z:surface,radius,serial:r.serial,d});
  }
  return out.sort((a,b)=>a.d-b.d||a.serial-b.serial).slice(0,max);
}
export function paintFloatingContacts(contacts,timeMs,S,zoom,stroke){
  for(const r of contacts){
    const phase=.5+.5*Math.sin(timeMs*.0051+r.serial*2.21),rad=r.radius+1+phase*1.2;
    let prev;
    for(let j=0;j<=5;j++){
      const a=.1+Math.PI*.85*j/5,p=S(r.x+Math.cos(a)*rad,r.y+Math.sin(a)*rad,r.z);
      if(prev)stroke(prev[0],prev[1],p[0],p[1],Math.max(.6,zoom*.64),[.67,.92,.96,.31*(.75+.25*phase)*Math.sin(Math.PI*j/6)]);
      prev=p;
    }
  }
}
