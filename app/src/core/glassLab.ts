import { interactions, legacyEffects, effectColors, cssEffects, makeStyles, modes, paneAlpha, validLook,
    type Interaction, type Look, type Mode } from '../elements/base/glassStyles';
import { savedGlassStyles, saveGlassStyles } from './pageLook';
import { saveSkin } from '../../../shared/gameSkin';
import { Application, Sprite, Texture } from 'pixi.js';
import { neutralGlass } from '../elements/base/neutralGlass';

const host = document.querySelector<HTMLElement>('#sample')!;
const button = document.querySelector<HTMLButtonElement>('#lens')!;
const caption = button.querySelector('span')!;
const icon = button.querySelector('svg')!;
const inputs = [...document.querySelectorAll<HTMLInputElement>('input[type=range]')];
const picker = document.querySelector<HTMLSelectElement>('#bg')!;
const start = { x: .238, y: .150 };
const params = new URLSearchParams(location.search);
const clamp = (n: number) => Math.min(1, Math.max(0, n));
let x = clamp(Number(params.get('x') ?? start.x) || 0);
let y = clamp(Number(params.get('y') ?? start.y) || 0);
picker.value = params.get('bg') ?? 'belot';
if (picker.selectedIndex < 0) picker.selectedIndex = 0;
let image: HTMLImageElement | undefined;
const modePicker = document.querySelector<HTMLSelectElement>('#mode')!;
const tabs = document.querySelectorAll<HTMLButtonElement>('[data-state]');
const draft = structuredClone(savedGlassStyles());
let mode = modes.find(m => m === params.get('mode')) ?? 'active';
let state = interactions.find(s => s === params.get('state')) ?? 'normal';
const fields = ['blur', 'white', 'radius', 'opacity', 'emphasis', 'textAlpha',
    'strokeWidth', 'strokeAlpha', 'shadowAlpha', 'shadowBlur', 'shadowX', 'shadowY'] as const;
const tools = document.querySelectorAll<HTMLButtonElement>('[data-tool]');
for (const tool of tools) tool.onclick = () => {
    tools.forEach(t => t.setAttribute('aria-pressed', String(t === tool)));
    document.querySelectorAll<HTMLElement>('[data-panel]').forEach(p => p.hidden = p.id !== tool.dataset.tool);
};
const effectPickers = (['stroke', 'shadow'] as const).map(key => {
    const color = document.querySelector<HTMLInputElement>('#' + key + 'Color')!;
    const auto = document.querySelector<HTMLInputElement>('#' + key + 'Auto')!;
    color.oninput = () => { auto.checked = false; updateEffects(); };
    auto.onchange = updateEffects;
    return { key, color, auto };
});
function updateEffects() {
    const look = readLook();
    const colors = effectColors(look);
    for (const { key, color, auto } of effectPickers) if (auto.checked) color.value = colors[key];
    const css = cssEffects(look);
    caption.style.webkitTextStroke = css.stroke;
    caption.style.textShadow = css.shadow;
    icon.style.filter = 'drop-shadow(' + css.shadow + ')';
}
function readLook(): Look {
    const look = { ...draft[mode][state], text: text.value };
    for (const input of inputs) look[input.id as typeof fields[number]] = input.valueAsNumber;
    for (const { key, color, auto } of effectPickers) look[`${key}Color`] = auto.checked ? 'auto' : color.value;
    return look;
}

