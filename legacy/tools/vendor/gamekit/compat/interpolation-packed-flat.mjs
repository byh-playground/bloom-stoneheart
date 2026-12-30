// Reproduce StoneHeart's retained numeric packed-row adapter against Kit 0.83.2
// source; never patch an upstream checkout or alter the released official bytes.
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
class PackedFlatCarry {
    static replaceOnce(source, anchor, replacement) {
        if (source.split(anchor).length !== 2) throw new Error('Unsupported GameKit interpolation source anchor');
        return source.replace(anchor, replacement);
    }
    static async build(root, output) {
        const schema = resolve(root, 'modules/interpolation/render-schema.js');
        const index = resolve(root, 'modules/interpolation/index.js');
        const patches = new Map();
        let source = await readFile(schema, 'utf8');
        source = this.replaceOnce(source, '    static captureRenderData(plan, source, into) {', `    static createPackedFlatRows(type, values, stride, columns) {
        const PLAN = RenderSchema.compileRenderSchema(type);
        if (!PLAN.flatNumeric) throw new TypeError('packed rows require a flat numeric render schema');
        const LAYOUT_COLUMNS=Array.isArray(columns)?Array.from(columns):null;
        if (!(values instanceof Float32Array||values instanceof Float64Array)||!Number.isSafeInteger(stride)||stride<=0||
            values.length%stride!==0||!LAYOUT_COLUMNS||LAYOUT_COLUMNS.length!==PLAN.fields.length||
            LAYOUT_COLUMNS.some(k=>!Number.isInteger(k)||k<0||k>=stride)||new Set(LAYOUT_COLUMNS).size!==LAYOUT_COLUMNS.length)
            throw new TypeError('invalid packed flat layout');
        const LAYOUT={plan:PLAN,values,stride,columns:LAYOUT_COLUMNS},LENGTH=values.length/stride;
        return Object.freeze({length:LENGTH,row(index){
            if(!Number.isInteger(index)||index<0||index>=LENGTH)throw new RangeError('packed row index');
            const SOURCE={};PACKED_FLAT_SOURCES.set(SOURCE,{layout:LAYOUT,offset:index*stride});return SOURCE;
        }});
    }
    static captureRenderData(plan, source, into) {`);
        source = this.replaceOnce(source, '        if (plan.flatNumeric) {', `        const PACKED=PACKED_FLAT_SOURCES.get(source);
        if(PACKED){
            const {layout,offset}=PACKED;
            if(layout.plan!==plan)throw new TypeError('packed source schema mismatch');
            const DATA=into??{values:new Array(plan.fields.length),shapes:FLAT_SHAPES};
            for(let i=0;i<plan.fields.length;i++) DATA.values[i]=RenderSchema.finiteRenderValue(plan.fields[i],layout.values[offset+layout.columns[i]]);
            return DATA;
        }
        if (plan.flatNumeric) {`);
        source += '\nconst PACKED_FLAT_SOURCES=new WeakMap();\nexport const createPackedFlatRows=RenderSchema.createPackedFlatRows;\n';
        patches.set(schema, source);
        patches.set(index, (await readFile(index,'utf8'))+"\nexport { createPackedFlatRows } from './render-schema.js';\n");
        const RESULT=await build({absWorkingDir:root,entryPoints:['modules/interpolation/index.js'],outfile:'dist/interpolation.js',bundle:true,format:'esm',platform:'browser',target:'es2022',charset:'utf8',legalComments:'inline',sourcemap:false,minify:false,write:false,logLevel:'warning',plugins:[{name:'stone-packed-flat-carry',setup(b){b.onLoad({filter:/\/modules\/interpolation\/(render-schema|index)\.js$/},args=>{
            const content=patches.get(args.path);return content===undefined?undefined:{contents:content,loader:'js',resolveDir:resolve(args.path,'..')};
        });}}]});
        const BYTES=RESULT.outputFiles[0].contents;
        await writeFile(output,BYTES);
        console.log(createHash('sha256').update(BYTES).digest('hex'),output);
    }
}
await PackedFlatCarry.build(resolve(process.argv[2]),resolve(process.argv[3]));
