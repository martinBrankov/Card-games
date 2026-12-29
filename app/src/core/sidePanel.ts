/** A desktop wing outside the playing surface. Closed panels leave a keyboard-accessible tab. */
export function sidePanel(side: 'left' | 'right', label: string) {
    const wing = document.createElement('div');
    wing.className = 'wing wing-' + side;
    const panel = document.createElement('aside');
    panel.id = 'wing-' + side;
    panel.setAttribute('aria-label', label);
    const button = (text: string, title: string) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.title = title;
        el.setAttribute('aria-label', title);
        el.textContent = text;
        return el;
    };
    const close = button('×', 'Затвори · ' + label);
    const tab = button(side === 'left' ? '›' : '‹', label);
    tab.setAttribute('aria-controls', panel.id);
    panel.append(close);
    wing.append(tab, panel);
    document.body.append(wing);
    const open = (show: boolean) => {
        const focus = wing.contains(document.activeElement);
        panel.inert = !show;
        wing.classList.toggle('expanded', show);
        tab.setAttribute('aria-expanded', String(show));
        tab.hidden = show;
        if (focus) (show ? close : tab).focus({ preventScroll: true });
    };
    tab.onclick = () => open(true);
    close.onclick = () => open(false);
    panel.onkeydown = (event) => {
        if (event.key === 'Escape') {
            event.stopPropagation();
            open(false);
        }
    };
    open(false);
    return { wing, panel, open };
}
