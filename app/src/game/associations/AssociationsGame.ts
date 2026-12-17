import { interval } from 'rxjs';
import type { PlayerSeat, ScoreBoard, Settings } from '../../components';
import { Game } from '../base/Game';
import type { AnyComponent, GameHost, SceneSize } from '../base/GameHost';
import type { GameNetwork, NetState } from '../base/GameNetwork';
import { WIDE_FRAME, fitFrame, isWide, type FramePlacer } from '../base/FrameLayout';
import { ACTION_IDS, AssociationsFactory, type ActionId, type AssociationsComponents } from './AssociationsFactory';
import type { AssociationsLogic } from './AssociationsLogic';
import { DEFAULT_ASSOCIATIONS_CONFIG, type AssociationsConfig } from './config';
import { canConfirm, isLeader, mustChoose, type AssociationsContext, type AssociationsEmitted } from './moves';
import { DEFAULT_RULES } from './rules';
import { AssociationsServer } from './server/AssociationsServer';
import type { ErrorCode, Joined, RoomInfo, View } from './server/protocol';

export interface AssociationsCommands {
    /** Leave the room and go back to the lobby. */
    restart: void;
}

export interface AssociationsOutput {
    joined: { code: string };
    roundStarted: { round: number };
    confirmed: void;
    revealed: { gain: number };
    gameOver: { won: boolean };
    /** A request was refused or failed. */
    problem: { code: string };
}

/** Which group of parts is on the scene. */
type Screen = 'outside' | 'room' | 'play' | 'over';

/** The phone frame and the desktop frame (WIDE_FRAME). */
const FRAME = { width: 400, height: 760 };
/** The grid is drawn bigger on the desktop frame. */
const WIDE_GRID_SCALE = 1.08;

const STORAGE = { name: 'associations:name', session: 'associations:session' };

/** localStorage that never throws (private mode, tests in Node). */
const store = {
    get(key: string): string | null {
        try {
            return globalThis.localStorage?.getItem(key) ?? null;
        } catch {
            return null;
        }
    },
    set(key: string, value: string | null): void {
        try {
            if (value === null) globalThis.localStorage?.removeItem(key);
            else globalThis.localStorage?.setItem(key, value);
        } catch {
            // nothing to keep
        }
    },
};

/**
 * „Съзвучия“ – online, 3–6 players in a private room.
 * The server (real WebSocket, or the same server class run in this page for the demo) decides everything;
 * this class only connects:
 * - the connection → logic (`VIEW`) and the connection status / „Възстановяване на връзката…“
 * - lobby, buttons, card taps, clue fields → requests and logic events
 * - logic state → which screen is shown and what every part says
 */
export class AssociationsGame extends Game<AssociationsConfig, AssociationsCommands, AssociationsOutput> {
    private readonly factory: AssociationsFactory;
    private parts!: AssociationsComponents;
    private logic!: AssociationsLogic;
    private net: GameNetwork | null = null;
    private netState: NetState = 'idle';
    private session: Joined | null = null;
    private playerName = store.get(STORAGE.name) ?? '';
    private seats: PlayerSeat[] = [];
    private seatKey = '';
    private score: ScoreBoard | null = null;
    private scoreKey = '';
    private scoreRounds = 0;
    private tableKey = '';
    private screen: Screen | null = null;
    /** Screen + variant now on the scene ('' = put everything again). */
    private shownKey = '';
    private shown = new Set<AnyComponent>();
    private hideBanner: ReturnType<typeof setTimeout> | null = null;
    private viewAt = 0;
    private size: SceneSize | null = null;
    private lastReveal = 0;

    override get canRestartFromMenu(): boolean {
        return false;
    }

    constructor(settings: Settings<AssociationsConfig> | undefined, host: GameHost) {
        super('Associations', DEFAULT_ASSOCIATIONS_CONFIG, settings, host);
        this.factory = new AssociationsFactory(host, this.config);
        this.onCommand('restart', () => void this.leave());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        this.logic = this.factory.createLogic();
        this.host.scene.add(this.parts.backdrop);
        this.wireParts();
        this.bindLogic();
        this.listen(interval(250), () => this.tick());
    }

    protected run(): void {
        this.logic.start({});
        this.tell('name', 'setValues', [this.playerName]);
        void this.connectServer();
    }

