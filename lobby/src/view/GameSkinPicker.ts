import { readSkin, saveSkin, type GameSkin } from '../../../shared/gameSkin';
import { h } from './dom';

export function gameSkinPicker(root: HTMLElement) {
    const picker = h('div', { class: 'game-skin', role: 'group', 'aria-label': 'Стил на бутоните в игрите' });
    const options = [['classic', 'Класически'], ['glass', 'Стъкло']] as const;
    const buttons = options.map(([value, name]) => {
        const button = h('button', { type: 'button', 'data-skin': value }, name);
        button.onclick = () => {
            saveSkin(value);
            const url = new URL(location.href);
            url.searchParams.set('skin', value);
            history.replaceState(history.state, '', url);
            apply(value);
        };
        return button;
    });
    function apply(value: GameSkin) {
        buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.skin === value)));
        root.querySelectorAll<HTMLAnchorElement>('a[data-game]').forEach(link => {
            const url = new URL(link.href);
            url.searchParams.set('skin', value);
            link.href = url.href;
        });
    }
    picker.append(h('span', {}, 'Скин'), ...buttons,
        h('a', { href: '../glass-lab.html', 'aria-label': 'Настройки на скин Стъкло', title: 'Настройки на скин Стъкло' }, '⚙'));
    apply(readSkin());
    return picker;
}
