import { Container, Graphics, Rectangle, Sprite } from 'pixi.js';
import { Button, Dropdown, Label, Panel, ScrollView, Spinner, TextInput, ease, keepsFocus, tween, type ButtonAssets, type DeepPartial, type Settings, type SkinAsset, type StateLook, type TextInputLook } from '../elements';
import { popupBlur } from './base/popupBlur';
import { Component, type ComponentContext } from './base/Component';

/** A room as the lobby shows it. */
export interface LobbyRoom {
    code: string;
    name: string;
    game: string;
    players: number;
    maxPlayers: number;
}

export interface LobbyConfig {
    width: number;
    height: number;
    games: { value: string; label: string }[];
    texts: {
        title: string;
        create: string;
        join: string;
        full: string;
        codePlaceholder: string;
        empty: string;
        createTitle: string;
        namePlaceholder: string;
        cancel: string;
        confirm: string;
        /** A code of the wrong length (`{n}` = its length). */
        codeLength: string;
    };
    /** Pictures for the lobby's parts (a game with its own world); each null = the theme's drawn look. */
    assets: {
        /** The lobby itself and the „new room“ dialog (9-slice). */
        panel: SkinAsset | null;
        /** Main buttons: „Нова стая“, „Създай“, „Влез“ in a room row. */
        button: DeepPartial<ButtonAssets> | null;
        /** Second buttons: refresh, „Влез“ by code, „Отказ“. */
        buttonDark: DeepPartial<ButtonAssets> | null;
        /** The text fields: room code, room name. */
        field: DeepPartial<Record<TextInputLook, StateLook>> | null;
        /** A room in the list. */
        row: SkinAsset | null;
    };
}

export interface LobbyCommands {
    setRooms: LobbyRoom[];
    setLoading: boolean;
    setSize: { width: number; height: number };
}

export interface LobbyOutput {
    refresh: void;
    join: string;
    create: { name: string; game: string };
    /** Something to tell the user (e.g. invalid code). */
    notice: string;
}

const DEFAULTS: LobbyConfig = {
    width: 400,
    height: 600,
    // the games a new room can be for: the page that shows the lobby gives them (the component knows no games)
    games: [],
    texts: {
        title: 'Стаи',
        create: '+ Нова',
        join: 'Влез',
        full: 'Пълна',
        codePlaceholder: 'Код на стая',
        empty: 'Няма стаи',
        createTitle: 'Нова стая',
        namePlaceholder: 'Име на стаята',
        cancel: 'Отказ',
        confirm: 'Създай',
        codeLength: 'Кодът е {n} цифри',
    },
    assets: { panel: null, button: null, buttonDark: null, field: null, row: null },
};

const HEADER_H = 56;
const FOOTER_H = 68;
const ROW_H = 68;
const PAD = 12;
const CODE_LENGTH = 6;

/**
 * Room list with join, a "new room" form and join-by-code.
 * Network-agnostic: sends refresh / join / create, shows what arrives as setRooms / setLoading.
 */
export class Lobby extends Component<LobbyConfig, LobbyCommands, LobbyOutput> {
    private rooms: LobbyRoom[] = [];
    private loading = false;

    private readonly bg: Panel;
    private readonly title: Label;
    private readonly refreshButton: Button;
    private readonly createButton: Button;
    private readonly list: ScrollView;
    private readonly spinner: Spinner;
    private readonly emptyLabel: Label;
    private readonly codeInput: TextInput;
    private readonly joinButton: Button;
    private readonly lines = new Graphics();
    private readonly roomPanel = this.addChild(new Container());
    private form: Container | null = null;
    get controlsShade() {
        // The form stays on stage until its closing tween finishes.
        const form = this.form ?? this.getChildByLabel('LobbyForm');
        return form ? { color: 0x000000, alpha: 0.55 * form.alpha } : null;
    }

