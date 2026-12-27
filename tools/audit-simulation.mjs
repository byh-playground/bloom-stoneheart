import { sourceRoleInventory } from './simulation-module-closure.mjs';
const inventory = sourceRoleInventory();
console.log('Deterministic project modules:', inventory.authority.length);
for (const path of inventory.authority) console.log(path);
console.log('Worker-only scheduler closure:', inventory.worker.length);
console.log(
    'Project source role inventory:',
    inventory.modules.reduce((counts, row) => {
        counts[row.role] = (counts[row.role] || 0) + 1;
        return counts;
    }, {}),
);
