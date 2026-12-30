import { TPS } from './time.js';
export const specialName = (form) => ['내려찍기', '강습 돌진', '덮치기', '몸통 휩쓸기'][form || 0];
export function updateSpecial(lookup, p) {
    const el = lookup('special');
    if (!el?.querySelector) return;
    const label = specialName(p.form),
        text = p.specialCd ? (p.specialCd / TPS).toFixed(1) + 's' : label;
    const small = el.querySelector('small');
    if (small && small.textContent !== text) small.textContent = text;
    const disabled = String(
        !!(p.specialCd || p.air || p.roll || p.evade || p.grit || p.recover || p.n <= (p.form === 0 ? 2 : 0)),
    );
    if (el.getAttribute('aria-disabled') !== disabled) el.setAttribute('aria-disabled', disabled);
    if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
}
