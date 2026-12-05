/** DOM helpers of the panel: element builder, toasts, confirm sheet, clipboard, pills. */
import { t } from './i18n.js';

/** h('div.card#id', { onclick, … }, child, [children], 'text') */
export function h(tag, attrs = {}, ...children) {
    if (attrs === null || typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs)) {
        children.unshift(attrs);
        attrs = {};
    }
    const [name, ...rest] = tag.split(/(?=[.#])/);
    const el = document.createElement(name || 'div');
    for (const part of rest) {
        if (part[0] === '.') el.classList.add(part.slice(1));
        else el.id = part.slice(1);
    }
    for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (k === 'html') el.innerHTML = v;
        else if (k === 'value') el.value = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
        else el.setAttribute(k, v === true ? '' : v);
    }
    append(el, children);
    return el;
}
function append(el, children) {
    for (const c of children.flat(Infinity)) {
        if (c === null || c === undefined || c === false) continue;
        el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
}

export function toast(message, kind = 'info') {
    const el = h(`div.toast.${kind}`, message);
    document.body.append(el);
    setTimeout(() => el.classList.add('show'), 10);
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, kind === 'error' ? 6000 : 2800);
}

/** A bottom sheet asking to confirm; resolves true / false. */
export function confirmSheet(text, okLabel = t('common.confirm'), danger = false) {
    return new Promise((resolve) => {
        const close = (v) => { back.remove(); resolve(v); };
        const back = h('div.sheet-back', { onclick: (e) => { if (e.target === back) close(false); } },
            h('div.sheet',
                h('p', text),
                h('div.row',
                    h('button.btn.ghost', { onclick: () => close(false) }, t('common.cancel')),
                    h(`button.btn${danger ? '.danger' : '.primary'}`, { onclick: () => close(true) }, okLabel))));
        document.body.append(back);
    });
}

export async function copy(text) {
    try {
        await navigator.clipboard.writeText(text);
    } catch {
        const ta = h('textarea', { value: text, style: { position: 'fixed', opacity: '0' } });
        document.body.append(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
    }
    toast(t('common.copied'));
}

/** Runs an async action with the button disabled; shows errors as toasts. Returns the result or undefined. */
export async function busy(button, fn) {
    const label = button?.textContent;
    if (button) { button.disabled = true; button.textContent = '…'; }
    try {
        return await fn();
    } catch (e) {
        toast(errorText(e), 'error');
        return undefined;
    } finally {
        if (button) { button.disabled = false; button.textContent = label; }
    }
}

export function errorText(e) {
    const s = e?.status;
    const base = s === 401 ? t('err.auth') : s === 403 ? t('err.forbidden') : s === 404 ? t('err.notFound') : s === 0 ? t('err.network') : t('common.error');
    return `${base}${e?.message ? ` – ${e.message}` : ''}`;
}

export const pill = (cls, text) => h(`span.pill.${cls}`, text);
export const statusPill = (status) => pill(`st-${status}`, t(`status.${status}`));
/** ⚙ (being worked on, spins) or ⏳ (waiting) – null for closed statuses. */
export const activityMark = (activity, withText = false) => activity
    ? h(`span.act.act-${activity}`, { title: t(`act.${activity}`) }, h('i', activity === 'active' ? '⚙' : '⏳'), withText ? ` ${t(`act.${activity}`)}` : null)
    : null;
export const agentDot = (agent) => h(`span.dot.${agent}`);

export function select(options, value, onchange) {
    return h('select', { onchange: (e) => onchange(e.target.value) },
        options.map(([v, label]) => h('option', { value: v, selected: v === value }, label)));
}

export function section(title, ...children) {
    return h('section.card', h('h2', title), ...children);
}

/**
 * A view part with its place in the phone's single column (CSS `order`). Inside `split` the parts of each
 * column keep that order too, so a view lists its parts once and both layouts follow from it.
 */
export function place(order, el) {
    if (el instanceof HTMLElement) el.style.order = String(order);
    return el;
}

/**
 * Two columns on a desktop screen (main | side, styles.css `.split`); on a phone the wrappers vanish
 * (`display: contents`) and the parts fall back into one column, ordered by `place`.
 */
export function split(main, side, cls = '') {
    return h(`div.split${cls}`, h('div.split-main', main), h('div.split-side', side));
}
