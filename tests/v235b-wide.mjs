import {chromium} from "../../qa-tools/node_modules/playwright/index.mjs";import fs from "node:fs/promises";import {pathToFileURL} from "node:url";import {resolve} from "node:path";
const out="evidence/v235b-wide";await fs.mkdir(out+"/frames",{recursive:true});const frames=[],rows=[],errors=[],marks={};const b=await chromium.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true,args:["--mute-audio","--use-angle=d3d11","--enable-gpu"]});const p=await b.newPage({viewport:{width:960,height:540},deviceScaleFactor:1}),cd=await p.context().newCDPSession(p);p.on("pageerror",e=>errors.push(e.message));const read=()=>p.evaluate(()=>{let d=stoneheartDiagnostics,f=d.authority;return{tick:f.tick,phase:f.phase,a:f.actors[0],events:d.events,mode:d.mode,rocks:f.rocks}});const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
let active=new Set();async function steer(x,y){const L=Math.hypot(x,y);let want=new Set();if(L>10){if(x/L>.25)want.add("ArrowRight");if(x/L<-.25)want.add("ArrowLeft");if(y/L>.25)want.add("ArrowDown");if(y/L<-.25)want.add("ArrowUp");}for(let k of active)if(!want.has(k))await p.keyboard.up(k);for(let k of want)if(!active.has(k))await p.keyboard.down(k);active=want;}
try{await p.goto(pathToFileURL(resolve("release/stoneheart-v235b-fx-impact.html")).href+"?diagnostics");await p.locator("#begin:enabled").waitFor({timeout:30000});await p.locator("#begin").click();if(await p.locator("#skip").isVisible())await p.locator("#skip").click();await p.waitForFunction(()=>stoneheartDiagnostics?.authority?.phase===1);
 let s=await read(),launch=0,limit=Date.now()+48000,capturing=false,start=0,best=0;
 cd.on("Page.screencastFrame",e=>{cd.send("Page.screencastFrameAck",{sessionId:e.sessionId}).catch(()=>{});if(e.metadata.timestamp)frames.push([e.metadata.timestamp,e.data]);});
 while(Date.now()<limit&&s.a.life){const a=s.a;rows.push({wall:Date.now()/1000,tick:s.tick,x:a.x,y:a.y,z:a.z,n:a.n,life:a.life});if(a.x>best+100){best=a.x;await p.screenshot({path:out+"/x"+Math.round(a.x)+".png"});}
 if(a.x>950&&!capturing){capturing=true;start=Date.now();await cd.send("Page.startScreencast",{format:"jpeg",quality:83,everyNthFrame:1});}
 if(capturing&&Date.now()-start>14000)break;
 if(a.n>=4&&a.canLeap&&a.x<1040&&!a.air&&s.tick-launch>=25){await steer(100,1200-a.y);await p.keyboard.press("KeyK");launch=s.tick;}
 else if(a.n<4&&!a.air){const t=s.rocks.filter(r=>r.owner<0&&!r.spent&&!r.shot&&!r.special&&r.k<=a.coreStage&&r.z<45&&D(r,a)<230&&r.x>a.x-60).sort((u,v)=>D(u,a)-D(v,a))[0];if(t)await steer(t.x-a.x,t.y-a.y);else await steer(100,1200-a.y);}
 else await steer(100,Math.abs(1200-a.y)>35?1200-a.y:0);
 await p.waitForTimeout(120);s=await read();}
 await steer(0,0);if(capturing)await cd.send("Page.stopScreencast");await p.screenshot({path:out+"/end.png"});
 const info={errors,end:{tick:s.tick,x:s.a.x,y:s.a.y,n:s.a.n,life:s.a.life},best,frames:frames.length,seconds:frames.length?frames.at(-1)[0]-frames[0][0]:0,fps:frames.length>1?(frames.length-1)/(frames.at(-1)[0]-frames[0][0]):0,distinctAdjacent:frames.reduce((n,f,i)=>n+(i===0||f[1]!==frames[i-1][1]?1:0),0)};
 await fs.writeFile(out+"/summary.json",JSON.stringify(info,null,2));await fs.writeFile(out+"/trace.json",JSON.stringify(rows));for(let i=0;i<frames.length;i++)await fs.writeFile(out+"/frames/"+String(i).padStart(5,"0")+".jpg",Buffer.from(frames[i][1],"base64"));await fs.writeFile(out+"/frames/timestamps.json",JSON.stringify(frames.map(f=>f[0])));console.log(JSON.stringify(info));
}finally{await b.close()}




