import {
    WebGLDevice,
    configureRenderingContract,
    estimateTextureAtlasLayers,
    VECTOR_RENDERER_ATLAS_REGIONS,
} from '../gamekit/rendering.js';
import { prepareAtlasSources } from './atlas-sources.js';
import { FaultDeckDepth } from './fault-deck-depth.js';
import { StoneRenderContext } from './stone-mesh.js';

function linearLut() {
    return Array.from({ length: 256 }, (_, i) => {
        let v = i / 255;
        return Math.round((v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * 219);
    });
}

function uploadAtlasSource(dev, v, lut, regions, meshes) {
    let c = v.source,
        g = c.getContext('2d', { willReadFrequently: true }),
        p = g.getImageData(0, 0, c.width, c.height);
    const reg = dev.textureAtlas.allocate(c.width, c.height);
    meshes.add(reg, v.name, p);
    for (let i = 0; i < p.data.length; i += 4) {
        p.data[i] = lut[p.data[i]];
        p.data[i + 1] = lut[p.data[i + 1]];
        p.data[i + 2] = lut[p.data[i + 2]];
    }
    g.putImageData(p, 0, 0);
    dev.textureAtlas.upload(reg, c);
    regions[v.name] = reg;
    c.width = c.height = 1;
}
function uploadAtlasRows(dev, pics, lut, meshes) {
    const regions = {};
    for (const v of pics) {
        if (v.linear) {
            const reg = dev.textureAtlas.allocate(v.width, v.height);
            dev.textureAtlas.upload(reg, v.linear);
            regions[v.name] = reg;
            continue;
        }
        uploadAtlasSource(dev, v, lut, regions, meshes);
    }
    return regions;
}
function installAliases(regions, naturalAliases, seatFacets) {
    for (const [alias, target] of naturalAliases) {
        if (!regions[target]) throw Error('Missing native mineral atlas: ' + target);
        regions[alias] = regions[target];
        if (regions['spent-' + target]) regions['spent-' + alias] = regions['spent-' + target];
        if (seatFacets.has(target)) seatFacets.set(alias, seatFacets.get(target));
    }
}

export function createRenderAtlas(canvas, imgs) {
    configureRenderingContract({ strict: true });
    const lut = linearLut();
    const { pics, terrain, seatFacets, naturalAliases } = prepareAtlasSources(imgs);
    pics.sort((a, b) => b.height - a.height || b.width - a.width);
    const layers = estimateTextureAtlasLayers([...VECTOR_RENDERER_ATLAS_REGIONS, ...pics, { width: 1, height: 1 }], {
        width: 2048,
        height: 2048,
    });
    const dev = new WebGLDevice(canvas, {
            alpha: false,
            antialias: false,
            depth: false,
            stencil: false,
            textureAtlas: { width: 2048, height: 2048, layers, filter: 'linear' },
        }),
        ctx = new StoneRenderContext(dev);
    const meshes = ctx.stones;
    const regions = uploadAtlasRows(dev, pics, lut, meshes);
    meshes.upload();
    const faultDepth = new FaultDeckDepth(dev, pics);
    installAliases(regions, naturalAliases, seatFacets);
    return { dev, ctx, meshes, regions, terrain, seatFacets, faultDepth };
}
