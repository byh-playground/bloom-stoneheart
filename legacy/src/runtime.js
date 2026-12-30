import { assertSimulationVersion } from './simulation-contract.js';
import { STEP } from './time.js';
import { createDeadlineScheduler } from './gamekit/simloop.js';
import { createTickInput } from './tick-input.js';
import { RuntimeFrames } from './runtime-frame.js';
import { RuntimeDiagnostics } from './runtime-qa.js';
import { RuntimeSession } from './runtime-session.js';
export { drainEvents } from './runtime-frame.js';

export function createSimulationRuntime(
    io,
    { seed = 79, form = 0, gallery = false, reef = false, nearby = false, diagnostic = false, simulationVersion } = {},
) {
    assertSimulationVersion(simulationVersion);
    const session = new RuntimeSession(seed, form, gallery, reef, nearby),
        frames = new RuntimeFrames(io, session.w),
        qa = diagnostic === true ? new RuntimeDiagnostics(io, seed, form, gallery, reef, nearby) : null;
    const inputs = createTickInput((c, row) => session.applyInput(c, row, qa), { diagnostic: !!qa });
    const clock = createDeadlineScheduler({
        maxBacklogTicks: nearby ? 2 : undefined,
        getIntervalMs: () => STEP,
        pulse: (_, tick) => {
            for (let i = 0; i < tick.due; i++) {
                const a = qa ? performance.now() : 0;
                inputs.drain(session.w.t);
                const committed = session.takeCommandEvents();
                session.w.tick();
                const b = qa ? performance.now() : 0;
                frames.flush(session.w, committed);
                qa?.sample(session.w, frames, a, b, tick.due);
            }
        },
    });
    session.configure(clock, inputs, frames, qa);
    frames.flush(session.w);
    return {
        command(c) {
            session.command(c);
        },
        close() {
            session.close();
        },
    };
}
