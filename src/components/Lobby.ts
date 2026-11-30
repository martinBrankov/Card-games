import { Container, Graphics, Text } from 'pixi.js';
import type { Core } from '../core/Core';
import type { Stage } from '../stage/Stage';
import type { Room } from '../net/protocol';
import { ScrollContainer } from './ScrollContainer';
import { TextButton } from './button/TextButton';
import { TextInput } from './input/TextInput';
import type { VirtualKeyboard } from './input/VirtualKeyboard';
import { Spinner } from './Progress';
import { Modal } from './Modal';
import { Dropdown } from './Dropdown';
import { Toaster } from './Toast';
import { theme } from './theme';
import { ease, tween } from '../utils/tween';

export type { Room };

export interface LobbyOptions {
    core: Core;
    stage: Stage;
    keyboard?: VirtualKeyboard;
    width: number;
    height: number;
    /** Game names for the "create room" dialog. */
    games?: { value: string; label: string }[];
    /** Joined a room (from the list, by code or after creating one). */
    onJoin?: (room: Room) => void;
}

const DEFAULT_GAMES = [
    { value: 'belot', label: 'Белот' },
    { value: 'santase', label: 'Сантасе' },
    { value: 'poker', label: 'Покер' },
    { value: 'blackjack', label: 'Блекджек' },
];

const HEADER_H = 56;
const FOOTER_H = 68;
const ROW_H = 68;
const PAD = 12;

/**
 * Room list with "join", "create room" dialog and join-by-code.
 * Talks to the server through Core: lobby:list, room:create, room:join, push lobby:update.
 */
export class Lobby extends Container {
    onJoin?: (room: Room) => void;

    private readonly core: Core;
    private readonly stage: Stage;
    private readonly keyboard?: VirtualKeyboard;
    private readonly games: { value: string; label: string }[];
    private readonly toaster: Toaster;
    private w: number;
    private h: number;

    private readonly bg = new Graphics();
    private readonly title: Text;
    private readonly refreshBtn: TextButton;
    private readonly createBtn: TextButton;
    private readonly list: ScrollContainer;
    private readonly spinner = new Spinner({ size: 36 });
    private readonly emptyText: Text;
    private readonly codeInput: TextInput;
    private readonly joinBtn: TextButton;
    private rooms: Room[] = [];
    private loading = false;
    private readonly unsubscribe: () => void;

    constructor(options: LobbyOptions) {
        super({ label: 'Lobby' });
        this.core = options.core;
        this.stage = options.stage;
        this.keyboard = options.keyboard;
        this.games = options.games ?? DEFAULT_GAMES;
        this.onJoin = options.onJoin;
        this.w = options.width;
        this.h = options.height;
        this.toaster = new Toaster(this.stage);

        this.title = new Text({ text: 'Стаи', style: { fontFamily: theme.font, fontSize: 22, fontWeight: '700', fill: theme.text } });
        this.refreshBtn = new TextButton({ text: '↻', width: 44, height: 40, variant: 'secondary', active: false, onPress: () => void this.refresh() });
        this.createBtn = new TextButton({ text: '+ Нова', height: 40, minWidth: 90, fontSize: 16, onPress: () => void this.createRoom() });
        this.list = new ScrollContainer({ width: this.w, height: 100 });
        this.emptyText = new Text({ text: 'Няма стаи', style: { fontFamily: theme.font, fontSize: 15, fill: theme.muted } });
        this.emptyText.anchor.set(0.5);
        this.codeInput = new TextInput({ keyboard: this.keyboard, charset: 'digits', maxLength: 6, placeholder: 'Код на стая', width: 160, onSubmit: () => void this.joinByCode() });
        this.joinBtn = new TextButton({ text: 'Влез', height: 48, minWidth: 90, variant: 'secondary', onPress: () => void this.joinByCode() });
        this.codeInput.focusGroup = [this.joinBtn];
        this.joinBtn.label = 'LobbyJoinByCode';
        this.createBtn.label = 'LobbyCreate';
        this.refreshBtn.label = 'LobbyRefresh';
        this.codeInput.label = 'LobbyCode';

        this.addChild(this.bg, this.title, this.refreshBtn, this.createBtn, this.list, this.spinner, this.emptyText, this.codeInput, this.joinBtn);
        this.layoutParts();

        this.unsubscribe = this.core.subscribe('lobby:update', () => void this.refresh(true));
        void this.refresh();
    }

    get layoutWidth(): number {
        return this.w;
    }

    get layoutHeight(): number {
        return this.h;
    }

    setSize(width: number, height: number): void {
        this.w = width;
        this.h = height;
        this.layoutParts();
        this.renderRooms(false);
    }

    /** Reload the list from the server. `quiet` = no spinner. */
    async refresh(quiet = false): Promise<void> {
        if (this.loading) return;
        this.loading = true;
        if (!quiet) {
            this.spinner.visible = true;
            this.emptyText.visible = false;
            this.list.content.alpha = 0.4;
        }
        try {
            this.rooms = await this.core.request<Room[]>('lobby:list');
            this.renderRooms(!quiet);
        } catch (err) {
            this.toaster.show(`Неуспешно зареждане: ${(err as Error).message}`, { type: 'error' });
        } finally {
            this.loading = false;
            this.spinner.visible = false;
            this.list.content.alpha = 1;
        }
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.unsubscribe();
        this.toaster.destroy();
        super.destroy(options);
    }

