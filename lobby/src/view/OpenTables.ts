import { openTables, type OpenTable } from '../../../shared/openTables';
import { SITE_API } from '../../../shared/siteApi';
import { h } from './dom';

const ASK_MS = 3000;

/** The player's unfinished online games, over the lobby: whose turn it is, the time that is left and the way back. */
export function mountOpenTables(nameOf: (game: string) => string): void {
    const box = h('div', { class: 'open-tables', role: 'status' });
    let shown: (OpenTable & { until: number | null; line: HTMLElement })[] = [];

    const tell = () => {
        for (const { until, line, opponents } of shown) {
            const rival = opponents.length === 1 ? opponents[0] : 'другите';
            line.textContent = until === null ? `На ход: ${rival}` : `Твой ред е. Остават ${Math.max(0, Math.ceil((until - Date.now()) / 1000))} сек.`;
        }
    };
    let asking = false;
    const ask = async () => {
        if (asking || document.hidden) return;
        asking = true;
        const tables = await openTables(SITE_API);
        asking = false;
        const same = tables.length === shown.length && tables.every((t, i) => t.game === shown[i].game && t.url === shown[i].url);
        if (same) shown = shown.map((old, i) => ({ ...old, ...tables[i], until: untilOf(tables[i]) }));
        else {
            shown = tables.map((table) => ({ ...table, until: untilOf(table), line: h('small', {}) }));
            box.replaceChildren(...shown.map(({ game, url, line }) => h('a', { class: 'open-table', href: url },
                h('span', {}, h('strong', {}, nameOf(game) + ' още върви'), line), h('b', {}, 'Върни се'))));
        }
        if (shown.length) document.body.append(box);
        else box.remove();
        tell();
    };
    const untilOf = ({ left }: OpenTable) => (left === null ? null : Date.now() + left);

    void ask();
    setInterval(ask, ASK_MS);
    setInterval(tell, 500);
    document.addEventListener('visibilitychange', () => void ask());
    // back with the browser's button: the page is the old one
    addEventListener('pageshow', () => void ask());
}
