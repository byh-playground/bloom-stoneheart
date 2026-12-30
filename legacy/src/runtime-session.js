import { ActiveField } from './active-field.js';
import { Valley } from './world.js';
import { drainEvents } from './runtime-frame.js';

const inputEdge = (c) => ['move', 'roll', 'leap', 'special'].includes(c.type);
const validForm = (form) => Number.isInteger(form) && form >= 0 && form <= 3;

// Session controls own world identity, input admission and actual command
// events. The runtime scheduler owns only fixed ticks and publication cadence.
export class RuntimeSession {
    constructor(seed, form, gallery, reef, nearby = false) {
        this.nearby = nearby;
        this.seed = seed;
        this.selectedForm = validForm(form) ? form : 0;
        this.gallery = gallery;
        this.reef = reef;
        this.restartWorld();
        this.playing = false;
        this.commandEvents = [];
    }

    restartWorld() {
        this.w = new Valley(this.seed, { form: this.selectedForm, gallery: this.gallery, reef: this.reef });
    }

    applyInput(c, row, qa) {
        const before = this.w.t;
        this.w.command(c);
        const commitWall = qa ? performance.timeOrigin + performance.now() : null;
        const emitted = drainEvents(this.w);
        for (const e of emitted)
            this.commandEvents.push(
                !qa || c.qaInputSeq == null
                    ? e
                    : {
                          ...e,
                          qaInputSeq: c.qaInputSeq,
                          qaIngressWall: c.qaIngressWall,
                          authorityCommitWall: commitWall,
                          appliedTick: before + 1,
                      },
            );
        qa?.recordInput(this.w, c, row, before, commitWall);
    }

    takeCommandEvents() {
        const committed = this.commandEvents;
        this.commandEvents = [];
        return committed;
    }

    configure(clock, inputs, frames, qa) {
        this.clock = clock;
        this.inputs = inputs;
        this.frames = frames;
        this.qa = qa;
    }

    stopInputs() {
        this.clock.stop();
        this.inputs.clear();
    }

    resetBoundary(reason) {
        this.frames.boundary(this.w, reason);
        this.frames.flush(this.w);
    }

    command(c) {
        const before = this.w.t;
        if (inputEdge(c)) {
            if (this.playing)
                this.inputs.enqueue(c, before, this.qa ? performance.timeOrigin + performance.now() : null);
            return;
        }
        try {
            this.control(c);
        } finally {
            this.qa?.recordControl(this.w, c, before, this.frames);
        }
    }

    control(c) {
        switch (c.type) {
            case 'pause':
                this.playing = false;
                this.stopInputs();
                this.w.input = { x: 0, y: 0 };
                return;
            case 'resume':
                if (this.nearby) ActiveField.start(this.w);
                this.playing = true;
                this.clock.start();
                return;
            case 'restart':
                this.playing = false;
                this.stopInputs();
                this.restartWorld();
                this.resetBoundary('restart');
                return;
            case 'form':
                if (this.w.phase !== 0 || !validForm(c.form)) return;
                this.selectedForm = c.form;
                this.w.command(c);
                if (this.nearby) ActiveField.start(this.w);
                this.resetBoundary('form');
                return;
            case 'skip':
                if (this.w.phase !== 0) return;
                this.stopInputs();
                if (this.nearby) ActiveField.start(this.w);
                else this.w.command(c);
                this.resetBoundary('skip');
                if (this.playing) this.clock.start();
        }
    }

    close() {
        this.playing = false;
        this.stopInputs();
        this.qa?.flush(this.w, this.frames);
    }
}
