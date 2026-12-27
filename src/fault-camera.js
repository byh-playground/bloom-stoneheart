import { faultBoundsAtY } from "./fault-site.js";

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const smooth = (x) => x * x * (3 - 2 * x);

/** Presentation-only local route composition. Keep a legible actor and show
 * both real bank lips in portrait without forcing a route or manipulating physics.
 * Combat composition remains higher priority; caller's existing camera spring
 * handles appearance/disappearance of this composition. */
export function faultCamera(site, player, { w, h, cx, cy, zoom }) {
  if (!site || w >= h || !player.life || player.air) return null;
  const y = clamp(player.y, site.y0, site.y1);
  const b = faultBoundsAtY(site, y);
  const dx = Math.max(b.left - player.x, player.x - b.right, 0);
  const dy = Math.abs(y - player.y);
  const distance = Math.hypot(dx, dy);
  if (distance >= 170) return null;
  const weight = smooth(clamp((170 - distance) / 105, 0, 1));
  const bodyPad = clamp(20 + Math.sqrt(Math.max(0, player.mass || 0)) * 2.5, 24, 45);
  const left = Math.min(b.left - 28, player.x - bodyPad),
    right = Math.max(b.right + 28, player.x + bodyPad);
  const fit = (w - 36) / (right - left);
  // Never shrink a body to a tiny dot to fit a very distant edge.
  const fitZoom = Math.min(zoom, Math.max(0.72, fit));
  const wanted = (left + right) * 0.5;
  // Explicit screen-safe envelope for the actor before applying camera smoothing.
  const maxShift = Math.max(0, (w * 0.5 - bodyPad * fitZoom - 18) / fitZoom);
  const center = clamp(wanted, player.x - maxShift, player.x + maxShift);
  return { cx: cx + (center - cx) * weight, cy, zoom: zoom + (fitZoom - zoom) * weight, weight };
}
