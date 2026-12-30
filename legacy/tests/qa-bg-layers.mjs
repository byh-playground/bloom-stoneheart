import {IRON_SADDLE} from "../src/route-site.js";
import {chromium} from "../../qa-tools/node_modules/playwright/index.mjs";import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
const b=await chromium.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true,args:["--disable-gpu"]});
try{
 const p=await b.newPage();let js=readFileSync("src/landscape.js","utf8").replaceAll("export function","function");
 js=js.replace("paintFieldMaterial(c,b,view.art||{});","globalThis.__snap('00-base');paintFieldMaterial(c,b,view.art||{});globalThis.__snap('01-field');")
 .replace("paintMineRecess(c,b,view.art||{});paintPortalMass(c,b,view.art||{});","globalThis.__snap('02-before-mine');paintMineRecess(c,b,view.art||{});globalThis.__snap('03-recess');paintPortalMass(c,b,view.art||{});globalThis.__snap('08-final');")
 .replace(" // Real low outer foot, inside x<=1060"," globalThis.__snap('04-substrate');\n // Real low outer foot, inside x<=1060")
 .replace(" // Deep rear shoulder:"," globalThis.__snap('05-low-foot');\n // Deep rear shoulder:")
 .replace(" // Continuous contact AO follows"," globalThis.__snap('06-shoulders');\n // Continuous contact AO follows")
 .replace(" // Warmth from the actual opening:"," globalThis.__snap('07-contact');\n // Warmth from the actual opening:");
 await p.addScriptTag({content:"const IRON_SADDLE_TRAILS="+JSON.stringify(IRON_SADDLE.trails)+";"+js+";globalThis.drawLandscape=drawLandscape"});
 const art={};for(const k of ["jade-bg","column0","column2","prop-support","cliff-paint-original","ground-paint-original","portal-shoulder-0","portal-shoulder-1"])art[k]="data:image/png;base64,"+readFileSync("assets/"+k+".png").toString("base64");
 const shots=await p.evaluate(async art=>{const img={};await Promise.all(Object.entries(art).map(async([k,u])=>{const i=new Image;i.src=u;await i.decode();img[k]=i}));const X=620,Y=360,W=900,H=780,R=.75,c=document.createElement("canvas");c.width=W*R;c.height=H*R;const g=c.getContext("2d",{willReadFrequently:true});g.setTransform(R,0,0,R,-X*R,-Y*R);let out={};globalThis.__snap=k=>{out[k]=c.toDataURL("image/png").split(",")[1]};drawLandscape(g,{x:X+W/2,y:(Y+H/2)/.62,w:W*R,h:H*R,zoom:R,art:img},{});return out;},art);
 mkdirSync("evidence/layers",{recursive:true});for(const [k,v] of Object.entries(shots))writeFileSync("evidence/layers/"+k+".png",Buffer.from(v,"base64"));console.log(Object.keys(shots))
}finally{await b.close()}
