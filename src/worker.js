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
        for (let i = 0; i < n * 2; i++) this.body.tick();
        if (t - this.savedAt >= 10000) this.save();
        const data = this.pool.pop();
        if (!data) return;
        this.body.write(data);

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
        postMessage({ id: this.id, save: this.body.save() });
    }
    command(m) {
        if (m.type === 'form') {
            this.clock.stop();
            this.id = m.id;
            if (this.body) this.body.change(m.form);
            else this.body = World.restore(m.save, m.form);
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
            case 'grab':
                this.body.hunt.grab(m.target);
                break;
            case 'drop':
                this.body.hunt.drop();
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
            case 'gift':
                this.body.hunt.resonate(m.target);
                break;
            case 'tune':
                this.body.hunt.tune(m.zone, m.ore);
                break;
            case 'untune':
                this.body.hunt.tuning = false;
                break;
            case 'free':
                this.pool.push(m.data);
                break;
            case 'reset':
                this.body.reset();
                break;
            case 'hit':
                this.body.hit();
                break;
            case 'split':
                if (this.body.split()) this.save();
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
