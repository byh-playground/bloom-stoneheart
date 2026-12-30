import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
    simulationModuleClosure,
    workerRuntimeModuleClosure,
    sourceRoleInventory,
} from '../../tools/simulation-module-closure.mjs';

test('actual authority import closure covers all recursive current simulation modules without presentation', () => {
    const files = simulationModuleClosure();
    assert.ok(files.includes('src/world.js'));
    assert.ok(!files.includes('src/actor-repair.js'));
    assert.ok(files.includes('src/loose-tick-proposal.js'));
    assert.ok(files.includes('src/actor-root-motion.js'));
    assert.ok(files.includes('src/bare-core-clearance.js'));
    assert.ok(files.includes('src/loose-tick-contacts.js'));
    assert.ok(files.includes('src/terrain-floor-contact.js'));
    assert.ok(files.includes('src/frame.js'));
    assert.ok(files.includes('src/tick-input.js'));
    assert.equal(new Set(files).size, files.length);
    assert.ok(files.every((x) => !x.startsWith('src/gamekit/')));
});
test('simulation import closure follows new static modules and rejects actual presentation, dynamic, external and escaping imports', () => {
    const root = mkdtempSync(join(tmpdir(), 'stone-auth-graph-'));
    try {
        const write = (name, code) => {
            const p = join(root, name);
            mkdirSync(dirname(p), { recursive: true });
            writeFileSync(p, code);
        };
        write('src/world.js', "import './child.js'; export { a } from './new.js';");
        write('src/child.js', "import './gamekit/pinned.js';");
        write('src/new.js', 'export const a=1;');
        assert.deepEqual(simulationModuleClosure(root, ['src/world.js']), [
            'src/child.js',
            'src/new.js',
            'src/world.js',
        ]);
        for (const source of [
            "import './render.js';",
            "import('./child.js');",
            "import 'node:fs';",
            "import '../outside.js';",
            "import './presentation/hidden.js';",
            "import './combat-vfx.js';",
            "import './water-motion.js';",
            "import './landscape.js';",
            "import './runtime.js';",
            "import './runtime-frame.js';",
            "import './runtime-qa.js';",
            "import './runtime-session.js';",
        ]) {
            write('src/child.js', source);
            assert.throws(() => simulationModuleClosure(root, ['src/world.js']));
        }
        write('src/child.js', 'export const local = 1;');
        write('src/runtime.js', "import './world.js';");
        assert.deepEqual(workerRuntimeModuleClosure(root), [
            'src/child.js',
            'src/new.js',
            'src/runtime.js',
            'src/world.js',
        ]);
        write('src/runtime.js', "import './combat-vfx.js';");
        assert.throws(() => workerRuntimeModuleClosure(root), /simulation imports presentation/);
        write('src/runtime.js', "import './world.js';");
        write('src/child.js', "import './runtime.js';");
        assert.throws(() => workerRuntimeModuleClosure(root), /imports scheduler runtime/);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('all actual project modules have an explicit role; the worker scheduler imports only the same authority closure', () => {
    const { authority, worker, modules } = sourceRoleInventory();
    assert.deepEqual(worker, workerRuntimeModuleClosure());
    const scheduler = ['src/runtime.js', 'src/runtime-frame.js', 'src/runtime-qa.js', 'src/runtime-session.js'];
    assert.equal(worker.length, authority.length + scheduler.length);
    for (const name of scheduler) {
        assert.equal(modules.find((row) => row.name === name).role, 'scheduler');
        assert.ok(!authority.includes(name));
        assert.ok(worker.includes(name));
    }
    assert.equal(modules.find((row) => row.name === 'src/combat-vfx.js').role, 'presentation');
    assert.equal(modules.find((row) => row.name === 'src/landscape.js').role, 'offline-authoring');
    assert.ok(!authority.includes('src/runtime.js'));
    assert.equal(modules.filter((row) => row.role === 'deterministic').length, authority.length);
});
