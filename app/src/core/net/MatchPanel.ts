import { keepTable } from '../../../../shared/openTables';
import type { GameNetwork, WireMessage } from '../../game/base/GameNetwork';
import type { MetPlayer } from '../../game/online/meeting';
import { TablePanel, type PanelButton } from './TablePanel';
import { TurnClock, readTurn } from './TurnClock';

/** Messages of the games that show a new table: the meeting is over. */
const SEATED = new Set(['table:start', 'chess:view', 'belot:view']);

/**
 * What every online game shows around its rules (`game/online/meeting.ts`): the player who was found with their record,
 * an opponent who lost the connection or left, the end by time, and in chess and Belot the time for the move (at the
 * common tables `OnlineTable` shows it, in the game's own tempo). It also remembers the unfinished game for the lobby and
 * asks before the player goes away from it.
 */
export class MatchPanel {
    private readonly panel = new TablePanel();
    private readonly clock = new TurnClock();
    private playing = false;
    private readonly game = new URLSearchParams(location.search).get('game') ?? '';
    /** The page goes to another one without a question (the player has answered). */
    private going = false;

    constructor(private readonly network: Pick<GameNetwork, 'send'>) {
        document.addEventListener('click', this.home, true);
    }

    destroy(): void {
        document.removeEventListener('click', this.home, true);
        this.panel.destroy();
        this.clock.show(null);
    }

    receive({ type, payload, replyTo }: WireMessage): void {
        if (replyTo) return;
        const p = (payload ?? {}) as Record<string, any>;
        if (SEATED.has(type)) this.panel.close('meeting');
        const turn = readTurn(type, p);
        if (turn !== undefined) this.clock.show(turn);
        if (type === 'match:found') this.meet(p.players, p.me, p.ms);
        else if (type === 'match:accepted') this.panel.say(`Приели: ${p.count} от ${p.of}`);
        else if (type === 'match:off') this.refused(p.own, p.name);
        else if (type === 'match:play') this.play(p.on === true);
        else if (type === 'match:away') this.panel.note(`${p.name} няма връзка. Ако не се върне навреме, губи.`, 'away');
        else if (type === 'match:back') this.panel.note(`${p.name} се върна.`, 'away', 3_000);
        else if (type === 'match:gone') this.panel.note(`${p.name} ${p.why === 'time' ? 'не игра навреме' : 'напусна'} и губи. Бот продължава вместо него.`, 'away', 6_000);
        else if (type === 'match:left') this.left(p.name, p.why, p.won, p.ms);
        else if (type === 'match:end') this.end(p.won, p.why);
        else if (type === 'table:closed') this.stop();
    }

    // ---------------------------------------------------------------- before the game

    private meet(players: MetPlayer[], me: MetPlayer, ms: number): void {
        const answer = (yes: boolean) => this.network.send('match:answer', { yes });
        this.panel.ask(players.length > 1 ? 'Намерени играчи' : 'Намерен съперник', '', [
            { text: 'Приемам', primary: true, stays: true, work: () => (answer(true), this.panel.say(players.length > 1 ? 'Чакаме другите…' : 'Чакаме съперника…')) },
            { text: 'Потърси нов играч', work: () => answer(false) },
        ], { name: 'meeting', content: [...players.map((p) => profile(p)), profile({ ...me, name: 'Ти' })], ms, countdown: (s) => `Играта започва след ${s} сек.` });
    }

    private refused(own: boolean, name: string): void {
        this.panel.close('meeting');
        this.panel.note(own ? 'Търсим ти нов играч…' : `${name} потърси друга игра. Търсим отново…`, 'away', 5_000);
    }

    // ---------------------------------------------------------------- the end

    private left(name: string, why: string, won: boolean, ms: number): void {
        const gone = why === 'time' ? `${name} не игра навреме` : `${name} напусна играта`;
        const answer = (yes: boolean) => () => this.network.send('match:bot', { yes });
        this.panel.note(null, 'away');
        this.clock.show(null);
        this.panel.ask(won ? 'Печелиш!' : 'Край на играта', `${gone}. ${won ? 'Победата е твоя. ' : ''}Искаш ли да доиграеш с бот?`, [
            { text: 'Да, с бот', primary: true, work: answer(true) },
            { text: 'Не, край', work: answer(false) },
        ], { name: 'choice', ms, countdown: (s) => `Без отговор играта приключва след ${s} сек.` });
    }

    private end(won: boolean, why: string): void {
        this.stop();
        const text = won ? 'Печелиш автоматично.' : why === 'time' ? 'Времето за хода ти изтече. Губиш играта.' : 'Играта приключи.';
        this.panel.ask(won ? 'Печелиш!' : 'Край на играта', text, [
            { text: 'Нова игра', primary: true, work: () => location.reload() },
            { text: 'Към лобито', work: () => this.leavePage() },
        ], { name: 'end' });
    }

    private stop(): void {
        this.play(false);
        this.panel.close();
        this.panel.note(null, 'away');
    }

    // ---------------------------------------------------------------- away from an unfinished game

    private play(on: boolean): void {
        this.playing = on;
        if (this.game) keepTable(this.game, on ? location.href.split('#')[0] : null);
        if (on) return;
        this.clock.show(null);
        this.panel.close('home');
    }

    private readonly home = (event: Event): void => {
        const link = event.target instanceof Element ? event.target.closest('#back') : null;
        if (!link || !this.playing || this.going) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const buttons: PanelButton[] = [
            { text: 'Оставам', primary: true, work: () => undefined },
            { text: 'Излизам за малко', work: () => this.leavePage() },
            { text: 'Напускам и губя', work: () => {
                this.network.send('match:leave');
                this.play(false);
                setTimeout(() => this.leavePage(), 80); // the message leaves first
            } },
        ];
        this.panel.ask('Играта още върви', 'Излезеш ли за малко, масата те чака в лобито. Върни се, преди да изтекат 30-те секунди за твоя ход. Напуснеш ли, губиш.', buttons, { name: 'home' });
    };

    private leavePage(): void {
        this.going = true;
        document.getElementById('back')?.click();
    }
}

/** A player's card: the name, and the games so far at this game. */
function profile({ name, record }: MetPlayer): HTMLElement {
    const card = document.createElement('section');
    card.className = 'match-player';
    const title = document.createElement('strong');
    title.textContent = name;
    card.append(title);
    if (!record) {
        const guest = document.createElement('small');
        guest.textContent = 'Гост, няма статистика';
        card.append(guest);
        return card;
    }
    const list = document.createElement('dl');
    const rows: [string, number][] = [['Рейтинг', record.rating], ['Победи', record.wins], ['Загуби', record.losses], ['Напускал', record.leaves], ['Без връзка', record.drops]];
    for (const [label, value] of rows) {
        const cell = document.createElement('div');
        const term = document.createElement('dt');
        const number = document.createElement('dd');
        term.textContent = label;
        number.textContent = String(Math.round(value));
        cell.append(number, term);
        list.append(cell);
    }
    card.append(list);
    return card;
}
