import { FORM, snakeSegment } from './rig.js';
export function stageSnakeWrap(a, id, slot, pickup) {
    if (a.form === FORM.SNAKE && slot >= 12) {
        a.snakeWrap ??= {};
        const role = pickup?.wrap ?? {
            parent: a.ids[snakeSegment(slot)],
            rank: Math.floor((slot - 12) / 12),
        };
        a.snakeWrap[id] = { parent: role.parent, rank: role.rank };
        if (a.rig && pickup?.wrap) {
            a.rig.wrapArc ??= {};
            a.rig.wrapArc[id] = pickup.wrap.angle;
        }
    }
}
export function stageDrySnakeAppend(a, dryAppendPlan, d) {
    a.rig.segments = [...dryAppendPlan.retained.map((q) => ({ x: q.x, y: q.y, z: q.z })), { ...dryAppendPlan.p }];
    a.rig.validContacts = [...(a.rig.validContacts ?? []).slice(0, dryAppendPlan.ids.length), false];
    if (a.rig.validContacts.length !== a.ids.length) a.rig.validContacts = Array(a.ids.length).fill(false);
    a.rig.trail = [{ x: a.x, y: a.y }, ...a.rig.segments.map((p) => ({ x: p.x, y: p.y }))];
    a.rigSpan = Math.max(...a.rig.segments.map((p) => d(a, p)), 0);
    a.snakeReflow = false;
}

export function drySnakePreviewEligible(a, pickup) {
    const role = pickup?.dryAppend
        ? a.ids.length > 0 && a.ids.length < 12 && a.rig?.ordinaryPhysical
        : !!pickup?.wrap && a.ids.length >= 12 && a.rig?.segments?.length === 12;
    return !!(
        role &&
        a.form === FORM.SNAKE &&
        a.life &&
        a.poseReady &&
        a.grounded &&
        a.physicalFlat &&
        !a.rig?.authoredPhysical &&
        !a.snakeLoss &&
        !a.faultMotion &&
        !a.waterborne &&
        Math.abs(a.z) <= 1e-6 &&
        !a.air &&
        !a.roll &&
        !a.rollAngle &&
        !a.recover &&
        !a.hit &&
        !a.wind &&
        !a.evade
    );
}
