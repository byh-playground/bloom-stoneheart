const coords = ['x', 'y', 'z'];
const joints = ['hipX', 'hipY', 'hipZ', 'kneeX', 'kneeY', 'kneeZ'];
const allCoordinates = coords.concat(joints);
const lerp = (a, b, t) => a + (b - a) * t;
export function jointValid(r) {
    if (!r || r.limb < 0 || r.owner < 0 || !allCoordinates.every((k) => Number.isFinite(r[k]))) return false;
    return jointLengthsValid(r.x,r.y,r.z,r.hipX,r.hipY,r.hipZ,r.kneeX,r.kneeY,r.kneeZ);
}
export function jointValidValues(owner,limb,x,y,z,hx,hy,hz,kx,ky,kz){
    if(limb<0||owner<0||!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z)||!Number.isFinite(hx)||!Number.isFinite(hy)||!Number.isFinite(hz)||!Number.isFinite(kx)||!Number.isFinite(ky)||!Number.isFinite(kz))return false;
    return jointLengthsValid(x,y,z,hx,hy,hz,kx,ky,kz);
}
function jointLengthsValid(x,y,z,hx,hy,hz,kx,ky,kz){
    const a=Math.hypot(hx-kx,hy-ky,hz-kz);
    const b=Math.hypot(kx-x,ky-y,kz-z);
    // rigMetadata intentionally collapses unused joint coordinates onto the
    // actual rock. Such a pose must not draw a temporary invented link.
    return a > 0.5 && b > 0.5;
}
/** Interpolate only the same true physical identity, with an atomic leg
 * lifecycle. Do not lerp a live knee to an inactive foot-anchor placeholder. */
export function interpolateRockPose(r, b, t, articulated=false) {
    if (!b || r.serial !== b.serial || r.generation !== b.generation)
        return r.limb >= 0 ? { ...r, jointValid: jointValid(r) } : r;
    const size=articulated&&r.owner>=0&&r.owner===b.owner&&r.limb===b.limb&&Number.isFinite(b.pieceSize)&&Number.isFinite(r.pieceSize)&&b.pieceSize>0&&r.pieceSize>0?{pieceSize:lerp(b.pieceSize,r.pieceSize,t)}:{};
    if (r.limb < 0 || r.owner < 0) return { ...r, ...size, x: lerp(b.x, r.x, t), y: lerp(b.y, r.y, t), z: lerp(b.z, r.z, t) };
    const sameLeg = r.limb >= 0 && b.limb === r.limb && b.owner === r.owner && r.owner >= 0;
    const now = jointValid(r),
        prev = jointValid(b);
    const out = { ...r, ...size, jointValid: now };
    for (const k of coords) out[k] = lerp(b[k], r[k], t);
    if (sameLeg && now && prev) {
        for (const k of joints) out[k] = lerp(b[k], r[k], t);
    } else if (now) {
        // New actual articulated state, keep its complete pose coherent.
        for (const k of coords) out[k] = r[k];
    } else if (r.limb >= 0) {
        // Current state has no actual leg: collapse both joints to the
        // interpolated real foot/rock itself, never a phantom stretched link.
        for (const prefix of ['hip', 'knee']) for (const c of coords) out[prefix + c.toUpperCase()] = out[c];
    }
    return out;
}
