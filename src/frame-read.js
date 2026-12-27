import {SIZE,AK,RK,VK,BK} from "./frame-layout.js";
export {SIZE,AK,RK,VK,BK} from "./frame-layout.js";
export {STEP} from "./time.js";
// The transport tick is the first Float32. Avoid allocating thousands of
// decoded objects for render frames that have no new authoritative state.
export function readTick(bytes, offset = 0) {
  return new Float32Array(bytes.buffer, bytes.byteOffset + offset, 1)[0];
}
const packedFrames=new WeakMap();
export const ROCK_FIELDS=Object.freeze(Object.fromEntries(RK.map((key,i)=>[key,i])));
export const packedRockTable=frame=>frame&&packedFrames.get(frame);
export function copyPackedRock(table,index,out={}){
  const start=index*RK.length;
  for(let k=0;k<RK.length;k++)out[RK[k]]=table.values[start+k];
  return out;
}
export function rockAt(frame,index){
  const table=packedRockTable(frame);
  if(!table)return frame?.rocks?.[index];
  if(!Number.isInteger(index)||index<0||index>=table.count)return undefined;
  return table.rows[index]??(table.rows[index]=copyPackedRock(table,index));
}
export function read(bytes){return readFrame(bytes,false);}
export function readPacked(bytes){return readFrame(bytes,true);}
function readFrame(bytes,packed) {
  const f = new Float32Array(bytes.buffer, bytes.byteOffset, SIZE / 4);
  let i = 12;
  function rows(n, keys) {
    return Array.from({ length: n }, () => {
      const o = {};
      for (const k of keys) o[k] = f[i++];
      return o;
    });
  }
  const frame={
    tick: f[0],
    phase: f[1],
    surface: f[2],
    best: f[3],
    reclaimed: f[4],
    giantFelled: f[5],
    waterSurface:f[10]===-9999?null:f[10],
    waterSiteId:f[11],
    actors: rows(f[6], AK),
  };
  if(packed){
    const count=f[7],end=i+count*RK.length;
    if(!Number.isInteger(count)||count<0||end>f.length)throw new RangeError("invalid rock table");
    // The host recycles the transferred buffer after this callback. Keep only
    // the used rock rows in private owned storage, never a transport view.
    const table={count,values:f.slice(i,end),rows:new Array(count)};
    i=end;packedFrames.set(frame,table);
    // Existing read-only consumers/diagnostics retain exact array semantics.
    // Materialize only when they actually ask for the full rock array.
    Object.defineProperty(frame,"rocks",{enumerable:true,get(){
      for(let j=0;j<count;j++)rockAt(frame,j);
      return table.rows;
    }});
  }else frame.rocks=rows(f[7],RK);
  frame.barriers=rows(f[8],BK);
  frame.veins=rows(f[9],VK);
  return frame;
}
