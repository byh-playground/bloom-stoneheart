import { FaultDeckSamples } from './fault-deck-depth.js';
import { FAULT_SITE } from '../fault-site.js';

// Actual authored circular support union. The same selected pixel writes the
// original color and optional depth; callers supply existing material art.
export class FaultDeckRaster {
    constructor(raster, site, group, extent, math) {
        this.site = site;
        this.group = group;
        this.ext = extent;
        this.math = math;
        this.canvases = [raster(extent.iw, extent.ih), raster(extent.iw, extent.ih)];
        this.contexts = this.canvases.map((c) => c.getContext('2d'));
        this.images = this.contexts.map((g) => g.createImageData(extent.iw, extent.ih));
        this.samples = site === FAULT_SITE ? new FaultDeckSamples(extent.iw, extent.ih) : null;
        this.overCount = 0;
    }
    column(wx) {
        return this.group
            .map((v) => {
                const dx = wx - v.x,
                    rr = v.size * v.size - dx * dx;
                if (rr <= 0) return null;
                const s = Math.sqrt(rr);
                return { v, back: v.y - s, front: v.y + s };
            })
            .filter(Boolean);
    }
    frontAt(col, sy) {
        let front = null;
        for (const q of col) {
            const z = q.front * this.math.py - sy;
            if (z <= 0.0001 && z >= -this.site.depth - 0.001 && (!front || q.front > front.front)) front = q;
        }
        return front;
    }
    writePixel(col, wx, xx, yy) {
        const { py, res, aperture, boundsAt, pixel, topColor, sideColor } = this.math,
            SITE = this.site,
            EXT = this.ext,
            SY = EXT.y + (yy + 0.5) / res,
            WY_TOP = SY / py,
            AT = (yy * EXT.iw + xx) * 4,
            DIST = Math.max(...col.map((q) => q.v.size - Math.hypot(wx - q.v.x, WY_TOP - q.v.y))),
            INSIDE = aperture(SITE, boundsAt, wx, WY_TOP),
            PASS = INSIDE ? 0 : 1,
            DATA = this.images[PASS].data;
        if (DIST >= 0) {
            // z=0 outside the actual opening is ordinary live bank.
            if (INSIDE) {
                pixel(DATA, AT, topColor(wx, WY_TOP, DIST));
                this.samples?.add(0, xx, yy, WY_TOP, 0, true);
            }
            return;
        }
        const FRONT = this.frontAt(col, SY);
        if (FRONT) {
            const Z = FRONT.front * py - SY;
            pixel(DATA, AT, sideColor(wx, FRONT.front, Z, FRONT));
            this.samples?.add(PASS, xx, yy, FRONT.front, Z, false, true);
            if (!INSIDE) this.overCount++;
            return;
        }
        // Translucent actual footprint cast on lower floor, never opaque.
        const WY_FLOOR = (SY - SITE.depth) / py;
        if (col.some((q) => WY_FLOOR >= q.back && WY_FLOOR <= q.front) && aperture(SITE, boundsAt, wx, WY_FLOOR)) {
            pixel(DATA, AT, [22, 51, 50], 63);
            this.samples?.add(PASS, xx, yy, WY_FLOOR, -SITE.depth);
            if (!INSIDE) this.overCount++;
        }
    }
    bake(i, j) {
        const EXT = this.ext;
        for (let x = 0; x < EXT.iw; x++) {
            const WX = EXT.x + (x + 0.5) / this.math.res,
                COL = this.column(WX);
            if (!COL.length) continue;
            for (let y = 0; y < EXT.ih; y++) this.writePixel(COL, WX, x, y);
        }
        const OUT = [];
        for (let n = 0; n < 2; n++) {
            if (n === 1 && !this.overCount) continue;
            this.contexts[n].putImageData(this.images[n], 0, 0);
            OUT.push({
                name: 'fault-deck-' + i + '-' + j + (n ? '-overflow' : ''),
                source: this.canvases[n],
                width: EXT.iw,
                height: EXT.ih,
                depthRows: this.samples?.rows(n),
            });
        }
        return OUT;
    }
}

export class FaultDeckLiveGroups {
    static collect(positions) {
        const GROUPS = [];
        for (let i = 0; i < positions.length; ) {
            if (!positions[i]) {
                i++;
                continue;
            }
            let j = i;
            while (j + 1 < positions.length && positions[j + 1]) j++;
            GROUPS.push([i, j]);
            i = j + 1;
        }
        return GROUPS;
    }
    static paintGroup(positions, i, j, pass, args, math) {
        const { site, draw, regions, S, zoom, cut, depthDeck } = args,
            { extent, res, py } = math,
            EXT = extent(site, i, j),
            NAME = 'fault-deck-' + i + '-' + j + (pass ? '-overflow' : '');
        if (!regions[NAME]) return;
        const [x, y] = S(EXT.x + EXT.iw / (2 * res), (EXT.y + EXT.ih / (2 * res)) / py, 0),
            WI = (EXT.iw / res) * zoom,
            HE = (EXT.ih / res) * zoom,
            OPACITY = pass ? cut * 0.68 : 1;
        if (
            !depthDeck?.queue(
                NAME,
                regions[NAME],
                x,
                y,
                WI,
                HE,
                OPACITY,
                positions.slice(i, j + 1).map((v) => v.id),
            )
        )
            draw(NAME, x, y, WI, HE, OPACITY);
    }
    static paint(positions, groups, args, math) {
        for (const pass of [1, 0]) {
            if (pass && args.cut < 0.015) continue;
            for (const [i, j] of groups) this.paintGroup(positions, i, j, pass, args, math);
        }
        args.depthDeck?.draw(args.depthContext, 'opaque');
        args.depthDeck?.draw(args.depthContext, 'translucent');
    }
}
