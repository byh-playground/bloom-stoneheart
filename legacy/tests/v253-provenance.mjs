import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,readdirSync} from 'node:fs';import {createHash} from 'node:crypto';
const here=new URL('../',import.meta.url),base=new URL('../../v252a-trench-strata-mask/',import.meta.url),read=(root,p)=>readFileSync(new URL(p,root));
function files(root,p){const out=[];for(const e of readdirSync(new URL(p,root),{withFileTypes:true})){const q=p+e.name;if(e.isDirectory())out.push(...files(root,q+'/'));else out.push(q);}return out.sort();}
const digest=(r,p)=>createHash('sha256').update(read(r,p)).digest('hex');
test('v253 only published biped contact shadow, authority, motion, terrain, depth and GameKit unchanged',()=>{
 const old=files(base,'src/'),now=files(here,'src/'),added=now.filter(x=>!old.includes(x)),removed=old.filter(x=>!now.includes(x)),changed=old.filter(p=>now.includes(p)&&digest(here,p)!==digest(base,p));assert.deepEqual(added,['src/biped-contact-shadow.js']);assert.deepEqual(removed,[]);assert.deepEqual(changed,['src/render.js']);
});
test('all frozen v252a baked terrain and source asset files byte exact',()=>{
 const old=files(base,'assets/'),now=files(here,'assets/');assert.deepEqual(now,old);for(const p of old)assert.equal(digest(here,p),digest(base,p),p);
});
