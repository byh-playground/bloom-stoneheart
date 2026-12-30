import {chromium} from "../../qa-tools/node_modules/playwright/index.mjs";
import fs from "node:fs/promises";import {pathToFileURL} from "node:url";import {resolve} from "node:path";
const b=await chromium.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true,args:["--mute-audio","--use-angle=d3d11","--enable-gpu"]});
const out="evidence/v233-native-20hz";await fs.mkdir(out,{recursive:true});const all=[];
const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),quant=(a,q)=>a.length?a.slice().sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*q))]:null;
for(const mode of ["within","across"]){
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}),cd=await p.context().newCDPSession(p),errors=[];
 p.on("pageerror",e=>errors.push(e.stack??e.message));p.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
 await p.addInitScript(()=>{window.__contacts=[];for(const type of ["pointerdown","pointerup","pointercancel","gotpointercapture","lostpointercapture","touchstart","touchend","touchcancel"])document.addEventListener(type,e=>__contacts.push({type,target:e.target?.id??e.target?.tagName,pointerId:e.pointerId,pointerType:e.pointerType,isTrusted:e.isTrusted,wall:performance.timeOrigin+performance.now(),tick:window.stoneheartDiagnostics?.authority?.tick,active:e.touches?[...e.touches].map(t=>({id:t.identifier,target:t.target?.id})):null}),true);});
 let error=null,launch=null,prior=null,held=false,thumb=null,startWall=null;const capturedFrames=[];
 const read=()=>p.evaluate(()=>{const d=window.stoneheartDiagnostics,f=d?.authority;return f?{tick:f.tick,phase:f.phase,a:f.actors[0],rocks:f.rocks,events:d.events,mode:d.mode}:null});
 try{
  await p.goto(pathToFileURL(resolve("release/stoneheart-v233-gamekit-20hz-atomic.html")).href+"?diagnostics");
  await p.locator("#begin:enabled").waitFor({timeout:30000});
  await p.screenshot({path:out+"/"+mode+"-title.png"});await p.locator("#begin").tap();
  if(await p.locator("#skip").isVisible())await p.locator("#skip").tap();
  await p.waitForFunction(()=>window.stoneheartDiagnostics?.authority?.phase===1,{},{timeout:30000});
  const j=await p.locator("#stick").boundingBox(),joy={x:j.x+j.width/2,y:j.y+j.height/2},l=await p.locator("#leap").boundingBox(),action={x:l.x+l.width/2,y:l.y+l.height/2,id:2};
  async function steer(dx,dy){const L=Math.hypot(dx,dy);if(L<2){if(held)await cd.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});held=false;thumb=null;return;}thumb={x:joy.x+36*dx/L,y:joy.y+36*dy/L,id:1};await cd.send("Input.dispatchTouchEvent",{type:held?"touchMove":"touchStart",touchPoints:[thumb]});held=true;}
  async function advance(t,n=1){await p.waitForFunction(q=>window.stoneheartDiagnostics?.authority?.tick>=q.t+q.n,{t,n},{timeout:5000});return read();}
  let s=await read();startWall=Date.now();const end=startWall+25000;
  while(Date.now()<end&&s.a.life){if(capturedFrames.length<20)capturedFrames.push(s.frame);
   if(s.a.n>=3&&s.a.canLeap){await steer(100,5);s=await advance(s.tick,1);if(s.a.canLeap&&s.a.n>=3){prior=s.rocks.filter(r=>r.owner===0&&!r.special).map(r=>({id:r.id,serial:r.serial}));const startTick=s.tick,thumbCopy={...thumb};
     await cd.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[thumbCopy,action]});
     if(mode==="across")await advance(startTick,1);
     await cd.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[thumbCopy]});
     launch={startTick,prior,mode};
     await p.waitForTimeout(300);await p.screenshot({path:out+"/"+mode+"-leap.png"});await steer(0,0);break;}}
   const a=s.a,rocks=s.rocks.filter(r=>r.owner<0&&!r.spent&&!r.shot&&!r.special&&r.k<=a.coreStage&&r.z<45&&D(r,a)<500).sort((u,v)=>D(u,a)-D(v,a));
   const t=rocks[0];if(t&&D(t,a)>12)await steer(t.x-a.x,t.y-a.y);else if(t)await steer(0,0);else await steer(100,0);
   s=await advance(s.tick,2);
  }
  if(held)await cd.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await p.waitForTimeout(4500);await p.screenshot({path:out+"/"+mode+"-end.png"});
 }catch(e){error=e.message;errors.push(error);}
 const d=await p.evaluate(()=>{const d=window.stoneheartDiagnostics;return d?{mode:d.mode,authority:{tick:d.authority.tick,phase:d.authority.phase,a:d.authority.actors[0],rocks:d.authority.rocks},events:d.events,qa:d.qa,mainPerf:d.mainPerf,presentationFrames:d.presentationFrames,inputIngress:d.inputIngress,inputEffects:d.inputEffects,renderedFrames:d.renderedFrames,contacts:window.__contacts}:null});
 const frames=d?.presentationFrames?.filter(x=>x.authorityTick>=180)??[],gaps=frames.slice(1).map((x,i)=>x.wall-frames[i].wall),samples=d?.qa?.filter(e=>e.type==="qaPerf").flatMap(e=>e.samples)??[],validSamples=samples.filter(q=>q.tick>=180),leaps=d?.events?.filter(e=>e.type==="leap"&&e.who===0)??[];
 const metrics={frames:frames.length,renderFPS:frames.length>1?(frames.length-1)*1000/(frames.at(-1).wall-frames[0].wall):null,frameP95:quant(gaps,.95),maxGap:Math.max(0,...gaps),actualTPS:validSamples.length>1?(validSamples.at(-1).tick-validSamples[0].tick)*1000/(validSamples.at(-1).wall-validSamples[0].wall):null,simP95:quant(validSamples.map(q=>q.sim),.95),over50:validSamples.filter(q=>q.sim>50).length,headroomP50:quant(frames.map(x=>x.headroomMs),.5),headroomP95:quant(frames.map(x=>x.headroomMs),.95),held:frames.filter(x=>x.held).length,clamped:frames.filter(x=>x.clamped).length,backlog:frames.filter(x=>x.backlog).length};
 const result={mode,error,errors,launch,metrics,d,leaps,samples:capturedFrames};all.push(result);
 await fs.writeFile(out+"/"+mode+".json",JSON.stringify(result));
 console.log(JSON.stringify({mode,error,errors,worker:d?.mode,launch,metrics,leaps:leaps.map(e=>({tick:e.tick,consumed:e.consumedSerials,seq:e.qaInputSeq})),effects:d?.inputEffects,contacts:d?.contacts?.filter(e=>e.target==="leap")}));
 await p.close();
}
await fs.writeFile(out+"/summary.json",JSON.stringify(all.map(r=>({mode:r.mode,error:r.error,errors:r.errors,launch:r.launch,metrics:r.metrics,worker:r.d?.mode,leaps:r.leaps,effects:r.d?.inputEffects})),null,2));await b.close();



