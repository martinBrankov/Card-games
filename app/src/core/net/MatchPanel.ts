import { keepTable } from '../../../../shared/openTables';
import type { GameNetwork, WireMessage } from '../../game/base/GameNetwork';
import type { MetPlayer, PlayerRecord } from '../../game/online/meeting';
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
    /** The player waits for others: the message that lets bots sit down instead, once the server has offered it. */
    private waiting: { players: MetPlayer[]; me: MetPlayer; of: number; bots?: [string, object?] } | null = null;
    /** Who is on the list already: only a new one comes in with a motion. */
    private listed: string[] = [];
    private readonly game = new URLSearchParams(location.search).get('game') ?? '';
    /** The page goes to another one without a question (the player has answered). */
    private going = false;

    constructor(private readonly network: Pick<GameNetwork, 'send'>) {
        document.addEventListener('click', this.home, true);
    }

    destroy(): void {
        document.removeEventListener('click', this.home, true);
        this.panel.destroy();
        this.clock.clear();
    }

    receive({ type, payload, replyTo }: WireMessage): void {
        if (replyTo) return;
        const p = (payload ?? {}) as Record<string, any>;
        if (SEATED.has(type)) this.closeMeeting();
        const turn = readTurn(type, p);
        if (turn !== undefined) this.clock.show(turn);
        if (type === 'match:waiting') this.wait(p.players, p.me, p.of);
        else if (type.endsWith(':botOffer') && this.waiting) this.offerBots(type.split(':')[0]);
        else if (type === 'match:found') this.meet(p.players, p.me, p.ms);
        else if (type === 'match:accepted') this.panel.say(`Приели: ${p.count} от ${p.of}`);
        else if (type === 'match:off') this.refused(p.own, p.name);
        else if (type === 'match:play') this.play(p.on === true);
        else if (type === 'match:away') this.panel.note(`${p.name} няма връзка. Ако не се върне навреме, губи.`, 'away');
        else if (type === 'match:back') this.panel.note(`${p.name} се върна.`, 'away', 3_000);
        else if (type === 'match:gone') this.panel.note(`${p.name} ${p.why === 'time' ? 'не игра навреме' : 'напусна'} и губи. Бот продължава вместо него.`, 'away', 6_000);
        else if (type === 'match:late') this.late(p.name, p.own, p.ms);
        else if (type === 'match:more') this.more(p.name, p.own, p.yes);
        else if (type === 'match:left') this.left(p.name, p.why, p.won, p.ms);
        else if (type === 'match:end') this.end(p.won, p.why);
        else if (type === 'table:closed') this.stop();
    }

    // ---------------------------------------------------------------- before the game

    /** The question about bots is a button on the list of players: the game does not ask it once more. */
    get searching(): boolean {
        return this.waiting !== null;
    }

    /** The list fills up while people come; „Приемам“ waits for the last one. */
    private wait(players: MetPlayer[], me: MetPlayer, of: number): void {
        this.waiting = { players, me, of, bots: this.waiting?.bots };
        const { bots } = this.waiting;
        const two = of === 2;
        this.panel.ask(two ? 'Търсим съперник' : 'Търсим играчи', '', [
            { text: 'Приемам', primary: true, disabled: true, work: () => undefined },
            ...(bots ? [{ text: two ? 'Игра с бот' : 'Игра с ботове', stays: true, work: () => (this.network.send(...bots), this.panel.say('Сядаме на масата…')) }] : []),
            { text: 'Отказ', work: () => this.cancel() },
            { text: 'Към лобито', work: () => this.toLobby() },
        ], { name: 'meeting', content: this.roster(players, me, of) });
        this.panel.say(bots ? 'Още няма достатъчно играчи. Можеш и да почакаш.' : `На масата: ${players.length + 1} от ${of}`);
    }

    private offerBots(game: string): void {
        const { players, me, of } = this.waiting!;
        this.waiting!.bots = game === 'table' ? ['table:bots', { yes: true }] : [game + ':bot'];
        this.wait(players, me, of);
    }

    /** Back to the choice „against people / against the computer“. */
    private cancel(): void {
        this.closeMeeting();
        this.network.send('match:leave');
        const choice = new URL(location.href);
        choice.searchParams.delete('server');
        setTimeout(() => location.assign(choice), 80); // the message leaves first
    }

    /** Away before the game has begun: nobody's loss, and not counted as left or disconnected. */
    private toLobby(): void {
        this.closeMeeting();
        this.network.send('match:leave');
        setTimeout(() => this.leavePage(), 80); // the message leaves first
    }

    private closeMeeting(): void {
        this.waiting = null;
        this.listed = [];
        this.panel.close('meeting');
    }

    /** The others, free places, and the player last. */
    private roster(players: MetPlayer[], me: MetPlayer, of: number): HTMLElement[] {
        let late = 0;
        const cards = players.map((player) => {
            const card = profile(player);
            if (!this.listed.includes(player.name)) {
                card.classList.add('joined');
                card.style.animationDelay = `${late++ * 450}ms`;
            }
            return card;
        });
        this.listed = players.map(({ name }) => name);
        const free = Array.from({ length: Math.max(0, of - 1 - players.length) }, () => {
            const card = profile({ name: 'Чакаме играч…', record: NOBODY });
            card.classList.add('free');
            return card;
        });
        return [...cards, ...free, profile({ ...me, name: 'Ти' })];
    }

    private meet(players: MetPlayer[], me: MetPlayer, ms: number): void {
        this.waiting = null;
        const answer = (yes: boolean) => this.network.send('match:answer', { yes });
        this.panel.ask(players.length > 1 ? 'Намерени играчи' : 'Намерен съперник', '', [
            { text: 'Приемам', primary: true, stays: true, work: () => (answer(true), this.panel.say(players.length > 1 ? 'Чакаме другите…' : 'Чакаме съперника…')) },
            { text: 'Потърси нов играч', work: () => answer(false) },
            { text: 'Към лобито', work: () => this.toLobby() },
        ], { name: 'meeting', content: this.roster(players, me, players.length + 1), ms, countdown: (s) => `Играта започва след ${s} сек.` });
    }

    private refused(own: boolean, name: string): void {
        this.closeMeeting();
        this.panel.note(own ? 'Търсим ти нов играч…' : `${name} потърси друга игра. Търсим отново…`, 'away', 5_000);
    }

    // ---------------------------------------------------------------- the time of a move is over

    /** The others are asked whether the player who was too slow gets the same time once more; that player waits. */
    private late(name: string, own: boolean, ms: number): void {
        this.clock.clear();
        if (own) {
            return this.panel.ask('Времето ти изтече', 'Питаме дали ти дават още 30 секунди. Ако откажат, губиш.', [], {
                name: 'late', ms, countdown: (s) => `Чакаме отговор още ${s} сек.`,
            });
        }
        const answer = (yes: boolean) => () => {
            this.network.send('match:more', { yes });
            if (yes) this.panel.note('Чакаме отговора и на другите…', 'late', ms);
        };
        this.panel.ask('Още време?', `Времето на ${name} изтече. Даваш ли още 30 секунди?`, [
            { text: 'Да, давам', primary: true, work: answer(true) },
            { text: 'Не', work: answer(false) },
        ], { name: 'late', ms, countdown: (s) => `Без отговор до ${s} сек. се брои за отказ.` });
    }

    private more(name: string, own: boolean, yes: boolean): void {
        this.panel.close('late');
        this.panel.note(yes ? (own ? 'Имаш още 30 секунди.' : `${name} има още 30 секунди.`) : null, 'late', 4_000);
    }

    // ---------------------------------------------------------------- the end

    private left(name: string, why: string, won: boolean, ms: number): void {
        const gone = why === 'time' ? `${name} не игра навреме` : `${name} напусна играта`;
        const answer = (yes: boolean) => () => this.network.send('match:bot', { yes });
        this.panel.note(null, 'away');
        this.clock.clear();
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
        this.waiting = null;
        this.listed = [];
        this.play(false);
        this.panel.close();
        this.panel.note(null, 'away');
        this.panel.note(null, 'late');
    }

    // ---------------------------------------------------------------- away from an unfinished game

    private play(on: boolean): void {
        this.playing = on;
        if (this.game) keepTable(this.game, on ? location.href.split('#')[0] : null);
        if (on) return;
        this.clock.clear();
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

/** Keeps the place of a record on the card of a free seat. */
const NOBODY: PlayerRecord = { rating: 0, wins: 0, losses: 0, leaves: 0, drops: 0 };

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
