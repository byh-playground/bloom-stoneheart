import {
    rockPoint,
    rockOffset,
    rockOffsetMagnitude,
    hasRockOffset,
    rockLimb,
    setRockPlanted,
} from './rock-motion-columns.js';
import { actualLegContactLinks } from './articulated-link-geometry.js';
// Preview rows are detached, whereas native rows have typed numeric authority.
// Every read and plant write follows the explicitly selected owner source.
export const ownerPoint = (w, r, view) => (view ? view.point(r) : rockPoint(w, r));
export const ownerOffsetMagnitude = (w, r, view) => (view ? view.offsetMagnitude(r) : rockOffsetMagnitude(w, r));
export const ownerLinks = (w, r, scale, view) =>
    view ? view.links(r, scale) : actualLegContactLinks(r, scale, w.rockMotion);
export const ownerLimb = (w, r, view) => (view ? view.limb(r) : rockLimb(w, r));
export function setOwnerPlanted(w, r, value, view) {
    if (view) view.setPlanted(r, value);
    else setRockPlanted(w, r, value);
}
export function ownerOffsetSnapshot(w, r, view) {
    if (view) return view.offset(r) ? { ...view.offset(r) } : null;
    return hasRockOffset(w, r) ? { ...rockOffset(w, r) } : null;
}
// The native snake intake deliberately retains rock identity; only an explicit
// preview supplies coordinates. An absent actual row uses the existing segment.
export function snakeParentSource(w, id, segment, view) {
    return view && w.rocks[id] ? view.point(w.rocks[id]) : (w.rocks[id] ?? segment);
}