    constructor(settings?: Settings<LobbyConfig>, context?: ComponentContext) {
        super('Lobby', DEFAULTS, settings, context);
        const t = this.config.texts;
        const a = this.config.assets;
        this.bg = this.make(Panel, { background: a.panel });
        this.title = this.make(Label, { texts: { text: t.title }, size: 22, weight: '700', anchorY: 0.5 });
        this.refreshButton = this.make(Button, { icon: 'refresh', width: 44, height: 40, variant: 'secondary', active: false, assets: a.buttonDark ?? {} });
        this.createButton = this.make(Button, { texts: { label: t.create }, height: 40, minWidth: 90, fontSize: 16, assets: a.button ?? {} });
        this.list = this.make(ScrollView, {});
        this.spinner = this.make(Spinner, { size: 36, running: false });
        this.emptyLabel = this.make(Label, { texts: { text: t.empty }, size: 15, color: this.context.theme.muted, anchorX: 0.5, anchorY: 0.5 });
        this.codeInput = this.make(TextInput, { id: `${this.id}-code`, charset: 'digits', maxLength: CODE_LENGTH, texts: { placeholder: t.codePlaceholder }, assets: a.field ?? {} });
        this.joinButton = this.make(Button, { texts: { label: t.join }, height: 48, minWidth: 90, variant: 'secondary', assets: a.buttonDark ?? {} });
        keepsFocus(this.joinButton);
        this.roomPanel.addChild(this.bg, this.lines, this.title, this.refreshButton, this.createButton, this.list, this.spinner, this.emptyLabel, this.codeInput, this.joinButton);

        this.wireControls();
        this.registerCommands();
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    private wireControls(): void {
        this.listen(this.refreshButton.output.on('press'), () => this.notify('refresh'));
        this.listen(this.createButton.output.on('press'), () => this.openForm());
        this.listen(this.joinButton.output.on('press'), () => this.joinByCode());
        this.listen(this.codeInput.output.on('submit'), () => this.joinByCode());
    }

    private registerCommands(): void {
        this.onCommand('setRooms', (rooms) => {
            this.rooms = rooms;
            this.renderRooms(true);
        });
        this.onCommand('setLoading', (v) => this.setLoading(v));
        this.onCommand('setSize', (size) => this.configure(size));
    }

    private joinByCode(): void {
        const code = this.codeInput.text;
        if (code.length !== CODE_LENGTH) {
            this.notify('notice', this.config.texts.codeLength.replace('{n}', String(CODE_LENGTH)));
            return;
        }
        this.tell(this.codeInput, 'blur');
        this.tell(this.codeInput, 'setValue', '');
        this.notify('join', code);
    }

    private setLoading(loading: boolean): void {
        this.loading = loading;
        this.tell(this.spinner, loading ? 'start' : 'stop');
        this.list.content.alpha = loading ? 0.4 : 1;
        this.emptyLabel.visible = !loading && this.rooms.length === 0;
    }

    // ---------------------------------------------------------------- layout

    protected render(): void {
        const { width, height } = this.config;
        const listH = height - HEADER_H - FOOTER_H;
        this.tell(this.bg, 'setSize', { width, height });
        const lineColor = this.context.theme.border;
        // over a framed picture the lines stay inside its frame
        const inset = this.config.assets.panel ? PAD + 6 : 0;
        this.lines.clear().rect(inset, HEADER_H - 1, width - inset * 2, 1).fill(lineColor).rect(inset, height - FOOTER_H, width - inset * 2, 1).fill(lineColor);

        this.title.position.set(PAD + 4, HEADER_H / 2);
        this.createButton.position.set(width - PAD - this.createButton.buttonWidth, (HEADER_H - 40) / 2);
        this.refreshButton.position.set(this.createButton.x - 8 - 44, (HEADER_H - 40) / 2);

        this.list.y = HEADER_H;
        this.tell(this.list, 'setSize', { width, height: listH });
        this.spinner.position.set(width / 2, HEADER_H + listH / 2);
        this.emptyLabel.position.set(width / 2, HEADER_H + listH / 2);

        const fy = height - FOOTER_H + (FOOTER_H - 48) / 2;
        this.codeInput.configure({ width: width - PAD * 3 - this.joinButton.buttonWidth });
        this.codeInput.position.set(PAD, fy);
        this.joinButton.position.set(width - PAD - this.joinButton.buttonWidth, fy);
        this.renderRooms(false);
        if (this.form) this.openForm();
    }

    private renderRooms(animate: boolean): void {
        for (const c of this.list.content.removeChildren()) c.destroy({ children: true });
        this.emptyLabel.visible = this.rooms.length === 0 && !this.loading;
        this.rooms.forEach((room, i) => {
            const row = this.roomRow(room, i);
            this.list.content.addChild(row);
            if (animate) {
                row.alpha = 0;
                row.x = PAD + 12;
                tween<Container>(row, { alpha: 1, x: PAD }, 220 + i * 30, ease.outQuad);
            }
        });
        this.tell(this.list, 'refresh');
    }

    private roomRow(room: LobbyRoom, index: number): Container {
        const theme = this.context.theme;
        const t = this.config.texts;
        const rowW = this.config.width - PAD * 2;
        const full = room.players >= room.maxPlayers;
        const row = new Container({ label: `Room:${room.code}` });
        row.position.set(PAD, index * ROW_H + 4);

        const a = this.config.assets;
        const bg = this.make(Panel, { width: rowW, height: ROW_H - 8, background: a.row ?? { fill: theme.panelHover, radius: 12 } });
        const button = this.make(Button, { texts: { label: full ? t.full : t.join }, height: 38, minWidth: 76, fontSize: 15, disabled: full, assets: a.button ?? {} });
        button.position.set(rowW - button.buttonWidth - 10, (ROW_H - 8 - 38) / 2);
        this.listen(button.output.on('press'), () => this.notify('join', room.code));

        const gameLabel = this.config.games.find((g) => g.value === room.game)?.label ?? room.game;
        const name = this.make(Label, { texts: { text: room.name }, size: 16, weight: '600', maxWidth: rowW - button.buttonWidth - 34 });
        const meta = this.make(Label, { texts: { text: `${gameLabel} · ${room.players}/${room.maxPlayers} · #${room.code}` }, size: 13, color: full ? theme.error : theme.muted });
        name.position.set(14, 10);
        meta.position.set(14, 34);
        row.addChild(bg, name, meta, button);
        return row;
    }

    // ---------------------------------------------------------------- new room form

    /** Inline form over the lobby: name + game + cancel / create. */
    private openForm(): void {
        this.form?.destroy({ children: true });
        const t = this.config.texts;
        const theme = this.context.theme;
        const { width, height } = this.config;
        const w = Math.min(300, width - 24);
        const inner = w - 40;

        const form = new Container({ label: 'LobbyForm' });
        const dim = new Graphics().rect(0, 0, width, height).fill({ color: 0x000000, alpha: 0.55 });
        dim.eventMode = 'static';
        dim.hitArea = new Rectangle(0, 0, width, height);

        const box = new Container();
        const title = this.make(Label, { texts: { text: t.createTitle }, size: 20, weight: '700' });
        const a = this.config.assets;
        const name = this.make(TextInput, { id: `${this.id}-room-name`, width: inner, maxLength: 24, texts: { placeholder: t.namePlaceholder }, assets: a.field ?? {} });
        const game = this.make(Dropdown, { width: inner, items: this.config.games, value: this.config.games[0]?.value ?? null });
        const cancel = this.make(Button, { texts: { label: t.cancel }, width: (inner - 10) / 2, active: false, assets: a.buttonDark ?? {} });
        const confirm = this.make(Button, { texts: { label: t.confirm }, width: (inner - 10) / 2, assets: a.button ?? {} });
        title.position.set(20, 18);
        name.position.set(20, 58);
        game.position.set(20, 118);
        cancel.position.set(20, 182);
        confirm.position.set(20 + (inner - 10) / 2 + 10, 182);
        const boxH = 250;
        const panel = this.make(Panel, { width: w, height: boxH, dialog: 'smoke', blocksInput: true, background: a.panel ?? { fill: theme.panel, border: theme.borderHover, borderWidth: 1.5, radius: 16, shadow: true } });
        box.addChild(panel, title, name, game, cancel, confirm);
        if (this.context.dialogCrest) {
            const crest = box.addChild(new Sprite(this.context.dialogCrest));
            crest.eventMode = 'none';
            crest.anchor.set(0.5);
            crest.setSize(195, 48);
            crest.position.set(w / 2, -7);
        }
        box.position.set((width - w) / 2, 24);
        form.addChild(dim, box);
        popupBlur(this.roomPanel, true);
        this.addChild(form);
        this.form = form;

        this.listen(cancel.output.on('press'), () => this.closeForm());
        this.listen(confirm.output.on('press'), () => {
            this.notify('create', { name: name.text.trim(), game: game.selected ?? this.config.games[0]?.value ?? '' });
            this.closeForm();
        });
    }

    private closeForm(): void {
        const form = this.form;
        this.form = null;
        if (!form) return;
        tween<Container>(form, { alpha: 0 }, 140).done.then(() => {
            if (!form.destroyed) form.destroy({ children: true });
            if (!this.form) popupBlur(this.roomPanel, false);
        });
    }
}
