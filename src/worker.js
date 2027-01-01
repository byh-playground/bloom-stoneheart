import { createDeadlineScheduler } from '../vendor/deadline.js';
import { World } from './world.js';
class Session {
    id = 0;
    pool = [];
    samples = new Float32Array(120);
    sample = 0;
    clock = createDeadlineScheduler({
        getIntervalMs: () => 1000 / 60,
        maxBacklogTicks: 2,
        pulse: (_, q) => this.tick(q.due),
    });
    savedAt = performance.now();
    tick(n) {
        const t = performance.now();
        // Keep a slow renderer from skipping an entire jump, dodge or magnet flight.
        // Discard excess wall time instead of replaying it as a catch-up burst.
        const steps = Math.min(n * 2, 12 - (this.body.ticks - this.shown));
        if (this.body.tide.paused && this.ended) return;
        if (!this.pool.length || steps <= 0) return;
        for (let i = 0; i < steps && !this.body.tide.paused; i++) this.body.tick();
        if (this.body.tide.dirty || t - this.savedAt >= 10000) this.save();
        const data = this.pool.pop();

        this.body.write(data);
        this.ended = this.body.tide.paused;

        this.samples[this.sample++ % 120] = performance.now() - t;
        if (this.sample % 30 === 0) {
            const a = this.samples.slice(0, Math.min(this.sample, 120)).sort();
            this.cost = a[Math.floor(a.length * 0.95)];
        }
        postMessage(
            {
                id: this.id,
                data,
                note: this.body.hunt.until > this.body.ticks ? this.body.hunt.event : '',
                cost: this.cost,
                at: performance.timeOrigin + performance.now(),
            },
            [data.buffer],
        );
    }
    save() {
        this.savedAt = performance.now();
        this.body.tide.dirty = false;
        postMessage({ id: this.id, save: this.body.save() });
    }
    command(m) {
        if (m.type === 'form') {
            this.clock.stop();
            this.id = m.id;
            if (this.body) {
                this.body.change(m.form);
                this.save();
            } else this.body = World.restore(m.save, m.form);
            this.shown = this.body.ticks;
            this.sample = 0;
            this.cost = 0;
            this.pool = Array.from({ length: 4 }, () => new Float32Array(this.body.length));
            postMessage({ id: this.id, description: this.body.description });
            this.tick(1);
            this.clock.start();
            return;
        }
        if (!this.body || m.id !== this.id) return;
        switch (m.type) {
            case 'continue':
                if (this.body.tide.paused) {
                    this.body.tide.after = true;
                    this.save();
                }
                break;
            case 'locked':
                this.body.hunt.say('가까이서 관찰하면 형태를 배워요');
                break;
            case 'start':
                this.body.hunt.start();
                break;
            case 'cancel':
                this.body.hunt.cancel();
                break;
            case 'attack':
                this.body.hunt.release(m.target, m.slot);
                break;
            case 'jump':
            case 'dodge':
                this.body.hunt.evade(m.type === 'dodge');
                break;
            case 'shown':
                this.shown = m.tick;
                break;
            case 'free':
                this.pool.push(m.data);
                break;
            case 'move':
                this.body.rig.move(m.x, m.z);
                break;
            case 'pause':
                this.save();
                this.clock.stop();
                break;
            case 'resume':
                this.clock.start();
                break;
        }
    }
}
const sim = new Session();
onmessage = (e) => sim.command(e.data);