// Fixed order keeps links short and preserves the previous single-preset links.
const encoded = params.get('states')?.split('~');
if (encoded?.length === modes.length * interactions.length) {
    for (const m of modes) for (const s of interactions) {
        const [hex, ...values] = encoded.shift()!.split('.');
        const look = { ...draft[m][s], ...legacyEffects, textAlpha: 100, text: '#' + hex };
        if (![5, 6, fields.length + 2].includes(values.length)) continue;
        fields.forEach((field, i) => { if (i < values.length) look[field] = Number(values[i]); });
        if (values.length > fields.length) {
            const decode = (v: string) => v === '-' ? 'auto' : '#' + v;
            look.strokeColor = decode(values[fields.length]);
            look.shadowColor = decode(values[fields.length + 1]);
        }
        if (validLook(look)) draft[m][s] = look;
    }
} else if (params.has('blur') || params.has('text') || params.has('textAlpha')) {
    const base = { ...draft.active.normal, ...legacyEffects, textAlpha: 100 };
    for (const field of fields) if (params.has(field)) base[field] = Number(params.get(field));
    const requested = params.get('text') ?? '';
    if (/^#?[0-9a-f]{6}$/i.test(requested)) base.text = '#' + requested.replace(/^#/, '');
    if (validLook(base)) Object.assign(draft, makeStyles(base));
}
const text = document.querySelector<HTMLInputElement>('#text')!;
const hex = document.querySelector<HTMLInputElement>('#hex')!;
const swatches = document.querySelectorAll<HTMLButtonElement>('[data-color]');
const status = document.querySelector<HTMLElement>('#status')!;
function setColor(value: string) {
    text.value = '#' + value.replace(/^#/, '');
    hex.value = text.value.toUpperCase();
    button.style.color = text.value;
    updateEffects();
    swatches.forEach(item => item.setAttribute('aria-pressed', String(item.dataset.color === text.value)));
}
for (const item of swatches) {
    item.style.setProperty('--swatch', item.dataset.color!);
    item.onclick = () => setColor(item.dataset.color!);
}
text.oninput = () => setColor(text.value);
hex.oninput = () => { if (hex.validity.valid) setColor(hex.value); };
hex.onblur = () => setColor(text.value);
function loadState() {
    modePicker.value = mode;
    tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.state === state)));
    const look = draft[mode][state];
    inputs.forEach(input => input.value = String(look[input.id as typeof fields[number]]));
    for (const { key, color, auto } of effectPickers) {
        const value = look[`${key}Color`];
        auto.checked = value === 'auto';
        if (!auto.checked) color.value = value;
    }
    setColor(look.text);
}
loadState();
let timeout: number;
document.querySelector<HTMLButtonElement>('#apply')!.onclick = () => {
    draft[mode][state] = readLook();
    try {
        saveGlassStyles(draft);
        saveSkin('glass');
        status.textContent = 'Запазено за „Стъкло“ в този браузър. Отвори игра от лобито.';
    } catch { status.textContent = 'Браузърът не позволява запазване. Копирай линка към теста.'; }
    clearTimeout(timeout);
    timeout = window.setTimeout(() => status.textContent = '', 3500);
};

const app = new Application();
await app.init({ preference: 'webgl', useBackBuffer: true, antialias: true, autoStart: false,
    autoDensity: true, resolution: Math.min(devicePixelRatio, 2) });
app.canvas.setAttribute('aria-hidden', 'true');
host.prepend(app.canvas);
const surface = document.createElement('canvas');
const ctx = surface.getContext('2d')!;
const backdrop = new Sprite(Texture.from(surface));
const lens = neutralGlass(draft.active.normal);
app.stage.addChild(backdrop, lens.pane);

// Draw only when the test pattern or viewport changes.
function background() {
    const w = host.clientWidth, h = host.clientHeight;
    app.renderer.resize(w, h);
    surface.width = w;
    surface.height = h;
    if (image) {
        const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
        const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
        ctx.drawImage(image, (w - width) / 2, (h - height) / 2, width, height);
    } else if (!picker.selectedOptions[0].dataset.file) {
        drawPattern(w, h, Number(picker.value));
    }
    backdrop.texture.source.update();
    backdrop.texture.update();
    backdrop.width = w;
    backdrop.height = h;
    draw();
}

async function changeBackground() {
    const option = picker.selectedOptions[0];
    const file = option.dataset.file;
    image = undefined;
    delete host.dataset.message;
    if (file) {
        host.dataset.message = 'Зареждане…';
        const next = new Image();
        next.src = './asset-packs/' + file;
        try {
            await next.decode();
            if (!option.selected) return;
            image = next;
            delete host.dataset.message;
        } catch {
            if (!option.selected) return;
            host.dataset.message = 'Фонът не се зареди';
        }
    }
    background();
}

function drawPattern(w: number, h: number, pattern: number) {
    const gradient = ctx.createLinearGradient(0, 0, w * .28, h);
    const colors = ['#510634','#fc3646','#ffab24','#04986a','#004778','#2458fa','#9322cb','#190935'];
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    if (pattern === 2) {
        const steps = ['#060606','#444','#a4a4a4','#fff'];
        steps.forEach((color, i) => {
            ctx.fillStyle = color;
            ctx.fillRect(0, i * h / 4, w, h / 4 + 1);
            ctx.fillStyle = steps[3 - i];
            ctx.fillRect(w / 2, i * h / 4, w / 2, h / 4 + 1);
        });
    } else {
        for (let i = -1; i < 9; i++) {
            const top = h * i / 7;
            const wave = new Path2D();
            wave.moveTo(0, top);
            wave.bezierCurveTo(w * .32, top + h * .22, w * .68, top - h * .22, w, top);
            wave.lineTo(w, h * 2);
            wave.lineTo(0, h * 2);
            const shade = ctx.createLinearGradient(0, top - h * .07, 0, top + h * .15);
            shade.addColorStop(0, '#ffffff58');
            shade.addColorStop(.63, '#00000042');
            shade.addColorStop(1, '#00000000');
            ctx.fillStyle = shade;
            ctx.fill(wave);
            ctx.strokeStyle = '#ffffff52';
            ctx.stroke(wave);
        }
        if (pattern === 1) {
            ctx.font = 'bold 27px Georgia';
            ctx.fillStyle = '#ffffffce';
            for (let row = 0; row < h / 38 + 1; row++)
                for (let col = -1; col <= w / 42; col++)
                    ctx.fillText('♣♦♥♠'[(col + row + 4) % 4], col * 42 + (row % 2) * 21, row * 38 + 24);
        }
    }
}

