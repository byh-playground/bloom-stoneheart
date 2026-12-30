/** Existing world obstacle art layout, shared by drawing and the presentation
 * obstruction test. Coordinates are normalized by the actual barrier radius.
 * No change to the authoritative obstacle footprint or existing texture style. */
export function barrierSprites(a) {
  if (a.kind) {
    return [-1, 0, 1].map((j) => ({
      name: "material-ore",
      x: j * 0.46,
      y: Math.abs(j) * 0.16 - 0.17,
      w: 1 - 0.12 * Math.abs(j),
      h: 0.87 - 0.08 * Math.abs(j),
    }));
  }
  // Dedicated whole-bedrock environment artwork, not enlarged actor parts.
  // Its base remains at the actual projected collision footprint and its
  // upper silhouette stays within the prior composite envelope. One atlas
  // quad replaces four; the same real layout drives occlusion and drawing.
  // The recognizable dead giant is the existing authored 96wu bedrock
  // barrier at (1590,1155), not an extra obstacle, loot, or added state.
  if(a.x===1590&&a.y===1155&&a.r===96)
    return [{name:"barrier-giant-landmark",x:0,y:-.39,w:2.0,h:1.73}];
  // The two existing physical quarry ridges, not new solid or empty
  // decoration. Exact existing projected envelope and contact shadow.
  if(a.x===2110&&a.y===750&&a.r===89)
    return [{name:"barrier-quarry-0",x:0,y:-.39,w:2.0,h:1.73}];
  if(a.x===2300&&a.y===650&&a.r===95)
    return [{name:"barrier-quarry-1",x:0,y:-.39,w:2.0,h:1.73}];
  const variant=a.x>2500?1:((Math.floor(a.x/19)+Math.floor(a.y/23))%2===0?0:2);
  return [{name:"barrier-painted-"+variant,x:0,y:-.39,w:2.0,h:1.73}];
}
export const barrierKey = (a) => [a.x, a.y, a.r, a.kind].join(":");
export function barrierOcclusion(a, p, pieces, py = 0.62, layout = barrierSprites(a)) {
  if (!p.life || a.broken || a.y <= p.y) return 0;
  const coverage = (x, y, z, r) => {
    const sy = y * py - z;
    let amount = 0;
    for (const sp of layout) {
      const xc = a.x + sp.x * a.r,
        yc = a.y * py + sp.y * a.r;
      const halfX = sp.w * a.r * 0.5,
        halfY = sp.h * a.r * 0.5;
      if (Math.abs(x - xc) > halfX + r || Math.abs(sy - yc) > halfY + r) continue;
      const ox = Math.max(0, Math.min(x + r, xc + halfX) - Math.max(x - r, xc - halfX));
      const oy = Math.max(0, Math.min(sy + r, yc + halfY) - Math.max(sy - r, yc - halfY));
      amount = Math.max(amount, (ox * oy) / (4 * r * r));
    }
    return amount;
  };
  const core = coverage(p.coreX ?? p.x, p.coreY ?? p.y, p.hz ?? p.z ?? 0, 10 * (p.coreScale ?? 1));
  if (core >= 0.2) return Math.min(1, core * 2);
  let partial = 0;
  for (const r of pieces) partial = Math.max(partial, coverage(r.x, r.y, r.z, Math.max(4, (r.pieceSize || 12) / 2)));
  return Math.max(core * 2, partial * 0.7);
}
