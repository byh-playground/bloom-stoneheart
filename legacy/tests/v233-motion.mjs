import {chromium} from "../../qa-tools/node_modules/playwright/index.mjs";
import fs from "node:fs/promises";import {pathToFileURL} from "node:url";import {resolve} from "node:path";
import crypto from "node:crypto";
const out="evidence/v233-motion";await fs.mkdir(out+"/frames",{recursive:true});const frames=[],rows=[],errors=[],marks={};
const b=await chromium.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true,args:["--mute-audio","--use-angle=d3d11","--enable-gpu"]});
const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}),cd=await p.context().newCDPSession(p);
p.on("pageerror",e=>errors.push(e.stack??e.message));const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const read=()=>p.evaluate(()=>{const d=stoneheartDiagnostics,f=d.authority,a=f.actors[0];return{tick:f.tick,phase:f.phase,mode:d.mode,a,rocks:f.rocks,events:d.events};});
const record=(s,label)=>rows.push({wall:Date.now()/1000,label,tick:s.tick,a:{x:s.a.x,y:s.a.y,z:s.a.z,n:s.a.n,life:s.a.life,air:s.a.air,grounded:s.a.grounded},events:s.events.filter(e=>e.who===0&&["attach","leap","spend","hit","roll","shot"].includes(e.type))});
async function mark(s,name){marks[name]={wall:Date.now()/1000,tick:s.tick,a:s.a};await p.screenshot({path:out+"/"+name+".png"});}
try{
 await p.goto(pathToFileURL(resolve("release/stoneheart-v233-gamekit-20hz-atomic.html")).href+"?diagnostics");await p.locator("#begin:enabled").waitFor({timeout:30000});await p.locator("#begin").tap();
 await p.waitForTimeout(1500);await p.screenshot({path:out+"/prequel.png"});
 if(await p.locator("#skip").isVisible())await p.locator("#skip").tap();await p.waitForFunction(()=>stoneheartDiagnostics?.authority?.phase===1);
 const j=await p.locator("#stick").boundingBox(),joy={x:j.x+j.width/2,y:j.y+j.height/2};
 let held=false;async function steer(x,y){const L=Math.hypot(x,y);if(L<2){if(held)await cd.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});held=false;return;}await cd.send("Input.dispatchTouchEvent",{type:held?"touchMove":"touchStart",touchPoints:[{x:joy.x+36*x/L,y:joy.y+36*y/L,id:1}]});held=true;}
 async function collect(s){const a=s.a,t=s.rocks.filter(r=>r.owner<0&&!r.spent&&!r.shot&&!r.special&&r.k<=a.coreStage&&r.z<45&&D(r,a)<500).sort((u,v)=>D(u,a)-D(v,a))[0];if(t&&D(t,a)>12)await steer(t.x-a.x,t.y-a.y);else if(t)await steer(0,0);else await steer(100,0);}
 let s=await read(),limit=Date.now()+25000;
 while(Date.now()<limit&&s.a.life&&!(s.a.n>=3&&s.a.canLeap)){await collect(s);await p.waitForTimeout(110);s=await read();}
 await mark(s,"before-motion");record(s,"before");
 cd.on("Page.screencastFrame",e=>{cd.send("Page.screencastFrameAck",{sessionId:e.sessionId}).catch(()=>{});if(e.metadata.timestamp)frames.push([e.metadata.timestamp,e.data]);});await cd.send("Page.startScreencast",{format:"jpeg",quality:86,everyNthFrame:1});
 let t=Date.now();while(Date.now()-t<1600&&s.a.life){await steer(100,Date.now()-t<700?-25:25);await p.waitForTimeout(110);s=await read();record(s,"turn");}
 await steer(0,0);s=await read();await mark(s,"turn");await p.locator("#leap").tap();t=Date.now();let landed=false,paid=false;
 while(Date.now()-t<9500&&s.a.life){s=await read();record(s,landed?"rebuild":"flight");if(!landed&&s.events.some(e=>e.type==="leap"&&e.who===0)&&!s.a.air&&s.a.grounded){landed=true;await mark(s,"landed");}
 if(landed){await collect(s);if(!paid&&s.a.n>0){paid=true;await mark(s,"rebuild");}}
 await p.waitForTimeout(110);}
 await steer(0,0);s=await read();record(s,"end");await cd.send("Page.stopScreencast");await mark(s,"end");
 const unique=frames.reduce((n,f,i)=>n+(i===0||f[1]!==frames[i-1][1]?1:0),0);
 const info={errors,frames:frames.length,distinctAdjacent:unique,seconds:frames.at(-1)[0]-frames[0][0],fps:(frames.length-1)/(frames.at(-1)[0]-frames[0][0]),maxGapMs:Math.max(...frames.slice(1).map((x,i)=>(x[0]-frames[i][0])*1000)),marks,mode:s.mode};console.log(JSON.stringify(info));
 await fs.writeFile(out+"/summary.json",JSON.stringify(info,null,2));await fs.writeFile(out+"/trace.json",JSON.stringify(rows));
 for(let i=0;i<frames.length;i++)await fs.writeFile(out+"/frames/"+String(i).padStart(5,"0")+".jpg",Buffer.from(frames[i][1],"base64"));
 await fs.writeFile(out+"/frames/timestamps.json",JSON.stringify(frames.map(f=>f[0])));
}finally{await b.close()}
