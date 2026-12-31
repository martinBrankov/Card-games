import { backdropBlur } from '../elements/base/backdropBlur';
import { glassIcon } from '../elements/base/glassIcon';
import { inkFor, type Interaction } from '../elements/base/glassStyles';
import { CLASSIC_LOOK, type UiLook } from '../elements/base/look';
import { glassFace } from '../elements/base/glass';
import { Container, Graphics, GraphicsPath, Rectangle, Sprite, Texture } from 'pixi.js';
import { Lobby, Modal, popupBlur } from '../components';
import { isTopRowTitle } from '../game/base/FrameLayout';
import { titleLogo } from './titleLogo';
import type { Stage } from './Stage';

const iconRatio = 0.56;
// Keep all glass masks in the same 24-unit design space, independent of the SVG viewBox.
const paneSide = 24 / iconRatio;
// Belot's own glass header kept its square buttons a little inside the touch area; the table layout's are round.
const controlInset = (side: number, look: UiLook) => look.glass?.cardTable && !look.tableLayout ? side * 0.105 : 0;

/** Visible right edge of the top controls in scene units, excluding the touch padding. */
export function controlRightInset(nav: HTMLElement, stage: Stage, look: UiLook = CLASSIC_LOOK) {
    const canvas = stage.canvas.getBoundingClientRect();
    const box = nav.querySelector('#fullscreen')?.getBoundingClientRect();
    const last = box?.width ? box : nav.querySelector('#mute')?.getBoundingClientRect();
    if (!canvas.width || !last?.width) return undefined;
    return (canvas.right - last.right + controlInset(last.width, look)) * stage.width / canvas.width;
}

/** Render the page's SVG controls inside the game, beneath its dialogs.
 * Native links/buttons remain the source of browser actions and keyboard access. */
