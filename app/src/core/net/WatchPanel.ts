import type { GameNetwork } from '../../game/base/GameNetwork';
import { TablePanel } from './TablePanel';
import { TurnClock, readTurn } from './TurnClock';

/** What the page says over a game somebody watches: that it is live, a lost connection, a player who left, the end. */
export class WatchPanel {
    private readonly panel = new TablePanel();
    /** Chess and Belot; at the common tables `WatchTable` shows it in the game's own tempo. */
    private readonly clock = new TurnClock();
    private readonly badge = document.createElement('div');

    constructor(network: Pick<GameNetwork, 'state$' | 'messages'>) {
        this.badge.className = 'watch-live';
        this.badge.textContent = '● Гледаш на живо';
        document.body.append(this.badge);
        network.state$.subscribe((state) => {
            if (state === 'open') this.panel.note(null, 'line');
            if (state === 'reconnecting') this.panel.note('Връзката прекъсна. Свързваме те отново…', 'line');
        });
        network.messages<{ name: string; why: string }>('table:left').subscribe(({ name, why }) => this.panel.note(`${name} ${why === 'time' ? 'не игра навреме' : 'напусна'} и губи.`, 'left', 6_000));
        for (const type of ['chess:view', 'belot:view']) network.messages<Record<string, any>>(type).subscribe((view) => this.clock.show(readTurn(type, view) ?? null));
        network.messages<{ reason: string }>('watch:over').subscribe(({ reason }) => this.over(reason === 'full'));
    }

    destroy(): void {
        this.badge.remove();
        this.clock.show(null);
        this.panel.destroy();
    }

    private over(full: boolean): void {
        this.badge.remove();
        this.clock.show(null);
        this.panel.note(null, 'line');
        const lobby = { text: 'Към лобито', primary: true, work: () => document.getElementById('back')?.click() };
        if (full) this.panel.ask('Няма свободно място', 'Много хора гледат тази маса. Опитай пак след малко.', [{ text: 'Опитай пак', work: () => location.reload() }, lobby]);
        else this.panel.ask('Край на гледането', 'Масата приключи или споделянето е спряно.', [lobby]);
    }
}