    protected teardown(): void {
        if (this.hideBanner) clearTimeout(this.hideBanner);
        this.logic?.destroy();
        this.net?.destroy();
        this.net = null;
        if (!this.parts) return;
        const all = [...Object.values(this.parts), ...this.seats, ...(this.score ? [this.score] : [])] as AnyComponent[];
        this.host.scene.remove(...all);
        for (const part of all) part.destroy({ children: true });
    }

    // ---------------------------------------------------------------- connection

    private async connectServer(): Promise<void> {
        const { serverUrl } = this.config;
        if (!this.host.network) return this.problem('disconnected');
        const net = this.host.network({
            url: serverUrl,
            localServer: serverUrl ? undefined : new AssociationsServer({ botDelay: [1500, 4500] }),
            requestTimeout: 8_000,
        });
        this.net = net;
        this.parts.status.commands.emit('setKind', this.config.texts.kind[net.kind]);
        this.listen(net.state$, (state) => this.onNetState(state));
        this.listen(net.messages<View>('game:view'), (view) => {
            this.viewAt = Date.now();
            this.logic.send({ type: 'VIEW', view });
        });
        try {
            await net.connect();
        } catch {
            return;
        }
        // a reload on the real server: take the seat back
        const saved = net.kind === 'websocket' ? this.savedSession() : null;
        if (saved && !this.session) await this.resume(saved.token);
        void this.refreshRooms();
    }

    private onNetState(state: NetState): void {
        const before = this.netState;
        this.netState = state;
        this.parts.status.commands.emit('setState', state);
        if (state === 'reconnecting') this.announce({ title: this.config.texts.reconnecting, tone: 'warning' });
        if (state === 'open' && before === 'reconnecting') {
            this.parts.banner.commands.emit('hide');
            if (this.session) void this.resume(this.session.token);
            else void this.refreshRooms();
        }
        if (state === 'closed' && this.session) this.lost('closed');
    }

    private async resume(token: string): Promise<void> {
        try {
            this.joined(await this.request<Joined>('room:resume', { token }, false));
        } catch (err) {
            if ((err as Error).message === 'expired') this.lost('expired');
        }
    }

    /** The room is gone: say why and go back to the lobby. */
    private lost(reason: 'expired' | 'closed'): void {
        const { lost } = this.config.texts;
        this.session = null;
        this.saveSession(null);
        this.logic.send({ type: 'LEFT' });
        this.flash({ title: lost.title, subtitle: lost[reason], tone: 'danger' }, 5000);
        void this.refreshRooms();
    }

    private async request<T>(type: string, payload: unknown = {}, report = true): Promise<T> {
        if (!this.net) throw new Error('disconnected');
        try {
            return await this.net.request<T>(type, payload);
        } catch (err) {
            const code = (err as Error).message;
            if (report) this.problem(code);
            throw err;
        }
    }

    private problem(code: string): void {
        const text = this.config.texts.errors[code as ErrorCode] ?? code;
        this.flash({ title: text, tone: 'danger' });
        this.notify('problem', { code });
    }

    /** A short message that goes away by itself (errors, „copied“), so it never hides the button for long. */
    private flash(message: { title: string; subtitle?: string; tone: 'danger' | 'warning' | 'success' }, ms = 2600): void {
        this.parts.banner.commands.emit('show', message);
        if (this.hideBanner) clearTimeout(this.hideBanner);
        this.hideBanner = setTimeout(() => {
            this.hideBanner = null;
            if (!this.destroyed) this.parts.banner.commands.emit('hide');
        }, ms);
    }

    /** A message that stays (reconnecting, reveal, result): cancels a pending auto-hide. */
    private announce(message: { title: string; subtitle?: string; tone: 'danger' | 'warning' | 'success' | 'info' }): void {
        if (this.hideBanner) clearTimeout(this.hideBanner);
        this.hideBanner = null;
        this.parts.banner.commands.emit('show', message);
    }

    private async refreshRooms(): Promise<void> {
        if (!this.net || this.session) return;
        this.parts.lobby.commands.emit('setLoading', true);
        try {
            const rooms = await this.request<RoomInfo[]>('room:list', {}, false);
            this.parts.lobby.commands.emit('setRooms', rooms.map((r) => ({ ...r, game: 'associations' })));
        } catch {
            // the list stays as it was
        } finally {
            this.parts.lobby.commands.emit('setLoading', false);
        }
    }