export async function mountSceneControls(nav: HTMLElement, view: Container, content: Container, stage: Stage, name: string, look: UiLook = CLASSIC_LOOK) {
    const cardTheme = look.table;
    const glass = look.glass;
    const layer = new Container({ label: 'play-controls' });
    content.addChild(layer);
    // The table layout's bar (the Emerald table and glass): it blurs the game's picture behind it, tinted with the
    // palette or, under glass, smoked so the glass buttons stand out (WebGL); elsewhere a plain veil.
    // the 3D adventures float their header over the scene (no bar)
    const adventure = cardTheme?.palette.adventure;
    const header = look.tableLayout && !adventure ? layer.addChild(new Graphics()) : null;
    const barTint = cardTheme ? { color: cardTheme.palette.panel, mix: 0.72 } : { color: 0x0d1016, mix: 0.5 };
    const blurred = !!header && stage.backdrops;
    if (header && blurred) {
        const filter = backdropBlur(barTint.color, barTint.mix, 12);
        header.filters = [filter];
        layer.once('destroyed', () => filter.destroy());
    }
    const edge = header ? layer.addChild(new Graphics()) : null;
    const icons = layer.addChild(new Container());
    const original = content.children.find(isTopRowTitle);
    const texture = Texture.from(cardTheme?.title ?? await titleLogo(name, Boolean(glass)), true);
    texture.source.autoGenerateMipmaps = true;
    const logo = icons.addChild(new Sprite(texture));
    logo.label = 'game-logo';
    logo.anchor.set(0.5, cardTheme?.titleCenterY ?? 0.5);
    logo.eventMode = 'none';
    if (original) original.renderable = false;
    layer.once('destroyed', () => texture.destroy(true));
    const buttons = Array.from(nav.querySelectorAll<HTMLElement>('.play-control'), element => {
        const pane = glass ? icons.addChild(new Graphics()) : null;
        const graphic = icons.addChild(new Graphics({ label: element.id }));
        graphic.eventMode = 'static';
        graphic.cursor = 'pointer';
        graphic.on('pointertap', () => {
            if (!nav.inert) element.click();
        });
        const control = { element, graphic, pane, state: 'normal' as Interaction };
        if (pane) {
            const change = (state: Interaction) => {
                control.state = state;
                draw();
            };
            graphic.on('pointerover', e => { if (e.pointerType === 'mouse') change('hover'); });
            graphic.on('pointerdown', () => change('pressed'));
            graphic.on('pointerup', e => change(e.pointerType === 'mouse' ? 'hover' : 'normal'));
            graphic.on('pointerout', () => change('normal'));
            graphic.on('pointerupoutside', () => change('normal'));
            graphic.on('pointercancel', () => change('normal'));
        }
        return control;
    });

    // Some views draw dialogs into their own canvas. Continue that backdrop
    // across the reserved header without changing the view's input coordinates.
    type InlineView = Container & { readonly controlsShade: { color: number; alpha: number } | null };
    let inline: InlineView[] = [];
    const shade = layer.addChild(new Graphics());
    shade.eventMode = 'none';
    let modal = false;
    const update = () => {
        const active = inline.find(child => child.visible && child.controlsShade);
        const fill = active?.controlsShade;
        shade.visible = !!fill && fill.alpha > 0;
        if (fill) {
            shade.tint = fill.color;
            shade.alpha = fill.alpha;
        }
        const blurScene = modal || active instanceof Lobby;
        popupBlur(content, blurScene, adventure ? 1.7 : 4);
        popupBlur(icons, shade.visible && !blurScene);
        const blocked = modal || shade.visible;
        if (nav.inert === blocked && layer.interactiveChildren === !blocked) return;
        nav.inert = blocked;
        layer.interactiveChildren = !blocked;
        if (blocked) nav.querySelector('#play-tip')?.classList.remove('show');
    };

    const draw = () => {
        const canvas = stage.canvas.getBoundingClientRect();
        if (!canvas.width || !canvas.height) return;
        layer.y = -view.y;
        const menu = nav.querySelector<HTMLElement>(document.body.classList.contains('watching') ? '#back' : '#game-menu')!.getBoundingClientRect();
        // The menu and the sound / fullscreen pair no longer occupy equal widths.
        const mute = nav.querySelector('#mute')?.getBoundingClientRect();
        const inset = Math.max(menu.right - canvas.left, mute?.width ? canvas.right - mute.left : 0);
        const room = Math.max(1, canvas.width - 2 * (inset + 5));
        // The text shares the buttons’ centre. Reserve room above it for the emblem, including on short screens.
        const rowY = menu.top + menu.height / 2;
        const below = nav.getBoundingClientRect().bottom - rowY;
        // The adventure row sits at 5/8 of the safe bar, leaving 3/8 below it.
        const maxHeight = adventure ? Math.min(menu.height * 1.18, (below * 5 / 3 - 1) / logo.anchor.y, below / (1 - logo.anchor.y)) : menu.height;
        logo.scale.set(Math.min(room / logo.texture.width, maxHeight / logo.texture.height) * stage.width / canvas.width);
        logo.position.set(stage.width / 2, (rowY - canvas.top) * stage.height / canvas.height);
        if (header && edge) {
            header.clear().rect(0,0,stage.width,view.y).fill(blurred ? { color: 0xffffff } : { color: barTint.color, alpha: .8 });
            edge.clear().moveTo(0,view.y).lineTo(stage.width,view.y).stroke(cardTheme ? { color: 0xdebe6e, alpha: .28, width: 1 } : { color: 0xffffff, alpha: .24, width: 1 });
        }
        shade.clear().rect(0, 0, stage.width, view.y).fill(0xffffff);
        for (const { element, graphic, pane, state } of buttons) {
            const box = element.getBoundingClientRect();
            const svg = element.querySelector('svg');
            graphic.visible = !!svg && box.width > 0;
            if (pane) pane.visible = graphic.visible;
            if (!svg || !graphic.visible) continue;
            const size = svg.viewBox.baseVal.width;
            const side = size / iconRatio;
            const margin = (side - size) / 2;
            const unit = side / box.width;
            graphic.position.set((box.left - canvas.left) * stage.width / canvas.width, (box.top - canvas.top) * stage.height / canvas.height);
            graphic.scale.set(stage.width / canvas.width / unit);
            graphic.hitArea = new Rectangle(0, 0, side, side);
            graphic.clear();
            let color = cardTheme ? 0xffffff : 0xfafbfc; // white icons in gold rims
            if (pane) {
                pane.position.copyFrom(graphic.position);
                pane.scale.set(box.width * stage.width / canvas.width / paneSide);
                const inset = controlInset(paneSide, look);
                const interaction = element.matches(':disabled') ? 'disabled'
                    : state === 'normal' && element.matches(':focus-visible') ? 'hover' : state;
                const face = glassFace(pane.clear(), glass!, inset, inset, paneSide - 2 * inset, paneSide - 2 * inset, interaction,
                    element.getAttribute('aria-pressed') === 'true' ? 'selected' : 'active', look.tableLayout);
                color = inkFor(face);
                glassIcon(graphic, face);
                graphic.alpha = face.opacity / 100;
            } else if (adventure) {
                color = 0xffffff;
                graphic.circle(side / 2, side / 2, side * .43)
                    .fill({ color: cardTheme!.palette.dark, alpha: .91 })
                    .stroke({ color: element.matches(':focus-visible') ? 0xffffff : 0xeec26b, width: 1.3 * unit });
            } else if (cardTheme) {
                graphic.circle(side/2,side/2,side/2-unit).fill({ color: 0xffffff, alpha: .045 })
                    .stroke({ color: 0xffda8b, width: unit, alpha: element.matches(':focus-visible') ? 1 : .6 });
            } else graphic.roundRect(0, 0, side, side, side / 4).fill({ color: 0x191c23, alpha: 0.94 })
                .stroke({ color: element.matches(':focus-visible') ? 0xffffff : 0x878991, width: unit });
            graphic.save().translateTransform(margin, margin);
            for (const path of svg.querySelectorAll('path')) {
                if (getComputedStyle(path).display === 'none') continue;
                graphic.path(new GraphicsPath(path.getAttribute('d') ?? '')).stroke({
                    color, width: Number(path.getAttribute('stroke-width') ?? (adventure ? 2.8 : 2)), cap: 'round', join: 'round',
                });
            }
            graphic.restore();
        }
    };
    const sync = () => {
        inline = [...view.children, ...content.children].filter((child): child is InlineView => 'controlsShade' in child);
        layer.onRender = inline.length ? update : null;
        modal = [view, stage.overlay].some(root => root.children.some(child => child instanceof Modal));
        update();
    };
    for (const root of [view, content, stage.overlay]) {
        root.on('childAdded', sync);
        root.on('childRemoved', sync);
    }
    nav.classList.add('in-scene');
    const observer = new MutationObserver(draw);
    observer.observe(nav, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'hidden', 'disabled'] });
    nav.addEventListener('focusin', draw);
    nav.addEventListener('focusout', draw);
    const offResize = stage.onResize(draw);
    sync();
    layer.once('destroyed', () => {
        observer.disconnect();
        offResize();
        for (const root of [view, content, stage.overlay]) {
            root.off('childAdded', sync);
            root.off('childRemoved', sync);
        }
        nav.removeEventListener('focusin', draw);
        nav.removeEventListener('focusout', draw);
        nav.classList.remove('in-scene');
        nav.inert = false;
    });
}
