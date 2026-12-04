import { distinctUntilChanged, interval, map, Subscription } from 'rxjs';
import type { CardMark, FormField, Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { WIDE_FRAME, fitFrame, isWide, type FramePlacer } from '../base/FrameLayout';
import { ACTION_IDS, AssociationsFactory, type ActionId, type AssociationsComponents } from './AssociationsFactory';
import type { AssociationsLogic } from './AssociationsLogic';
import { DEFAULT_ASSOCIATIONS_CONFIG, type AssociationsConfig } from './config';
import { HINT_MAX, NAME_MAX, standings, type RoomView } from './engine';
import { canConfirm, canPick, isLeader } from './moves';
import { LocalSession, type AssociationsSession } from './session';
import type { AssociationsPhase } from './types';

export interface AssociationsCommands {
    /** Leave the room and go back to the entry. */
    restart: void;
}

export interface AssociationsOutput {
    /** A card was chosen or released. */
    picked: { count: number };
    /** The player's choice was sent. */
    confirmed: { phase: 'hints' | 'guess' };
    /** A round was revealed; `gain` = this player's points of the round. */
    revealed: { gain: number };
    gameOver: { winners: string[] };
    /** A move was refused or the seat was lost. */
    failed: { reason: string };
}

type Snapshot = NonNullable<AssociationsLogic['snapshot']>;

const FRAME = { width: 400, height: 690 };
const NOTICE_MS = 3200;
const TICK_MS = 250;

const clock = (ms: number): string => {
    const s = Math.ceil(Math.max(0, ms) / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * „Съзвучия“ – the online association game. The room lives in a session (a server or an offline room with bots);
 * this class connects it to the components:
 * - the session's views → the logic (phase, local choice) → `refresh()` draws everything from the context
 * - taps on cards, the form fields and the main buttons → the logic / the session
 */
export class AssociationsGame extends Game<AssociationsConfig, AssociationsCommands, AssociationsOutput> {
    private readonly factory: AssociationsFactory;
    private parts!: AssociationsComponents;
    private logic!: AssociationsLogic;
    private session!: AssociationsSession;
    private sessionLinks = new Subscription();
    private name = '';
    private code = '';
    private formMode: 'none' | 'entry' | 'hints' = 'none';
    private cardsKey = '';
    private receivedAt = 0;
    private notice: { text: string; tone: 'danger' | 'success' | 'warning'; until: number } | null = null;
    private noticeTimer: ReturnType<typeof setTimeout> | null = null;
    private revealedKey = '';
    private lastLayout: SceneSize | null = null;
    /** Players as a list (lobby, final) or as a row under the table; and how many plates are shown. */
    private listMode = false;
    private shown = 0;

    constructor(settings: Settings<AssociationsConfig> | undefined, host: GameHost) {
        super('Associations', DEFAULT_ASSOCIATIONS_CONFIG, settings, host);
        this.factory = new AssociationsFactory(host, this.config);
        this.onCommand('restart', () => this.restart());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        this.logic = this.factory.createLogic();
        this.name = this.config.playerName;
        this.code = this.config.room ?? '';
        this.host.scene.add(...this.sceneOrder());
        this.listen(this.parts.actions.output.on('action'), (id) => this.onAction(id as ActionId));
        this.listen(this.parts.grid.output.on('pick'), ({ key }) => this.onPick(key));
        this.listen(this.parts.form.output.on('change'), ({ id, value }) => this.onField(id, value));
        this.listen(this.logic.state$.pipe(map((s) => this.viewKey(s)), distinctUntilChanged()), () => this.refresh());
        this.listen(interval(TICK_MS), () => this.tickTimer());
    }

    protected run(): void {
        this.logic.start(undefined);
        this.connectSession();
        void this.session.restore().then((found) => {
            if (found.status === 'lost') this.logic.send({ type: 'LOST', reason: found.reason });
        });
        this.refresh();
    }

    protected teardown(): void {
        if (this.noticeTimer) clearTimeout(this.noticeTimer);
        this.sessionLinks.unsubscribe();
        this.session?.destroy();
        this.logic?.destroy();
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.round, p.timer, p.hint1, p.hint2, p.form, p.grid, p.status, ...p.players, p.banner, p.actions, p.link];
    }

    private connectSession(): void {
        this.sessionLinks.unsubscribe();
        this.sessionLinks = new Subscription();
        this.session?.destroy();
        this.session = this.config.session ? this.config.session() : new LocalSession();
        const s = new Subscription();
        s.add(this.session.view$.subscribe((view) => {
            this.receivedAt = Date.now();
            this.logic.send({ type: 'VIEW', view });
        }));
        s.add(this.session.link$.subscribe((link) => this.logic.send({ type: 'LINK', link })));
        s.add(this.session.lost$.subscribe((reason) => {
            this.logic.send({ type: 'LOST', reason });
            this.notify('failed', { reason });
        }));
        this.sessionLinks.add(s);
    }

    private restart(): void {
        if (!this.isRunning) return;
        this.session.leave();
        this.connectSession();
        this.logic.send({ type: 'RESET' });
        this.formMode = 'none';
        this.cardsKey = '';
        this.refresh();
    }

    // ---------------------------------------------------------------- player → logic / session

    private get ctx() {
        return this.logic.snapshot?.context;
    }

    private onPick(key: string): void {
        const ctx = this.ctx;
        if (!ctx || !canPick(ctx)) return;
        this.logic.send({ type: 'PICK', key });
        this.notify('picked', { count: this.ctx?.picks.length ?? 0 });
    }

    private onField(id: string, value: string): void {
        if (this.formMode === 'entry') {
            if (id === 'name') this.name = value;
            else this.code = value.toUpperCase();
        } else if (this.formMode === 'hints') {
            this.logic.send({ type: 'HINT_TEXT', index: id === 'hint2' ? 1 : 0, text: value });
        }
    }

    private onAction(id: ActionId): void {
        if (!ACTION_IDS.includes(id)) return;
        const t = this.config.texts;
        const ctx = this.ctx;
        switch (id) {
            case 'CREATE':
                if (!this.name.trim()) return this.flash(t.errors.needName, 'danger');
                return this.settle(this.session.create(this.name));
            case 'JOIN':
                if (!this.name.trim()) return this.flash(t.errors.needName, 'danger');
                if (!this.code.trim()) return this.flash(t.errors.needCode, 'danger');
                return this.settle(this.session.join(this.code.trim(), this.name));
            case 'START':
                return this.settle(this.session.start());
            case 'CONFIRM': {
                if (!ctx?.view || !canConfirm(ctx)) return;
                const cards = ctx.picks.map(Number);
                const phase = ctx.view.phase === 'hints' ? 'hints' : 'guess';
                const sent = phase === 'hints' ? this.session.submitHints(ctx.view.round, cards, ctx.hints.map((h) => h.trim())) : this.session.submitAnswer(ctx.view.round, cards);
                return this.settle(sent, () => this.notify('confirmed', { phase }));
            }
            case 'COPY':
                return this.copyInvite();
            case 'LEAVE':
            case 'BACK':
                return this.restart();
        }
    }

    /** Waits for a request; a refusal is shown for a moment (the reason comes from the server in Bulgarian). */
    private settle(request: Promise<{ ok: boolean; error?: string }>, onOk?: () => void): void {
        request
            .then((result) => {
                if (result.ok) return onOk?.();
                this.flash(result.error ?? this.config.texts.errors.failed, 'danger');
                this.notify('failed', { reason: result.error ?? '' });
            })
            .catch(() => this.flash(this.config.texts.errors.failed, 'danger'));
    }

    private inviteLink(): string {
        const code = this.ctx?.view?.code ?? '';
        const base = this.config.inviteBase ?? (typeof location === 'undefined' ? '' : `${location.origin}${location.pathname}`);
        const query = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
        query.set('game', 'associations');
        query.set('room', code);
        return `${base}?${query.toString()}`;
    }

    private copyInvite(): void {
        const link = this.inviteLink();
        const done = () => this.flash(this.config.texts.status.copied, 'success');
        if (typeof navigator !== 'undefined' && navigator.clipboard) navigator.clipboard.writeText(link).then(done, () => this.flash(link, 'warning'));
        else this.flash(link, 'warning');
    }

    private flash(text: string, tone: 'danger' | 'success' | 'warning'): void {
        this.notice = { text, tone, until: Date.now() + NOTICE_MS };
        if (this.noticeTimer) clearTimeout(this.noticeTimer);
        this.noticeTimer = setTimeout(() => {
            this.notice = null;
            this.refresh();
        }, NOTICE_MS);
        this.refresh();
    }

    // ---------------------------------------------------------------- logic state → components

    private phaseOf(snapshot: Snapshot): AssociationsPhase {
        for (const phase of ['entry', 'lost', 'lobby', 'hints', 'guess', 'reveal', 'final'] as const) if (snapshot.hasTag(phase)) return phase;
        return 'entry';
    }

    private viewKey(s: Snapshot): string {
        const c = s.context;
        const v = c.view;
        const players = v ? v.players.map((p) => `${p.id}${p.connected}${p.done}${p.score}${p.leader}`).join(',') : '';
        return [this.phaseOf(s), v?.revision, players, c.picks.join(), c.hints.join('|').length > 0 && this.formMode === 'hints' ? c.hints.map((h) => h.trim().length > 0).join() : '', c.link, c.lostReason].join('#');
    }

    private setForm(mode: 'none' | 'entry' | 'hints', ctx: Snapshot['context']): void {
        if (mode === this.formMode) return;
        this.formMode = mode;
        const t = this.config.texts.placeholders;
        const fields: FormField[] =
            mode === 'entry'
                ? [
                      { id: 'name', placeholder: t.name, maxLength: NAME_MAX, charset: 'all', value: this.name },
                      { id: 'code', placeholder: t.code, maxLength: 6, charset: 'code', value: this.code },
                  ]
                : mode === 'hints'
                  ? [
                        { id: 'hint1', placeholder: t.hint(1), maxLength: HINT_MAX, charset: 'all', value: ctx.hints[0] },
                        { id: 'hint2', placeholder: t.hint(2), maxLength: HINT_MAX, charset: 'all', value: ctx.hints[1] },
                    ]
                  : [];
        this.parts.form.commands.emit('setFields', fields);
        if (this.lastLayout) this.layout(this.lastLayout);
    }

    /** One pass that draws the whole screen from the context: nothing is remembered between calls except the form mode. */
    private refresh(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const ctx = snapshot.context;
        const view = ctx.view;
        const phase = this.phaseOf(snapshot);
        const p = this.parts;
        const t = this.config.texts;
        const leader = isLeader(view);
        const typing = phase === 'hints' && leader && view?.hints === null;

        this.setForm(phase === 'entry' ? 'entry' : typing ? 'hints' : 'none', ctx);
        p.form.visible = this.formMode !== 'none';
        p.hint1.visible = p.hint2.visible = Boolean(view?.hints) && (phase === 'guess' || phase === 'reveal');
        if (view?.hints) {
            p.hint1.commands.emit('setText', t.hint(1, view.hints[0]));
            p.hint2.commands.emit('setText', t.hint(2, view.hints[1]));
        }

        // header
        const leaderName = view?.players.find((x) => x.leader)?.name ?? '';
        const head =
            phase === 'entry' || phase === 'lost' ? t.entryTitle : phase === 'lobby' ? t.lobbyTitle(view?.code ?? '') : phase === 'final' ? t.final.title : t.round(view ? view.round + 1 : 1, view?.rounds ?? 0, leaderName);
        p.round.commands.emit('setText', head);
        p.timer.visible = Boolean(view && (phase === 'hints' || phase === 'guess' || phase === 'reveal'));
        p.link.visible = ctx.link !== 'open';
        p.link.commands.emit('setState', ctx.link === 'lost' ? 'closed' : ctx.link);

        // table
        this.showTable(ctx, phase);

        // plates
        this.showPlayers(view, phase);
        const list = phase === 'lobby' || phase === 'final';
        const count = view?.players.length ?? 0;
        if ((list !== this.listMode || count !== this.shown) && this.lastLayout) {
            this.listMode = list;
            this.shown = count;
            this.layout(this.lastLayout);
        }

        // status line
        p.status.commands.emit('setText', this.statusText(phase, ctx, leader));

        // buttons
        const shown: ActionId[] =
            phase === 'entry' ? ['CREATE', 'JOIN'] : phase === 'lost' || phase === 'final' ? ['BACK'] : phase === 'lobby' ? (view?.players.find((x) => x.id === view.you)?.host ? ['START', 'COPY', 'LEAVE'] : ['COPY', 'LEAVE']) : canPick(ctx) ? ['CONFIRM'] : [];
        p.actions.commands.emit('showOnly', shown);
        if (phase === 'lobby') p.actions.commands.emit('setEnabled', { id: 'START', enabled: (view?.players.filter((x) => x.connected).length ?? 0) >= 3 });
        if (shown.includes('CONFIRM')) p.actions.commands.emit('setEnabled', { id: 'CONFIRM', enabled: canConfirm(ctx) });

        this.showBanner(ctx, phase);
        this.tickTimer();
    }

    private statusText(phase: AssociationsPhase, ctx: Snapshot['context'], leader: boolean): string {
        const s = this.config.texts.status;
        const view = ctx.view;
        if (phase === 'entry') return s.entry;
        if (!view) return '';
        switch (phase) {
            case 'lobby':
                return view.players.find((x) => x.id === view.you)?.host ? s.lobbyHost(view.players.length) : s.lobbyGuest;
            case 'hints':
                return leader ? s.leaderWrites : s.leaderWaits;
            case 'guess':
                return leader ? s.pickLeader : view.mine ? s.confirmed : s.pickGuess;
            case 'reveal':
                return s.reveal;
            default:
                return '';
        }
    }

    private showTable(ctx: Snapshot['context'], phase: AssociationsPhase): void {
        const { grid } = this.parts;
        const view = ctx.view;
        const table = view && phase !== 'lobby' && phase !== 'final' ? view.table : [];
        const key = table.join(',');
        if (key !== this.cardsKey) {
            this.cardsKey = key;
            grid.commands.emit('setCards', table.map(String));
        }
        grid.visible = table.length > 0;
        grid.commands.emit('setEnabled', canPick(ctx));
        grid.commands.emit('setMarks', view ? this.marksFor(ctx, view, phase) : {});
    }

    private marksFor(ctx: Snapshot['context'], view: RoomView, phase: AssociationsPhase): Record<string, CardMark> {
        const marks: Record<string, CardMark> = {};
        if (phase === 'hints' || phase === 'guess') {
            ctx.picks.forEach((key, i) => (marks[key] = { tone: 'pick', badge: String(i + 1) }));
        } else if (phase === 'reveal' && view.result?.target) {
            const target = view.result.target;
            const mine = view.result.answers[view.you];
            for (const card of view.table) marks[String(card)] = { tone: 'dim', badge: '' };
            mine?.forEach((card, i) => {
                if (card !== target[i]) marks[String(card)] = { tone: 'wrong', badge: String(i + 1) };
            });
            target.forEach((card, i) => (marks[String(card)] = { tone: 'correct', badge: String(i + 1) }));
        }
        return marks;
    }

    private showPlayers(view: RoomView | null, phase: AssociationsPhase): void {
        const { players } = this.parts;
        const rows =
            view && phase === 'final'
                ? (view.standings ?? standings({ players: view.players, scores: Object.fromEntries(view.players.map((p) => [p.id, p.score])) } as never)).map((s) => ({ text: this.config.texts.final.rank(s.rank, s.name, s.score), accent: s.rank === 1 }))
                : (view?.players ?? []).map((p) => {
                      const gain = phase === 'reveal' ? (view?.result?.gains[p.id] ?? 0) : 0;
                      const mark = phase === 'lobby' ? (p.host ? ' ★' : '') : p.done && (phase === 'hints' || phase === 'guess') ? ' ✓' : '';
                      const score = phase === 'lobby' ? '' : ` ${p.score}${gain > 0 ? ` +${gain}` : ''}`;
                      return { text: `${p.name}${score}${mark}`, accent: p.leader || p.id === view?.you, dim: !p.connected };
                  });
        players.forEach((plate, i) => {
            const row = rows[i];
            plate.visible = Boolean(row);
            if (!row) return;
            plate.commands.emit('setText', row.text);
            plate.commands.emit('setColor', row.accent ? 0xe8b04a : 'dim' in row && row.dim ? 0x7c7fa8 : null);
        });
    }

    private showBanner(ctx: Snapshot['context'], phase: AssociationsPhase): void {
        const banner = this.parts.banner;
        const t = this.config.texts;
        const view = ctx.view;
        if (this.notice) return banner.commands.emit('show', { title: this.notice.text, tone: this.notice.tone });
        if (phase === 'lost') return banner.commands.emit('show', { title: ctx.lostReason ?? t.link.lost, tone: 'danger' });
        if (!view) return banner.commands.emit('hide');
        if (phase === 'reveal' && view.result) {
            const result = view.result;
            const key = `${view.code}:${view.round}`;
            const mine = result.gains[view.you] ?? 0;
            if (result.end === 'hintTimeout') banner.commands.emit('show', { title: t.reveal.hintTimeout, tone: 'warning' });
            else {
                const leaderName = view.players.find((p) => p.leader)?.name ?? '';
                const leaderGain = result.gains[view.players.find((p) => p.leader)?.id ?? ''] ?? 0;
                banner.commands.emit('show', {
                    title: isLeader(view) ? t.reveal.leaderGain(leaderName, leaderGain) : t.reveal.gain(mine),
                    subtitle: isLeader(view) ? undefined : t.reveal.leaderGain(leaderName, leaderGain),
                    tone: mine > 0 || (isLeader(view) && leaderGain > 0) ? 'success' : 'warning',
                });
            }
            if (this.revealedKey !== key) {
                this.revealedKey = key;
                this.notify('revealed', { gain: isLeader(view) ? (result.gains[view.players.find((p) => p.leader)?.id ?? ''] ?? 0) : mine });
            }
            return;
        }
        if (phase === 'final' && view.standings) {
            const winners = view.standings.filter((s) => s.rank === 1).map((s) => s.name);
            banner.commands.emit('show', { title: winners.length === 1 ? t.final.winner(winners) : t.final.shared(winners), tone: 'success' });
            if (this.revealedKey !== `${view.code}:final`) {
                this.revealedKey = `${view.code}:final`;
                this.notify('gameOver', { winners });
            }
            return;
        }
        banner.commands.emit('hide');
    }

    /** The countdown: the server sends the time left; it is shown from the moment the view arrived. */
    private tickTimer(): void {
        const view = this.ctx?.view;
        if (!view || view.remaining === null) return;
        const left = view.remaining - (Date.now() - this.receivedAt);
        this.parts.timer.commands.emit('setText', clock(left));
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        this.lastLayout = size;
        this.parts.backdrop.commands.emit('setSize', { width: size.width, height: size.height });
        if (isWide(size)) return this.arrange(fitFrame(size, WIDE_FRAME), WIDE, true);
        this.arrange(fitFrame(size, FRAME), TALL, false);
    }

    private arrange({ place, center }: FramePlacer, at: Spots, wide: boolean): void {
        const p = this.parts;
        const entry = this.formMode === 'entry';
        place(p.round, at.cx - 175, at.headY);
        place(p.timer, at.cx + 65, at.headY);
        center(p.hint1, at.cx, at.hint1Y);
        center(p.hint2, at.cx, at.hint2Y);
        center(p.form, at.cx, entry ? at.entryY : at.hint1Y);
        center(p.grid, at.cx, at.gridY);
        center(p.status, at.cx, at.statusY);
        place(p.banner, at.cx, at.bannerY);
        center(p.actions, at.cx, at.actionsY);
        place(p.link, at.cx, at.linkY);
        const count = this.shown || p.players.length;
        p.players.forEach((plate, i) => {
            if (wide) {
                plate.configure({ width: 230, height: 42, fontScale: 0.42 });
                place(plate, 880, 130 + i * 52);
            } else if (this.listMode) {
                plate.configure({ width: 300, height: 40, fontScale: 0.45 });
                place(plate, at.cx - 150, 150 + i * 50);
            } else {
                plate.configure({ width: 62, height: 30, fontScale: 0.38 });
                place(plate, at.cx - (count * 64 - 2) / 2 + i * 64, at.playersY);
            }
        });
    }
}

interface Spots {
    cx: number;
    headY: number;
    hint1Y: number;
    hint2Y: number;
    entryY: number;
    gridY: number;
    statusY: number;
    playersY: number;
    bannerY: number;
    actionsY: number;
    linkY: number;
}

/** Phone: round and timer on top, two hints, the 3 × 2 table, the status, the players, the main button. */
const TALL: Spots = { cx: 200, headY: 8, hint1Y: 52, hint2Y: 98, entryY: 200, gridY: 160, statusY: 476, playersY: 510, bannerY: 592, actionsY: 636, linkY: 30 };

/** Wide: the table in the middle, the players and the scores in a column beside it. */
const WIDE: Spots = { cx: 420, headY: 16, hint1Y: 62, hint2Y: 106, entryY: 200, gridY: 160, statusY: 492, playersY: 0, bannerY: 570, actionsY: 618, linkY: 30 };