    // ---------------------------------------------------------------- actions

    private async join(code: string): Promise<void> {
        try {
            const room = await this.core.request<Room>('room:join', { code });
            this.toaster.show(`Влезе в „${room.name}“`, { type: 'success' });
            this.onJoin?.(room);
        } catch (err) {
            this.toaster.show((err as Error).message, { type: 'error' });
        }
    }

    private async joinByCode(): Promise<void> {
        const code = this.codeInput.value;
        if (code.length !== 6) {
            this.toaster.show('Кодът е 6 цифри', { type: 'warning' });
            return;
        }
        this.codeInput.blur();
        await this.join(code);
        this.codeInput.value = '';
    }

    private async createRoom(): Promise<void> {
        const content = new Container();
        const name = new TextInput({ keyboard: this.keyboard, width: 260, placeholder: 'Име на стаята', maxLength: 24 });
        const game = new Dropdown({ items: this.games, value: this.games[0]?.value, width: 260, overlay: this.stage.overlay });
        game.y = 60;
        content.addChild(name, game);
        Object.assign(content, { layoutHeight: 108 });

        const ok = await Modal.open(this.stage, {
            title: 'Нова стая',
            content,
            width: Math.min(300, this.stage.width - 24),
            position: 'top',
            buttons: [
                { label: 'Отказ', value: false, secondary: true },
                { label: 'Създай', value: true },
            ],
        });
        const roomName = name.value.trim();
        const gameValue = game.value ?? this.games[0]?.value;
        name.blur();
        if (!ok) return;
        try {
            const room = await this.core.request<Room>('room:create', { name: roomName, game: gameValue });
            this.toaster.show(`Стая „${room.name}“ · код ${room.code}`, { type: 'success', duration: 4000 });
            this.onJoin?.(room);
        } catch (err) {
            this.toaster.show((err as Error).message, { type: 'error' });
        }
    }

    // ---------------------------------------------------------------- drawing

    private renderRooms(animate: boolean): void {
        for (const c of this.list.content.removeChildren()) c.destroy({ children: true });
        this.emptyText.visible = this.rooms.length === 0 && !this.loading;
        const rowW = this.w - PAD * 2;

        this.rooms.forEach((room, i) => {
            const row = new Container({ label: `Room:${room.code}` });
            row.position.set(PAD, i * ROW_H + 4);
            const full = room.players >= room.maxPlayers;
            row.addChild(new Graphics().roundRect(0, 0, rowW, ROW_H - 8, 12).fill(theme.panelHover));

            const name = new Text({ text: room.name, style: { fontFamily: theme.font, fontSize: 16, fontWeight: '600', fill: theme.text } });
            name.position.set(14, 10);
            const gameLabel = this.games.find((g) => g.value === room.game)?.label ?? room.game;
            const meta = new Text({
                text: `${gameLabel} · ${room.players}/${room.maxPlayers} · #${room.code}`,
                style: { fontFamily: theme.font, fontSize: 13, fill: full ? theme.error : theme.muted },
            });
            meta.position.set(14, 34);
            const btn = new TextButton({ text: full ? 'Пълна' : 'Влез', height: 38, minWidth: 76, fontSize: 15, disabled: full, onPress: () => void this.join(room.code) });
            btn.position.set(rowW - btn.buttonWidth - 10, (ROW_H - 8 - 38) / 2);
            const maxName = rowW - btn.buttonWidth - 34;
            while (name.width > maxName && name.text.length > 2) name.text = name.text.slice(0, -2) + '…';
            row.addChild(name, meta, btn);
            this.list.content.addChild(row);

            if (animate) {
                row.alpha = 0;
                tween(row, { alpha: 1 }, 200, ease.outQuad).done;
                row.x = PAD + 12;
                tween(row, { x: PAD }, 220 + i * 30, ease.outQuad);
            }
        });
        this.list.refresh();
    }

    private layoutParts(): void {
        const listH = this.h - HEADER_H - FOOTER_H;
        this.bg
            .clear()
            .roundRect(0, 0, this.w, this.h, 16)
            .fill(theme.panel)
            .stroke({ width: 1.5, color: theme.border, alignment: 1 })
            .rect(0, HEADER_H - 1, this.w, 1)
            .fill(theme.border)
            .rect(0, this.h - FOOTER_H, this.w, 1)
            .fill(theme.border);
        this.title.position.set(PAD + 4, (HEADER_H - this.title.height) / 2);
        this.createBtn.position.set(this.w - PAD - this.createBtn.buttonWidth, (HEADER_H - 40) / 2);
        this.refreshBtn.position.set(this.createBtn.x - 8 - 44, (HEADER_H - 40) / 2);
        this.list.y = HEADER_H;
        this.list.setSize(this.w, listH);
        this.spinner.position.set(this.w / 2, HEADER_H + listH / 2);
        this.emptyText.position.set(this.w / 2, HEADER_H + listH / 2);
        const fy = this.h - FOOTER_H + (FOOTER_H - 48) / 2;
        const inputW = this.w - PAD * 3 - this.joinBtn.buttonWidth;
        this.codeInput.setSize(inputW);
        this.codeInput.position.set(PAD, fy);
        this.joinBtn.position.set(this.w - PAD - this.joinBtn.buttonWidth, fy);
    }
}
