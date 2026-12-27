import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync}from"node:fs";
import vm from"node:vm";
import {tunnelWidth}from"../src/world.js";
import {IRON_SADDLE}from"../src/route-site.js";
const here=new URL("../",import.meta.url),base=new URL("../../v242c2-crowd-contact-lifecycle/",import.meta.url),read=(root,p)=>readFileSync(new URL(p,root));
test("offline mine collision aperture exactly matches actual world width for all x including flare",()=>{
 const js=read(here,"src/landscape.js").toString("utf8").replaceAll("export function","function");
 const box={};vm.runInNewContext("const IRON_SADDLE_TRAILS="+JSON.stringify(IRON_SADDLE.trails)+";"+js+";globalThis.mineBounds=mineProjectedBounds;globalThis.rail=railY;",box);
 for(let x=-650;x<=1060;x+=.75){const q=box.mineBounds(x),r=tunnelWidth(x);assert.equal(q.upper,(1200-r)*.62);assert.equal(q.lower,(1200+r)*.62);assert.equal(q.exit,1060);}
 assert.equal(box.mineBounds(800).lower-box.mineBounds(800).upper,124);
 for(let x=0;x<=925;x+=5){const q=box.mineBounds(x),y=box.rail(x);assert.ok(y-15>q.upper&&y+15<q.lower);}
});
test("all runtime source modules except offline landscape and new bake artist module retain exact bytes",()=>{
 function walk(path){for(const e of readdirSync(new URL(path,base),{withFileTypes:true})){const p=path+e.name;if(e.isDirectory())walk(p+"/");else if(p!=="src/landscape.js")assert.deepEqual(read(here,p),read(base,p),p);}}
 walk("src/");
});
test("unchanged terrain atlas exact bytes outside mine footprint, all 2px raw seam overlaps equal",()=>{
 const audit=JSON.parse(read(here,"evidence/atlas-diff.json"));
 assert.equal(audit.tiles.length,40);assert.equal(audit.changed,12);assert.equal(audit.unchangedWebpExact,28);assert.equal(audit.pngSeamMax,0);
 assert.ok(audit.changedWorldBounds[2]<=1060);
 for(const q of audit.tiles)if(!q.changed)for(const suffix of [".png",".webp"])assert.deepEqual(read(here,"assets/baked/"+q.tile+suffix),read(base,"assets/baked/"+q.tile+suffix),q.tile+suffix);
 for(const q of audit.tiles.filter(q=>q.changed))assert.ok(q.worldBounds[2]<=1060);
});
