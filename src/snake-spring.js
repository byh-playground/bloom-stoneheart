// The snake spring uses one physical action phase, not a second animation
// timer. Existing authored duration, maximum compression and peak force
// are unchanged: axial tightening leads the brief release instead of
// peaking at the same instant as the propulsion.
export const SNAKE_SPRING_FRAMES=18;
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
export function snakeSpringPhase(remaining){
 const phase=clamp(1-remaining/SNAKE_SPRING_FRAMES);
 if(!(remaining>0))return {phase:1,compression:0,boost:1};
 const compression=.1*Math.sin(Math.PI*clamp(phase/.74));
 const boost=phase<.25?1-.22*Math.sin(Math.PI*phase/.25)
   :phase<.5?1+2*smooth((phase-.25)/.25)
   :phase<.86?3:1+2*smooth((1-phase)/.14);
 return {phase,compression,boost};
}