    private joined(joined: Joined): void {
        this.session = joined;
        if (this.net?.kind === 'websocket') this.saveSession(joined);
        this.notify('joined', { code: joined.code });
    }

    private savedSession(): Joined | null {
        try {
            const saved = JSON.parse(store.get(STORAGE.session) ?? 'null') as (Joined & { url: string }) | null;
            return saved && saved.url === this.config.serverUrl ? saved : null;
        } catch {
            return null;
        }
    }

    private saveSession(joined: Joined | null): void {
        store.set(STORAGE.session, joined ? JSON.stringify({ ...joined, url: this.config.serverUrl }) : null);
    }

    // ---------------------------------------------------------------- player → requests / logic

    private wireParts(): void {
        const p = this.parts;
        this.listen(p.name.output.on('change'), ({ text }) => {
            this.playerName = text;
            store.set(STORAGE.name, text.trim());
        });
        this.listen(p.lobby.output.on('refresh'), () => void this.refreshRooms());
        this.listen(p.lobby.output.on('join'), (code) => void this.enter('room:join', { code }));
        this.listen(p.lobby.output.on('create'), ({ name }) => void this.enter('room:create', { room: name }));
        this.listen(p.lobby.output.on('notice'), (text) => this.flash({ title: text, tone: 'warning' }));
        this.listen(p.actions.output.on('action'), (id) => this.onAction(id as ActionId));
        this.listen(p.grid.output.on('tap'), (card) => this.logic.send({ type: 'TAP', card }));
        this.listen(p.clueFields.output.on('change'), ({ index, text }) => this.logic.send({ type: 'CLUE', index: index as 0 | 1, text }));
    }

    /** Create or join a room with the typed name. */
    private async enter(type: 'room:create' | 'room:join', payload: Record<string, unknown>): Promise<void> {
        const name = this.playerName.trim();
        if (!name) {
            this.flash({ title: this.config.texts.needName, tone: 'warning' });
            this.parts.name.commands.emit('focus', 0);
            return;
        }
        try {
            this.joined(await this.request<Joined>(type, { ...payload, name }));
        } catch {
            void this.refreshRooms();
        }
    }

    private onAction(id: ActionId): void {
        if (!ACTION_IDS.includes(id)) return;
        switch (id) {
            case 'JOIN':
                if (this.config.inviteCode) void this.enter('room:join', { code: this.config.inviteCode });
                return;
            case 'START':
                void this.request('room:start').catch(() => undefined);
                return;
            case 'BOT':
                void this.request('room:bot').catch(() => undefined);
                return;
            case 'INVITE':
                return this.invite();
            case 'CONFIRM':
                this.logic.send({ type: 'CONFIRM' });
                return;
            case 'AGAIN':
                if (this.view?.phase === 'over' && !this.startingAgain) void this.playAgain();
                return;
            case 'LEAVE':
                void this.leave();
                return;
        }
    }

    private startingAgain = false;

    /** A replay creates a separate room, leaving the other players' result intact. */
    private async playAgain(): Promise<void> {
        this.startingAgain = true;
        this.parts.actions.commands.emit('showOnly', []);
        try {
            await this.leave();
            if (!this.destroyed) await this.enter('room:create', { room: '' });
        } finally {
            this.startingAgain = false;
        }
    }

    private async leave(): Promise<void> {
        if (this.session) await this.request('room:leave', {}, false).catch(() => undefined);
        this.session = null;
        this.saveSession(null);
        this.logic.send({ type: 'LEFT' });
        this.parts.banner.commands.emit('hide');
        void this.refreshRooms();
    }

    /** Copies the invite link (code + server) and says so. */
    private invite(): void {
        const code = this.session?.code;
        if (!code) return;
        const server = this.config.serverUrl ? `&server=${encodeURIComponent(this.config.serverUrl)}` : '';
        const link = `${this.config.pageUrl}?game=associations&room=${code}${server}`;
        const clipboard = (globalThis.navigator as { clipboard?: { writeText(text: string): Promise<void> } } | undefined)?.clipboard;
        void clipboard?.writeText(link).catch(() => undefined);
        this.flash({ title: this.config.texts.copied, subtitle: link, tone: 'success' }, 4000);
    }

    // ---------------------------------------------------------------- logic → requests, sounds, screen

