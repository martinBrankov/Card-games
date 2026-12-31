import { appState, download, gameNeeds, megabytes } from '../../../shared/appFiles';
import { h } from './dom';

/**
 * In the mobile app: a mark on the games whose pictures are not on the phone yet, and at the foot of the lobby a button
 * that downloads them all, to play without internet.
 */
export function mountDownloads(root: HTMLElement): void {
    const buttons = [...root.querySelectorAll('.lobby-foot')].map((foot) => {
        const button = h('button', { class: 'download-all', type: 'button', hidden: true });
        foot.before(button);
        return button;
    });
    let busy = false;
    const tell = (text: string | null) => buttons.forEach((button) => {
        button.hidden = text === null;
        button.textContent = text;
        button.disabled = busy;
    });

    async function show(): Promise<Record<string, number>> {
        const { games, all } = await appState();
        for (const tile of root.querySelectorAll<HTMLElement>('.tile[data-game]')) {
            const bytes = games[tile.dataset.game ?? ''] ?? 0;
            tile.querySelector('.tile-download')?.remove();
            if (bytes) tile.append(h('span', { class: 'tile-download', role: 'img', 'aria-label': 'Ще се свали при първото пускане' }, bytes >= 1e6 ? '⬇ ' + megabytes(bytes) : '⬇'));
        }
        if (!busy) tell(all ? `Свали всички игри за без интернет (${megabytes(all)})` : null);
        return games;
    }

    async function all(): Promise<void> {
        if (busy) return;
        busy = true;
        let end = '';
        try {
            const { all: total } = await appState();
            let before = 0;
            tell('Сваляне…');
            for (const game of Object.keys(await show())) {
                const need = await gameNeeds(game, false);
                if (!need.room) {
                    end = 'Няма място за всички игри. Свалените остават.';
                    break;
                }
                await download(need, (bytes) => tell(`Сваляне ${Math.round((before + bytes) / 1e6)} / ${megabytes(total)}`));
                before += need.bytes;
            }
        } catch {
            end = 'Свалянето прекъсна. Натисни, за да продължи.';
        }
        busy = false;
        await show();
        if (end) tell(end);
    }

    for (const button of buttons) button.addEventListener('click', () => void all());
    const refresh = () => void show().catch((error: unknown) => console.warn('Downloads', error));
    refresh();
    addEventListener('pageshow', (event) => event.persisted && refresh());
}
