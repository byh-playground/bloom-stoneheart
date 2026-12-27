/** Worker-owned FIFO. Axis holds and discrete edges are independent of rAF;
 * each ordered command is consumed once at the next actual fixed tick. */
export function createTickInput(apply, { diagnostic = true } = {}) {
    let pending = [],
        sequence = 0;
    return {
        enqueue(command, receivedTick, receivedWall) {
            pending.push(
                diagnostic
                    ? { command: { ...command }, receivedTick, receivedWall, serial: ++sequence }
                    : { command: { ...command } },
            );
        },
        drain(tick) {
            const batch = pending;
            pending = [];
            for (const row of batch) apply(row.command, diagnostic ? { ...row, tick } : undefined);
            return batch.length;
        },
        clear() {
            pending = [];
        },
        get length() {
            return pending.length;
        },
    };
}
