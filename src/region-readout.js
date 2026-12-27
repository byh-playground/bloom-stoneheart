import {tickTime} from "./time.js";
import { GALLERY_SITE, faultBoundsAtY } from "./fault-site.js";
/** Pure presentation classification; no simulation or geographical state writes. */
const galleryMargin=p=>{const b=faultBoundsAtY(GALLERY_SITE,p.y);return Math.min(p.x-b.left,b.right-p.x,p.y-GALLERY_SITE.y0,GALLERY_SITE.y1-p.y);};
export function rawRegion(p, context = null) {
  if(context?.waterSiteId===1&&galleryMargin(p)>=0)return 5;
  if (p.x < 1060) return 0;
  if (p.x > 2940 && p.y < 1000) return 1;
  if (p.y > 1500) return 2;
  if (p.y < 870) return 3;
  return 4;
}
const margin = (p,id,context) => {
  if(id===5)return context?.waterSiteId===1?galleryMargin(p):-Infinity;
  const outsideCrater = Math.max(2940 - p.x, p.y - 1000);
  switch (id) {
    case 0:
      return 1060 - p.x;
    case 1:
      return Math.min(p.x - 2940, 1000 - p.y);
    case 2:
      return Math.min(p.x - 1060, p.y - 1500);
    case 3:
      return Math.min(p.x - 1060, 870 - p.y, outsideCrater);
    default:
      return Math.min(p.x - 1060, p.y - 870, 1500 - p.y, outsideCrater);
  }
};
// Offline visual bake shares the existing authoritative presentation boundary.
export const regionMargin=margin;
/** A region name is an arrival cue, not an instantaneous boundary sensor.
 *  Keep it stable while mining or fighting near a seam. Use only authority
 *  ticks; render frequency and pause/resume cannot create extra arrivals. */
export function createRegionReadout({ depth = 38, holdMs = 500 } = {}) {
  let current = -1,
    pending = -1,
    since = -1,
    last = -1;
  const reset = () => {
    current = pending = -1;
    since = last = -1;
  };
  return {
    reset,
    update(p, tick, context=null) {
      const nowMs=tickTime(tick);
      if (tick < last) reset();
      last = tick;
      const region = rawRegion(p,context);
      if (current < 0) {
        current = region;
        pending = -1;
        return { region: current, changed: true };
      }
      if (region === current || margin(p,region,context)<depth || (current===5&&context?.waterSiteId===1&&galleryMargin(p)>-depth)) {
        pending = -1;
        return { region: current, changed: false };
      }
      if (pending !== region) {
        pending = region;
        since = nowMs;
      }
      if (nowMs - since >= holdMs) {
        current = region;
        pending = -1;
        return { region: current, changed: true };
      }
      return { region: current, changed: false };
    },
  };
}
