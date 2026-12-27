// DOM nodes are stable for the browser session. Compare the actual current
// value, not a second cached state, before a write can invalidate paint.
export class HudDom {
    constructor(lookup) {
        this.lookup = lookup;
        this.nodes = new Map();
    }
    node(id) {
        if (!this.nodes.has(id)) this.nodes.set(id, this.lookup(id));
        return this.nodes.get(id);
    }
    text(id, value) {
        const node = this.node(id),
            next = value == null ? '' : String(value);
        if (node.textContent !== next) node.textContent = next;
    }
    hidden(id, value) {
        const node = this.node(id),
            next = !!value;
        if (node.hidden !== next) node.hidden = next;
    }
    attr(id, name, value) {
        const node = this.node(id),
            next = String(value);
        if (node.getAttribute(name) !== next) node.setAttribute(name, next);
    }
    data(id, name, value) {
        const node = this.node(id),
            next = String(value);
        if (node.dataset[name] !== next) node.dataset[name] = next;
    }
    style(id, name, value) {
        const node = this.node(id),
            next = String(value);
        if (node.style.getPropertyValue(name) !== next) node.style.setProperty(name, next);
    }
    toggle(id, name, value) {
        const node = this.node(id),
            next = !!value;
        if (node.classList.contains(name) !== next) node.classList.toggle(name, next);
    }
}
