import type { GameNetwork, WireMessage } from '../../game/base/GameNetwork';
import type { WatchState } from '../../game/online/watching';

type Watcher = () => void;

/**
 * „Сподели за гледане“ at an online table: asks the game's server for a link (`game/online/watching.ts`) and shows every
 * player how many people watch. Whoever opens the link connects to the server by themselves; nothing is sent from here.
 */
export class TableShare {
    /** The page's table, if it is at one. */
    static current: TableShare | null = null;
    state: WatchState = { viewers: null };
    private readonly badge = document.createElement('button');
    private readonly changed = new Set<Watcher>();

    constructor(private readonly network: Pick<GameNetwork, 'send'>) {
        TableShare.current = this;
        this.badge.type = 'button';
        this.badge.className = 'watch-live';
        this.badge.title = 'Споделяне за гледане';
        this.badge.onclick = () => void this.open();
    }

    receive({ type, payload }: WireMessage): void {
        if (type === 'watch:shared') this.update(payload as WatchState);
        // a new search, or no table any more
        else if (/^(table|chess|belot):(waiting|closed|expired)$|^match:end$/.test(type)) this.update({ viewers: null });
    }

    async open(): Promise<void> {
        const [{ setupPopup }, { sharePanel }] = await Promise.all([import('../../../../shared/social'), import('../roomShare')]);
        const { dialog, button, content, note } = setupPopup('Сподели за гледане', 'НА ЖИВО');
        dialog.classList.add('watch-share');
        const game = new URLSearchParams(location.search).get('game') ?? '';
        const close = button('Към играта', () => dialog.close());
        let shown: string | undefined;
        const show = () => {
            const { code } = this.state;
            if (code && code !== shown) {
                note.textContent = '';
                content.replaceChildren(sharePanel(game, code, true), button('Спри споделянето', () => (this.network.send('watch:stop'), dialog.close())), close);
            }
            shown = code;
        };
        note.textContent = 'Зрителите гледат масата на живо. Не виждат картите в ръцете и не могат да играят.';
        const start = button('Започни споделяне', () => {
            start.disabled = true;
            this.network.send('watch:share');
            // the server answers at once; without a table it says nothing
            setTimeout(() => {
                if (shown) return;
                start.disabled = false;
                note.textContent = 'Масата още не е започнала. Опитай, когато играта тръгне.';
            }, 3000);
        }, true);
        content.append(start, close);
        this.changed.add(show);
        dialog.addEventListener('close', () => this.changed.delete(show));
        show();
    }

    destroy(): void {
        this.badge.remove();
        if (TableShare.current === this) TableShare.current = null;
    }

    private update(state: WatchState): void {
        this.state = state;
        if (state.viewers === null) this.badge.remove();
        else {
            this.badge.textContent = `● На живо · ${state.viewers}`;
            if (!this.badge.isConnected) document.body.append(this.badge);
        }
        for (const show of this.changed) show();
    }
}
