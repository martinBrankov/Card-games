import { Container, Graphics, GraphicsPath, Rectangle } from 'pixi.js';
import { Modal } from '../components';
import type { Stage } from './Stage';

/** Render the page's SVG controls inside the game, beneath its dialogs.
 * Native links/buttons remain the source of browser actions and keyboard access. */
export function mountSceneControls(nav: HTMLElement, view: Container, stage: Stage) {
    const layer = new Container({ label: 'play-controls' });
    const firstModal = view.children.findIndex(part => part instanceof Modal);
    view.addChildAt(layer, firstModal < 0 ? view.children.length : firstModal);
    const buttons = Array.from(nav.querySelectorAll<HTMLElement>('.play-control'), element => {
        const graphic = layer.addChild(new Graphics({ label: element.id }));
        graphic.eventMode = 'static';
        graphic.cursor = 'pointer';
        graphic.on('pointertap', () => {
            if (!nav.inert) element.click();
        });
        return { element, graphic };
    });

    const draw = () => {
        const canvas = stage.canvas.getBoundingClientRect();
        if (!canvas.width || !canvas.height) return;
        layer.y = -view.y;
        for (const { element, graphic } of buttons) {
            const box = element.getBoundingClientRect();
            const svg = element.querySelector('svg');
            graphic.visible = !!svg && box.width > 0;
            if (!svg || !graphic.visible) continue;
            const size = svg.viewBox.baseVal.width;
            const side = size / 0.56;
            const margin = (side - size) / 2;
            const unit = side / box.width;
            graphic.position.set((box.left - canvas.left) * stage.width / canvas.width, (box.top - canvas.top) * stage.height / canvas.height);
            graphic.scale.set(stage.width / canvas.width / unit);
            graphic.hitArea = new Rectangle(0, 0, side, side);
            graphic.clear().roundRect(0, 0, side, side, side / 4).fill({ color: 0x191c23, alpha: 0.94 })
                .stroke({ color: element.matches(':focus-visible') ? 0xffffff : 0x878991, width: unit });
            graphic.save().translateTransform(margin, margin);
            for (const path of svg.querySelectorAll('path')) {
                if (getComputedStyle(path).display === 'none') continue;
                graphic.path(new GraphicsPath(path.getAttribute('d') ?? '')).stroke({
                    color: 0xfafbfc, width: Number(path.getAttribute('stroke-width') ?? 2), cap: 'round', join: 'round',
                });
            }
            graphic.restore();
        }
    };
    const sync = () => {
        const blocked = [view, stage.overlay].some(root => root.children.some(child => child instanceof Modal));
        nav.inert = blocked;
        layer.interactiveChildren = !blocked;
        if (blocked) nav.querySelector('#play-tip')?.classList.remove('show');
    };
    for (const root of [view, stage.overlay]) {
        root.on('childAdded', sync);
        root.on('childRemoved', sync);
    }
    nav.classList.add('in-scene');
    const observer = new MutationObserver(draw);
    observer.observe(nav, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'hidden'] });
    nav.addEventListener('focusin', draw);
    nav.addEventListener('focusout', draw);
    const offResize = stage.onResize(draw);
    sync();
    layer.once('destroyed', () => {
        observer.disconnect();
        offResize();
        for (const root of [view, stage.overlay]) {
            root.off('childAdded', sync);
            root.off('childRemoved', sync);
        }
        nav.removeEventListener('focusin', draw);
        nav.removeEventListener('focusout', draw);
        nav.classList.remove('in-scene');
        nav.inert = false;
    });
}
