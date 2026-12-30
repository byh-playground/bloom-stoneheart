// Preserve the existing story objective and the actual contextual action
// as separate labels only when the contextual label would mask the story.
export function splitStoryGoal(w,p,giant,context,story) {
  if(w.phase!==1||!w.surface||!w.reclaimed||w.giantFelled||!p?.life||!giant?.life||giant.rank!==72||
     !story||context===story)return {primary:context,secondary:null};
  return {primary:story,secondary:context||null};
}
