// One conserved mineral serial has the same solid material before attachment,
// in the articulated envelope, after fracture, or as spent rubble. These are
// common material values; the authored collision/render envelope is separate.
export const MATERIAL_MASS=Object.freeze([1,1.55,.78,1.22,.76]);
export const MINERAL_SOLID_VOLUME=1;
export const MATERIAL_PHYSICS=Object.freeze(MATERIAL_MASS.map(mass=>Object.freeze({mass,solidVolume:MINERAL_SOLID_VOLUME,density:mass/MINERAL_SOLID_VOLUME})));
export function mineralMaterial(k){return MATERIAL_PHYSICS[k];}