    private bindLogic(): void {
        this.listen(this.logic.on$('submitClues'), (e) => void this.submit('game:clues', e));
        this.listen(this.logic.on$('submitGuess'), (e) => void this.submit('game:guess', e));
        this.listen(this.logic.on$('roundStarted'), ({ round }) => {
            this.parts.banner.commands.emit('hide');
            this.notify('roundStarted', { round });
        });
        this.listen(this.logic.on$('revealed'), () => this.onRevealed());
        this.listen(this.logic.on$('ended'), () => this.onEnded());
        this.listen(this.logic.state$, () => this.refresh());
    }

    private async submit(type: string, e: Extract<AssociationsEmitted, { type: 'submitClues' | 'submitGuess' }>): Promise<void> {
        const { type: _, ...payload } = e;
        try {
            await this.request(type, payload);
            this.notify('confirmed');
        } catch {
            // the banner says why; the choice stays so it can be fixed
        }
    }

    private onRevealed(): void {
        const view = this.view;
        const reveal = view?.reveal;
        if (!view || !reveal || reveal.round === this.lastReveal) return;
        this.lastReveal = reveal.round;
        const { texts } = this.config;
        const gain = reveal.gains[view.you] ?? 0;
        const leader = this.nameOf(view, reveal.leader);
        const title = !reveal.target ? texts.reveal.none : reveal.leader === view.you ? texts.reveal.leaderTitle(gain) : texts.reveal.title(gain);
        const subtitle = reveal.clues ? texts.reveal.subtitle(leader, reveal.clues.map((c, i) => `${i + 1} „${c}“`).join(' · ')) : texts.hints.revealNone;
        this.announce({ title, subtitle, tone: gain > 0 ? 'success' : 'info' });
        this.notify('revealed', { gain });
    }

    private onEnded(): void {
        const view = this.view;
        const st = view?.standings;
        if (!view || !st?.length) return;
        const { over } = this.config.texts;
        const first = st.filter((s) => s.place === 1);
        const me = st.find((s) => s.id === view.you);
        const title = first.length > 1 ? over.shared(first.map((s) => s.name)) : first[0].id === view.you ? over.win : over.winner(first[0].name);
        this.announce({ title, subtitle: me ? over.subtitle(me.score, me.place) : undefined, tone: me?.place === 1 ? 'success' : 'info' });
        this.notify('gameOver', { won: me?.place === 1 });
    }

    private get ctx(): AssociationsContext | null {
        return this.logic.snapshot?.context ?? null;
    }

    private get view(): View | null {
        return this.ctx?.view ?? null;
    }

    private nameOf(view: View, id: string | null): string {
        return view.players.find((p) => p.id === id)?.name ?? '';
    }

    // ---------------------------------------------------------------- state → components

    private refresh(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        const view = ctx.view;
        const screen: Screen = !view ? 'outside' : view.phase === 'lobby' ? 'room' : view.phase === 'over' ? 'over' : 'play';
        this.updateSeats(view);
        this.updateScore(view);
        this.show(screen, view);
        if (!view) return this.refreshOutside();
        if (view.phase === 'lobby') return this.refreshRoom(view);
        this.refreshPlay(ctx, view);
    }

    private refreshOutside(): void {
        const invite = this.config.inviteCode;
        this.parts.actions.commands.emit('showOnly', invite ? ['JOIN'] : []);
        this.text('hint', invite ? this.config.texts.inviteTo(invite) : this.config.serverUrl ? '' : this.config.texts.demo);
    }

    private refreshRoom(view: View): void {
        const t = this.config.texts;
        const host = view.host === view.you;
        const n = view.players.length;
        this.text('roomPlate', t.room(view.code, view.name));
        this.text('invitePlate', this.config.serverUrl ? t.invite(view.code) : t.demo);
        this.text('hint', host ? t.waiting(n, DEFAULT_RULES.minPlayers, DEFAULT_RULES.maxPlayers) : t.waitHost(this.nameOf(view, view.host)));
        const shown: ActionId[] = host ? ['START', 'BOT', 'INVITE', 'LEAVE'] : ['INVITE', 'LEAVE'];
        const actions = this.parts.actions.commands;
        actions.emit('showOnly', shown);
        actions.emit('setLabel', { id: 'LEAVE', label: t.actions.leave });
        actions.emit('setEnabled', { id: 'START', enabled: n >= DEFAULT_RULES.minPlayers });
        actions.emit('setEnabled', { id: 'BOT', enabled: n < DEFAULT_RULES.maxPlayers });
        this.seats.forEach((seat, i) => {
            const p = view.players[i];
            seat.commands.emit('setStatus', !p.connected ? t.offline : p.id === view.host ? t.host : p.bot ? t.bot : '');
            seat.commands.emit('setScore', null);
            seat.commands.emit('setActive', { active: false });
        });
    }

