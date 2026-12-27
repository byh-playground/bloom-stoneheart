// Conservative bounds of all three existing jointHull facet polygons. The
// actual endpoints are already interpolated/projected, their enclosing
// radius covers the maximum possible normal offset of the authored points.
// Test the actual scene transform in the real raster viewport, before path
// tessellation. A two-pixel guard retains AA/rounding boundary cases.
export function jointHullOutside(u,v,wide,narrow,transform,width,height){
  const pad=Math.max(wide,narrow*1.1),[a,b,c,d,e,f]=transform;
  const ux=a*u[0]+c*u[1]+e,uy=b*u[0]+d*u[1]+f,
        vx=a*v[0]+c*v[1]+e,vy=b*v[0]+d*v[1]+f;
  const px=pad*(Math.abs(a)+Math.abs(c)),py=pad*(Math.abs(b)+Math.abs(d)),guard=2;
  return Math.max(ux,vx)+px < -guard || Math.min(ux,vx)-px > width+guard ||
    Math.max(uy,vy)+py < -guard || Math.min(uy,vy)-py > height+guard;
}
