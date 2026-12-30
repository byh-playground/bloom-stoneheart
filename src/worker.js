import { createDeadlineScheduler } from '../vendor/deadline.js';
import { Body } from './body.js';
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
    tick(n) {
        const t = performance.now();
        for (let i = 0; i < n * 2; i++) this.body.tick();
        const data = this.pool.pop();
        if (!data) return;
        this.body.write(data);
        this.samples[this.sample++ % 120] = performance.now() - t;
        if (this.sample % 30 === 0) {
            const a = this.samples.slice(0, Math.min(this.sample, 120)).sort();
            this.cost = a[Math.floor(a.length * 0.95)];
        }
        postMessage({ id: this.id, data, cost: this.cost, at: performance.timeOrigin + performance.now() }, [
            data.buffer,
        ]);
    }
    command(m) {
        if (m.type === 'form') {
            this.clock.stop();
            this.id = m.id;
            this.body = new Body(m.form);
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
            case 'free':
                this.pool.push(m.data);
                break;
            case 'reset':
                this.body.reset();
                break;
            case 'hit':
                this.body.rig.impulse();
                break;
            case 'move':
                this.body.rig.move(m.x, m.z);
                break;
            case 'pause':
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