    private refreshPlay(ctx: AssociationsContext, view: View): void {
        const t = this.config.texts;
        const p = this.parts;
        const leader = isLeader(view);
        const choosing = mustChoose(view);

        this.text('roundPlate', view.phase === 'over' ? t.over.title(view.rounds) : t.round(view.round, view.rounds, this.nameOf(view, view.leader)));
        const tableKey = `${view.round}|${view.table.join()}`;
        if (tableKey !== this.tableKey) {
            this.tableKey = tableKey;
            p.grid.commands.emit('setCards', view.table);
        }

        const reveal = view.phase === 'reveal' || view.phase === 'over' ? view.reveal : null;
        p.grid.commands.emit('setReveal', reveal ? { target: reveal.target, notes: this.revealNotes(view) } : null);
        p.grid.commands.emit('setPick', reveal ? [null, null] : (view.mine ?? ctx.pick));
        p.grid.commands.emit('setEnabled', choosing);

        // the clues: the leader types them (clue phase), everyone reads them afterwards
        const clues = view.clues ?? reveal?.clues ?? null;
        const waiting = view.phase === 'clue' && !leader ? t.thinking(this.nameOf(view, view.leader)) : reveal && !reveal.target ? t.hints.revealNone : '';
        this.text('clue1', clues ? t.clueShown(1, clues[0]) : waiting);
        this.text('clue2', clues ? t.clueShown(2, clues[1]) : '');
        p.clueFields.commands.emit('setValues', ctx.clues);

        const guessers = view.players.filter((x) => x.id !== view.leader).length;
        const hint =
            view.phase === 'reveal'
                ? ''
                : choosing
                  ? leader
                      ? ctx.pick[0] && ctx.pick[1]
                          ? t.hints.leaderNeedsClues
                          : t.hints.leader
                      : t.hints.guess
                  : view.phase === 'guess'
                    ? `${view.mine ? `${t.hints.sent} · ` : ''}${t.hints.waitingFor(view.confirmed.length, guessers)}`
                    : '';
        this.text('hint', hint);

        p.actions.commands.emit('showOnly', choosing ? ['CONFIRM'] : view.phase === 'over' ? ['AGAIN', 'LEAVE'] : []);
        p.actions.commands.emit('setEnabled', { id: 'CONFIRM', enabled: canConfirm(ctx) });
        p.actions.commands.emit('setLabel', { id: 'LEAVE', label: view.phase === 'over' ? t.actions.lobby : t.actions.leave });

        this.seats.forEach((seat, i) => {
            const pl = view.players[i];
            const status = !pl.connected ? t.offline : pl.id === view.leader ? t.leader : view.confirmed.includes(pl.id) ? t.answered : '';
            seat.commands.emit('setStatus', status);
            seat.commands.emit('setScore', pl.score);
            seat.commands.emit('setActive', { active: pl.id === view.leader && view.phase !== 'over' });
        });
        this.tick();
    }

    /** Under every card at the reveal: who chose it for 1 and for 2. */
    private revealNotes(view: View): Record<string, string> {
        const reveal = view.reveal;
        if (!reveal) return {};
        const notes: Record<string, string> = {};
        for (const card of view.table) {
            const parts: string[] = [];
            for (const i of [0, 1] as const) {
                const names = Object.entries(reveal.guesses)
                    .filter(([, g]) => g?.[i] === card)
                    .map(([id]) => this.nameOf(view, id).split(' ').pop()!);
                if (names.length) parts.push(this.config.texts.noteBy(i + 1, names));
            }
            if (parts.length) notes[card] = parts.join(' · ');
        }
        return notes;
    }

    /** The shared countdown, from the server's remaining time when the view came. */
    private tick(): void {
        const view = this.view;
        if (!view || view.remaining === null || this.screen !== 'play') return;
        const left = Math.max(0, Math.ceil((view.remaining - (Date.now() - this.viewAt)) / 1000));
        this.text('timerPlate', `⏱ ${this.config.texts.timer(left)}`);
        this.parts.timerPlate.commands.emit('setColor', left <= 10 && view.phase !== 'reveal' ? 0xff8a65 : null);
    }

