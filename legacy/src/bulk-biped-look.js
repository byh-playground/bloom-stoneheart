/** Focused biped bulk-native cut selection. Presentation only: published
 * actual mineral diameter and center are never changed. */
export const bulkBipedRole=Object.freeze({1:'chest',2:'chest',3:'chest',4:'thigh',5:'thigh',6:'thigh'});
export function bulkBipedKey(form,rock,region=rock.region){
 const role=bulkBipedRole[region];
 if(form!==0||rock.k!==0||rock.special||!role)return null;
 const material=rock.serial%5===0?'sandstone':'slate';
 return 'bulk-rock-'+role+'-'+material;
}
/** A 3D sphere projected by [x, PY*y-z] gives axes R and R*sqrt(1+PY²).
 * Apply after translation, BEFORE arbitrary local pose rotations: an
 * inscribed source circle remains in the true projected sphere's ellipse. */
export const projectedSphereAspect=py=>Math.hypot(1,py);
