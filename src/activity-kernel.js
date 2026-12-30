export class Activity {
    /** @bloom optimize */
    static distance2(x, y, cx, cy) {
        const dx = x - cx,
            dy = y - cy;
        return dx * dx + dy * dy;
    }
}

// Source runs directly in tests and in hosts that disable WebAssembly.
export function createDistances(capacity) {
    const output = new Float64Array(capacity);
    return {
        engine: 'js',
        run(x, y, cx, cy, n) {
            for (let i = 0; i < n; i++) output[i] = Activity.distance2(x[i], y[i], cx, cy);
            return output;
        },
    };
}