    /** Seats are rebuilt when the players change (names, who is online). */
    private updateSeats(view: View | null): void {
        const key = view ? view.players.map((p) => `${p.id}:${p.name}:${p.connected}`).join('|') : '';
        if (key === this.seatKey) return;
        this.seatKey = key;
        const old = this.seats;
        this.seats = view ? view.players.map((p) => this.factory.createSeat(p)) : [];
        this.host.scene.remove(...old);
        for (const seat of old) {
            this.shown.delete(seat);
            seat.destroy({ children: true });
        }
        this.shownKey = ''; // put the new seats on the scene
    }

    /** The score table: one column per player, a row per finished round (rebuilt from the history after a reload). */
    private updateScore(view: View | null): void {
        const playing = view && view.phase !== 'lobby';
        const key = playing ? `${view.code}|${view.players.map((p) => p.id).join()}` : '';
        if (key !== this.scoreKey) {
            this.scoreKey = key;
            if (this.score) {
                this.host.scene.remove(this.score);
                this.shown.delete(this.score);
                this.score.destroy({ children: true });
            }
            this.score = playing ? this.factory.createScore(view.players.map((p) => p.name)) : null;
            this.scoreRounds = 0;
            this.shownKey = '';
        }
        if (!this.score || !view) return;
        if (view.history.length < this.scoreRounds) {
            this.score.commands.emit('reset');
            this.scoreRounds = 0;
        }
        for (; this.scoreRounds < view.history.length; this.scoreRounds++) {
            const gains = view.history[this.scoreRounds];
            this.score.commands.emit('addRound', view.players.map((p) => gains[p.id] ?? 0));
        }
    }

    /** Puts the parts of a screen on the scene and takes the others off. */
    private show(screen: Screen, view: View | null): void {
        const p = this.parts;
        const wide = this.size ? isWide(this.size) : false;
        const leaderTyping = view?.phase === 'clue' && isLeader(view) && !view.mine;
        const revealing = view?.phase === 'reveal';
        const noHint = revealing || (view?.phase === 'clue' && !isLeader(view));
        const hasClues = Boolean(view?.clues ?? view?.reveal?.clues);
        const groups: Record<Screen, AnyComponent[]> = {
            outside: [p.status, p.name, p.lobby, p.hint, p.actions],
            room: [p.status, p.roomPlate, p.invitePlate, ...this.seats, p.hint, p.actions],
            play: [
                p.status,
                p.roundPlate,
                p.timerPlate,
                ...(leaderTyping ? [p.clueFields] : hasClues ? [p.clue1, p.clue2] : [p.clue1]),
                p.grid,
                ...(noHint ? [] : [p.hint]),
                p.actions,
                ...(wide ? this.seats : []),
                ...(wide && this.score ? [this.score] : []),
            ],
            over: [p.status, p.roundPlate, ...(this.score ? [this.score] : []), ...(wide ? this.seats : []), p.actions],
        };
        const want = new Set<AnyComponent>([...groups[screen], p.banner]);
        const key = `${screen}|${leaderTyping}|${noHint}|${hasClues}|${wide}`;
        if (this.shownKey === key) return;
        this.shownKey = key;
        this.screen = screen;
        // the title on the table only outside a room – inside, the plates take its place
        const t = this.config.texts;
        p.backdrop.commands.emit('setTexts', screen === 'outside' ? { title: t.title, subtitle: t.subtitle } : { title: '', subtitle: '' });
        const gone = [...this.shown].filter((x) => !want.has(x));
        if (gone.length) this.host.scene.remove(...gone);
        const added = [...want].filter((x) => !this.shown.has(x));
        // the banner always on top
        if (added.length) this.host.scene.add(...added.filter((x) => x !== p.banner));
        this.host.scene.remove(p.banner);
        this.host.scene.add(p.banner);
        this.shown = want;
        if (this.size) this.layout(this.size);
    }

    private text(part: 'roomPlate' | 'invitePlate' | 'hint' | 'roundPlate' | 'timerPlate' | 'clue1' | 'clue2', value: string): void {
        this.parts[part].commands.emit('setText', value);
    }