function draw() {
    const left = Math.round(x * (host.clientWidth - button.offsetWidth));
    const top = Math.round(y * (host.clientHeight - button.offsetHeight));
    button.style.transform = 'translate(' + left + 'px,' + top + 'px)';
    lens.pane.position.set(left, top);
    app.render();
}

function settings() {
    const look = readLook();
    inputs.forEach(input => {
        input.parentElement!.querySelector('output')!.value = input.id === 'strokeWidth'
            ? (look.strokeWidth / 10).toFixed(1) + ' px'
            : input.value + (['blur', 'radius', 'shadowX', 'shadowY', 'shadowBlur'].includes(input.id) ? ' px' : '%');
    });
    updateEffects();
    button.style.borderRadius = look.radius + 'px';
    button.style.opacity = String(look.opacity / 100);
    caption.style.opacity = String(look.textAlpha / 100);
    lens.pane.alpha = paneAlpha(state) * look.opacity / 100;
    lens.set(button.offsetWidth, button.offsetHeight, look, state);
    draw();
}

let dx = 0, dy = 0;
function move(event: PointerEvent) {
    if (!host.hasPointerCapture(event.pointerId)) return;
    const rect = host.getBoundingClientRect();
    x = clamp((event.clientX - rect.left - dx) / (rect.width - button.offsetWidth));
    y = clamp((event.clientY - rect.top - dy) / (rect.height - button.offsetHeight));
    draw();
}
host.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    const rect = button.getBoundingClientRect();
    dx = event.target === button ? event.clientX - rect.left : rect.width / 2;
    dy = event.target === button ? event.clientY - rect.top : rect.height / 2;
    host.setPointerCapture(event.pointerId);
    move(event);
};
host.onpointermove = move;
button.onkeydown = event => {
    if (!event.key.startsWith('Arrow')) return;
    event.preventDefault();
    x = clamp(x + .05 * (Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')));
    y = clamp(y + .05 * (Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')));
    draw();
};
picker.onchange = changeBackground;
for (const [id, delta] of [['prev', -1], ['next', 1]] as const) {
    document.getElementById(id)!.onclick = () => {
        picker.selectedIndex = (picker.selectedIndex + delta + picker.length) % picker.length;
        void changeBackground();
    };
}
void changeBackground();
function switchState(nextMode: Mode, nextState: Interaction) {
    draft[mode][state] = readLook();
    mode = nextMode;
    state = nextState;
    loadState();
    settings();
}
modePicker.onchange = () => switchState(modePicker.value as Mode, state);
tabs.forEach(tab => tab.onclick = () => switchState(mode, tab.dataset.state as Interaction));
document.getElementById('duplicate')!.onclick = () => {
    if (!confirm('Да заменя ли настройките на всички 12 състояния с текущите?')) return;
    for (const m of modes) for (const s of interactions) draft[m][s] = readLook();
};
inputs.forEach(input => input.oninput = settings);
document.querySelector<HTMLButtonElement>('#reset')!.onclick = () => {
    draft[mode][state] = makeStyles()[mode][state];
    loadState();
    x = start.x;
    y = start.y;
    settings();
};
const copy = document.querySelector<HTMLButtonElement>('#copy')!;
copy.onclick = async () => {
    draft[mode][state] = readLook();
    const url = new URL(location.href);
    url.searchParams.set('mode', mode);
    url.searchParams.set('state', state);
    url.searchParams.set('states', modes.flatMap(m => interactions.map(s => {
        const look = draft[m][s];
        return [look.text.slice(1), ...fields.map(field => look[field]),
            ...[look.strokeColor, look.shadowColor].map(c => c === 'auto' ? '-' : c.slice(1))].join('.');
    })).join('~'));
    for (const input of inputs) url.searchParams.set(input.id, input.value);
    url.searchParams.set('text', text.value.slice(1));
    url.searchParams.set('x', x.toFixed(3));
    url.searchParams.set('y', y.toFixed(3));
    url.searchParams.set('bg', picker.value);
    try {
        await navigator.clipboard.writeText(url.href);
        copy.textContent = 'Копирано ✓';
        setTimeout(() => copy.textContent = 'Копирай линк', 1800);
    } catch { window.prompt('Копирай адреса', url.href); }
};
new ResizeObserver(() => { background(); settings(); }).observe(host);
