/** One true existing HEAD rock carries the face art. No additional world
 * geometry or owner UI. A lost/foreign/airborne stone cannot host a face. */
export function canonicalFaceHost(a,pieces,hosts) {
 const eligible=new Set(hosts?.hosts??[]);
 return pieces.filter(r=>eligible.has(r.id)&&r.owner===a.id&&!r.special&&r.pieceSize>0)
   .sort((u,v)=>u.slot-v.slot||u.serial-v.serial)[0]??null;
}
export function faceOwnerPalette(a){return a.id===0?'amber':a.id===1?'violet':a.rank>=65?'red':'cyan';}
export function naturalFaceChoice(a,r,main) {
 if(!r||r.id!==main?.id||r.owner!==a.id||r.k!==0||r.special)return null;
 const fx=a.faceX??a.fx??1,fy=a.faceY??a.fy??0;
 let nx=fx,ny=fy,nz=0;
 if(a.rollAngle){
  const x=a.rollFX??a.fx??1,y=a.rollFY??a.fy??0,c=Math.cos(a.rollAngle),p=fx*x+fy*y;
  nx=fx+(c-1)*p*x;ny=fy+(c-1)*p*y;nz=-p*Math.sin(a.rollAngle);
 }
 // The same real surface normal/camera depth relation as core rendering.
 // Back/upside orientation does not display a face that isn't visible.
 if(ny+.62*nz<-.55||ny<-.65)return null;
 const view=ny>=.86?'front':ny>=.25?'quarter':Math.abs(nx)>.35?'profile':null;
 return view?{key:'native-face-'+(a.form??0)+'-'+view+'-'+faceOwnerPalette(a),flip:nx>0&&view!=='front'}:null;
}
