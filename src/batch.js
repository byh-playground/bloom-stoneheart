import * as T from 'three';

// A single indexed stream for flat shaded, solid-colour primitives. Keep the
// original triangle order and positions. UV seams and smooth normals are not used.
export class SolidBatch extends T.Mesh {
    constructor(source, capacity = source.count, material = source.material) {
        const geometry = new T.BufferGeometry();
        super(geometry, material);
        const {
            index,
            attributes: { position },
        } = source.geometry;
        const unique = new Map(),
            points = [],
            indices = [];
        for (let i = 0; i < (index?.count ?? position.count); i++) {
            const j = index ? index.getX(i) : i;
            const p = [position.getX(j), position.getY(j), position.getZ(j)];
            const key = p.join(',');
            if (!unique.has(key)) {
                unique.set(key, unique.size);
                points.push(...p);
            }
            indices.push(unique.get(key));
        }
        this.points = new Float32Array(points);
        this.stride = indices.length;
        const Index = capacity * unique.size < 65536 ? Uint16Array : Uint32Array;
        const table = new Index(capacity * indices.length);
        for (let i = 0; i < capacity; i++)
            for (let j = 0; j < indices.length; j++) table[i * indices.length + j] = i * unique.size + indices[j];
        geometry.setIndex(new T.BufferAttribute(table, 1));
        for (const name of ['position', 'color'])
            geometry.setAttribute(name, new T.BufferAttribute(new Float32Array(capacity * points.length), 3));
        material.vertexColors = true;
    }
    update(source) {
        const { position, color } = this.geometry.attributes;
        const m = source.instanceMatrix.array,
            c = source.instanceColor.array,
            p = this.points,
            xyz = position.array,
            rgb = color.array;
        let k = 0;
        for (let i = 0; i < source.count; i++) {
            const a = i * 16,
                b = i * 3;
            for (let j = 0; j < p.length; j += 3) {
                const x = p[j],
                    y = p[j + 1],
                    z = p[j + 2];
                xyz[k] = m[a] * x + m[a + 4] * y + m[a + 8] * z + m[a + 12];
                xyz[k + 1] = m[a + 1] * x + m[a + 5] * y + m[a + 9] * z + m[a + 13];
                xyz[k + 2] = m[a + 2] * x + m[a + 6] * y + m[a + 10] * z + m[a + 14];
                rgb[k] = c[b];
                rgb[k + 1] = c[b + 1];
                rgb[k + 2] = c[b + 2];
                k += 3;
            }
        }
        this.geometry.setDrawRange(0, source.count * this.stride);
        for (const attr of [position, color]) {
            attr.clearUpdateRanges();
            if (k) attr.addUpdateRange(0, k);
            attr.needsUpdate = true;
        }
        return this;
    }
}
