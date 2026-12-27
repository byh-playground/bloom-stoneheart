/** UI-only reveal clock; the authoritative round is already over.
 * A bounded terminal display window ages only the existing local death cue.
 * No timeout closure survives restart or backgrounding. */
export function createDeathReveal(){
 let requestedAt=null,visibleAt=null,opened=false;
 return {
  begin(now){if(requestedAt===null)requestedAt=now;},
  sample(now,terminalDisplayed){
   if(requestedAt===null)return {ageMs:0,show:false};
   if(terminalDisplayed&&visibleAt===null)visibleAt=now;
   const ageMs=terminalDisplayed&&visibleAt!==null?Math.max(0,now-visibleAt):0;
   const show=!opened&&(now-requestedAt>=500||visibleAt!==null&&ageMs>=420);
   if(show)opened=true;
   return {ageMs,show};
  },
  get pending(){return requestedAt!==null&&!opened;},
  reset(){requestedAt=visibleAt=null;opened=false;}
 };
}