    private tell(part: 'name', type: 'setValues', values: string[]): void {
        this.parts[part].commands.emit(type, values);
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        this.size = size;
        this.parts.backdrop.commands.emit('setSize', { width: size.width, height: size.height });
        const wide = isWide(size);
        if (this.shownKey && wide !== this.shownKey.endsWith('true')) this.shownKey = ''; // phone ⇄ desktop: other parts
        if (!this.shownKey && this.ctx) return this.refresh();
        if (wide) this.arrange(fitFrame(size, WIDE_FRAME), WIDE);
        else this.arrange(fitFrame(size, FRAME), TALL);
    }

    private arrange(at: FramePlacer, s: Spots): void {
        const { place, center, scale } = at;
        const p = this.parts;
        place(p.status, s.cx, s.statusY + (this.screen === 'outside' ? 8 : 20)); // ConnectionStatus is centred on its own middle
        center(p.name, s.cx, s.nameY);
        center(p.lobby, s.cx, s.lobbyY);
        center(p.roomPlate, s.cx, s.roomY);
        center(p.invitePlate, s.cx, s.roomY + 44);
        center(p.roundPlate, s.roundX, s.roundY);
        center(p.timerPlate, s.timerX, s.timerY);
        center(p.clueFields, s.cx, s.cluesY);
        center(p.clue1, s.cx, s.cluesY + 4);
        center(p.clue2, s.cx, s.cluesY + 46);
        center(p.grid, s.cx, s.gridY);
        if (s.gridScale !== 1) {
            p.grid.scale.set(scale * s.gridScale);
            p.grid.position.x -= ((s.gridScale - 1) * p.grid.layoutWidth * scale) / 2;
        }
        center(p.hint, s.cx, this.screen === 'room' ? s.roomHintY : this.screen === 'outside' ? s.outsideHintY : s.hintY);
        center(p.actions, s.cx, s.actionsY);
        place(p.banner, s.cx, s.bannerY);
        if (this.score) center(this.score, s.scoreX, this.screen === 'over' ? s.overScoreY : s.scoreY);
        const inRoom = this.screen === 'room';
        this.seats.forEach((seat, i) => {
            const [x, y] = inRoom ? s.roomSeat(i) : s.playSeat(i);
            place(seat, x, y);
        });
    }
}

interface Spots {
    cx: number;
    statusY: number;
    nameY: number;
    lobbyY: number;
    roomY: number;
    roomHintY: number;
    outsideHintY: number;
    roundX: number;
    roundY: number;
    timerX: number;
    timerY: number;
    cluesY: number;
    gridY: number;
    gridScale: number;
    hintY: number;
    actionsY: number;
    bannerY: number;
    scoreX: number;
    scoreY: number;
    overScoreY: number;
    roomSeat(i: number): [number, number];
    playSeat(i: number): [number, number];
}

/** Phone 400 × 760: round and timer on top, the clues, the 3 × 2 table, the button at the bottom. */
const TALL: Spots = {
    cx: 200,
    statusY: 4,
    nameY: 136,
    lobbyY: 222,
    roomY: 60,
    roomHintY: 420,
    outsideHintY: 652,
    roundX: 148,
    roundY: 52,
    timerX: 340,
    timerY: 51,
    cluesY: 94,
    gridY: 230,
    gridScale: 1,
    hintY: 554,
    actionsY: 694,
    bannerY: 612,
    scoreX: 200,
    scoreY: 1000,
    overScoreY: 130,
    roomSeat: (i) => [30 + (i % 3) * 118, 150 + Math.floor(i / 3) * 128],
    playSeat: () => [-400, -400],
};

/** Desktop 1200 × 675: players on the left, the table in the middle, the score table on the right. */
const WIDE: Spots = {
    cx: 600,
    statusY: 6,
    nameY: 96,
    lobbyY: 190,
    roomY: 60,
    roomHintY: 470,
    outsideHintY: 620,
    roundX: 600,
    roundY: 56,
    timerX: 860,
    timerY: 55,
    cluesY: 92,
    gridY: 232,
    gridScale: WIDE_GRID_SCALE,
    hintY: 578,
    actionsY: 616,
    bannerY: 300,
    scoreX: 1030,
    scoreY: 110,
    overScoreY: 110,
    roomSeat: (i) => [420 + (i % 3) * 124, 150 + Math.floor(i / 3) * 136],
    playSeat: (i) => [40 + (i % 2) * 118, 110 + Math.floor(i / 2) * 128],
};
