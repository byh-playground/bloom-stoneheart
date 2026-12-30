// Dense scratch, valid only within a synchronous native simulation tick.
// Float64 preserves JS Number geometry including signed zero. No new object
// authority, no fixed storage limit, and no stale row across logical reset.
export class TickPoseTable {
  #values=new Float64Array(0);
  #present=new Uint8Array(0);
  #stride;
  constructor(stride){this.#stride=stride;}
  reset(count){
    if(count>this.#present.length){
      const n=Math.max(count,32,this.#present.length*2);
      this.#values=new Float64Array(n*this.#stride);
      this.#present=new Uint8Array(n);
    }else this.#present.fill(0);
  }
  #ensure(id){
    if(!Number.isSafeInteger(id)||id<0)throw RangeError("pose id");
    if(id>=this.#present.length){
      const n=Math.max(id+1,32,this.#present.length*2),v=new Float64Array(n*this.#stride),p=new Uint8Array(n);
      v.set(this.#values);p.set(this.#present);this.#values=v;this.#present=p;
    }
    this.#present[id]=1;return id*this.#stride;
  }
  set(id,p,t){
    const o=this.#ensure(id),v=this.#values;
    v[o]=p.x;v[o+1]=p.y;v[o+2]=p.z;if(this.#stride===4)v[o+3]=t;
  }
  getInto(id,out){
    if(!this.#present[id])return null;
    const o=id*this.#stride,v=this.#values;
    out.x=v[o];out.y=v[o+1];out.z=v[o+2];if(this.#stride===4)out.t=v[o+3];
    return out;
  }
}
const scratch=new WeakMap();
export function beginTickPoses(w,count){
  let q=scratch.get(w);
  if(!q){q={prior:new TickPoseTable(3),attach:new TickPoseTable(4)};scratch.set(w,q);}
  q.prior.reset(count);q.attach.reset(count);return q;
}
