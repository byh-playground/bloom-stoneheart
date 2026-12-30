import { deterministicMath as DetMath } from './gamekit/deterministic.js';
import { ActionState, createDOMInput } from './gamekit/input.js';
const keys = {
    KeyW: 'up',
    ArrowUp: 'up',
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyS: 'down',
    ArrowDown: 'down',
    KeyD: 'right',
    ArrowRight: 'right',
    Space: 'skipOrLeap',
    KeyK: 'leap',
    KeyJ: 'roll',
    KeyL: 'special',
    ShiftLeft: 'roll',
    Escape: 'pause',
};
const directions = new Set(['up', 'left', 'down', 'right']);
function attachStoneJoystick(stick, nub, canMove, submitMove, axes) {
    function drawNub() {
        nub.style.transform =
            axes.x || axes.y
                ? 'translate(calc(-50% + ' + axes.x * 24 + 'px),calc(-50% + ' + axes.y * 24 + 'px))'
                : 'translate(-50%,-50%)';
    }
    function readStick(e) {
        if (axes.pointer !== e.pointerId) return;
        const b = stick.getBoundingClientRect(),
            r = b.width * 0.38,
            dx = (e.clientX - b.left - b.width * 0.5) / r,
            dy = (e.clientY - b.top - b.height * 0.5) / r,
            n = Math.max(1, DetMath.hypot(dx, dy));
        axes.x = dx / n;
        axes.y = dy / n;
        drawNub();
        if (canMove()) submitMove();
    }
    function releasePointer(e) {
        if (axes.pointer !== e.pointerId) return;
        axes.pointer = null;
        axes.x = axes.y = 0;
        drawNub();
        if (!axes.clearing && canMove()) submitMove();
    }
    function down(e) {
        if (axes.pointer !== null || !canMove()) return;
        e.preventDefault();
        axes.pointer = e.pointerId;
        stick.setPointerCapture(axes.pointer);
        readStick(e);
    }
    const listeners = [
        ['pointerdown', down],
        ['pointermove', readStick],
        ['lostpointercapture', releasePointer],
        ['pointerup', releasePointer],
        ['pointercancel', releasePointer],
    ];
    for (const [k, fn] of listeners) stick.addEventListener(k, fn);
    return {
        clear() {
            const p = axes.pointer;
            axes.pointer = null;
            if (p !== null && stick.hasPointerCapture(p)) stick.releasePointerCapture(p);
            axes.x = axes.y = 0;
            drawNub();
        },
        dispose() {
            for (const [k, fn] of listeners) stick.removeEventListener(k, fn);
        },
    };
}
export function createStoneInput({ canvas, stick, nub, canMove, onMove, onAction }) {
    const state = new ActionState(),
        sample = {};
    const axes = { pointer: null, x: 0, y: 0, clearing: false };
    let lastX = 0,
        lastY = 0;
    const held = (k) => state.sampleInto(k, sample).held;
    function submitMove(force = false) {
        const xx = axes.x + Number(held('right')) - Number(held('left')),
            yy = axes.y + Number(held('down')) - Number(held('up')),
            n = Math.max(1, DetMath.hypot(xx, yy));
        const a = xx / n,
            b = yy / n;
        if (!force && a === lastX && b === lastY) return;
        lastX = a;
        lastY = b;
        onMove(a, b);
    }
    const unsubscribe = state.subscribe(({ action, kind }) => {
        if (axes.clearing) return;
        if (directions.has(action)) {
            if (canMove()) submitMove();
        } else if (kind === 'pressed' || kind === 'pulse') onAction(action);
        // host submission is immediate and ordered; the worker, not rAF, owns
        // actual edge consumption and fixed simulation application.
        state.consume();
    });
    const device = createDOMInput({
        target: canvas,
        state,
        keys,
        keyboardTarget: window,
        excludeTarget: false,
        touchAction: 'none',
    });
    const joystick = attachStoneJoystick(stick, nub, canMove, submitMove, axes);
    function clear() {
        axes.clearing = true;
        device.releaseAll();
        state.releaseAll();
        state.consume();
        joystick.clear();
        axes.clearing = false;
        submitMove(true);
    }
    return {
        clear,
        pulse: (action) => state.pulse(action),
        get axes() {
            return { x: axes.x, y: axes.y };
        },
        dispose() {
            clear();
            unsubscribe();
            device.dispose();
            joystick.dispose();
        },
    };
}
