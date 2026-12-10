import { ActionBar, AssociationGrid, Backdrop, Banner, ConnectionStatus, Lobby, PlayerSeat, ScoreBoard, TextFields, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GLASS_ROLES, glassButton, pictureButton, pictureField, picturePlate, type GlassPictures, type Slice } from '../skins/pictureLooks';
import { AssociationsLogic } from './AssociationsLogic';
import type { AssociationsConfig } from './config';
import { CARDS, DEFAULT_RULES, cardRole } from './rules';
import type { PlayerView } from './server/protocol';

/** Everything „Съзвучия“ can show (each screen puts only some of them on the scene). */
export interface AssociationsComponents {
    backdrop: Backdrop;
    status: ConnectionStatus;
    /** Outside a room: the player's name, the rooms, create / join. */
    name: TextFields;
    lobby: Lobby;
    /** In the room: its name and code, the invite, what we wait for. */
    roomPlate: TextPlate;
    invitePlate: TextPlate;
    hint: TextPlate;
    /** Round, leader and the shared timer. */
    roundPlate: TextPlate;
    timerPlate: TextPlate;
    /** The leader types the two clues here… */
    clueFields: TextFields;
    /** …everyone else reads them here. */
    clue1: TextPlate;
    clue2: TextPlate;
    grid: AssociationGrid;
    banner: Banner;
    actions: ActionBar;
}

export const ACTION_IDS = ['JOIN', 'START', 'BOT', 'INVITE', 'CONFIRM', 'LEAVE'] as const;
export type ActionId = (typeof ACTION_IDS)[number];

/** The pictures of the GPT design beyond the cards; a pack without them is drawn in the theme colours. */
const LOOK_ROLES = ['panel', 'field', 'plate', 'button', 'buttonDark', 'buttonDanger', 'cardChosen', 'cardCorrect', 'token', 'tokenRight', 'avatarDisc', ...Object.values(GLASS_ROLES)];
/** 9-slice edges in points (files @2x): pills with a rim (buttons, plate, field) and the panel with vines in its corners. */
const BUTTON_SLICE: Slice = [40, 28, 40, 28];
const PLATE_SLICE: Slice = [30, 20, 30, 20];
const FIELD_SLICE: Slice = [24, 16, 24, 16];
const PANEL_SLICE: Slice = [90, 90, 90, 90];
/** The panel's corners with their vines are drawn at this scale (at 1 they took a third of the lobby). */
const PANEL_SCALE = 0.7;
/** Text colours on the pictures: light on indigo / rose, dark on amber. */
const LIGHT = 0xf6f1e7;
const MUTED = 0xb8b2d8;
const ON_AMBER = 0x241a05;
const GLASS_KEYS = Object.keys(GLASS_ROLES) as (keyof typeof GLASS_ROLES)[];
/** On the glass buttons (AT-62): the main one's warm gold, a leaving one's rose, a faint one's lilac. */
const ON_GLASS = { main: 0xffdc8a, danger: 0xf4a8a0, muted: 0xa8a2c8 };
/** Which button picture each action wears. */
const ACTION_LOOK: Record<ActionId, 'button' | 'buttonDark' | 'buttonDanger'> = { JOIN: 'button', START: 'button', BOT: 'buttonDark', INVITE: 'buttonDark', CONFIRM: 'button', LEAVE: 'buttonDanger' };

/**
 * Creates the components of „Съзвучия“ and its (client) logic, and names the pack roles:
 * the indigo background and the 12 illustrations of the `associations` pack.
 * Seats and the score table depend on who plays, so the game asks for them when the players are known.
 */
export class AssociationsFactory extends GameFactory<AssociationsConfig, AssociationsComponents, AssociationsLogic> {
    protected readonly assetRoles = ['background', ...CARDS.map(cardRole)];
    protected readonly optionalAssetRoles = LOOK_ROLES;

    createLogic(): AssociationsLogic {
        return new AssociationsLogic();
    }

    createComponents(): AssociationsComponents {
        const t = this.config.texts;
        return {
            backdrop: this.create(Backdrop, { texts: { title: t.title, subtitle: t.subtitle }, textY: 0.115, textAlpha: 0.9, assets: { background: { texture: this.asset('background') } } }),
            status: this.create(ConnectionStatus, { texts: t.connection, kind: '' }),
            name: this.create(TextFields, { width: 340, fields: [{ label: t.name.label, placeholder: t.name.placeholder, maxLength: DEFAULT_RULES.nameMax }], assets: { field: this.field() } }),
            lobby: this.create(Lobby, {
                width: 360,
                height: 420,
                assets: {
                    panel: this.hasRole('panel') ? picturePlate(this.asset('panel'), PANEL_SLICE, { scale: PANEL_SCALE }) : null,
                    button: this.button('button'),
                    buttonDark: this.button('buttonDark'),
                    field: this.field(),
                    row: this.plateLook(),
                },
                games: [{ value: 'associations', label: t.lobby.game }],
                texts: {
                    title: t.lobby.title,
                    create: t.lobby.create,
                    join: t.lobby.join,
                    full: t.lobby.full,
                    codePlaceholder: t.lobby.code,
                    empty: t.lobby.empty,
                    createTitle: t.lobby.createTitle,
                    namePlaceholder: t.lobby.roomName,
                    cancel: t.lobby.cancel,
                    confirm: t.lobby.confirm,
                },
            }),
            roomPlate: this.plate(360, 40, 0.46),
            invitePlate: this.plate(360, 30, 0.48),
            hint: this.plate(360, 30, 0.48),
            roundPlate: this.plate(272, 32, 0.5),
            timerPlate: this.plate(100, 34, 0.6),
            clueFields: this.create(TextFields, {
                width: 344,
                fieldHeight: 40,
                gap: 6,
                fields: [1, 2].map((n) => ({ label: t.clueField(n), placeholder: t.cluePlaceholder, maxLength: DEFAULT_RULES.clueMax })),
                assets: { field: this.field() },
            }),
            clue1: this.plate(344, 38, 0.5, 'left'),
            clue2: this.plate(344, 38, 0.5, 'left'),
            grid: this.create(AssociationGrid, {
                cardWidth: 108,
                assets: {
                    cards: Object.fromEntries(CARDS.map((c) => [c, this.asset(cardRole(c))])),
                    chosen: this.picture('cardChosen'),
                    correct: this.picture('cardCorrect'),
                    token: this.picture('token'),
                    tokenRight: this.picture('tokenRight'),
                },
            }),
            banner: this.create(Banner, { width: 340, height: 76, ...this.bannerLooks() }),
            actions: this.create(ActionBar, {
                maxWidth: 360,
                buttonHeight: 50,
                fontSize: 17,
                actions: [
                    { id: 'JOIN', label: t.actions.join },
                    { id: 'START', label: t.actions.start },
                    { id: 'BOT', label: t.actions.bot, variant: 'secondary' as const },
                    { id: 'INVITE', label: t.actions.invite, variant: 'secondary' as const },
                    { id: 'CONFIRM', label: t.actions.confirm, icon: 'check' },
                    { id: 'LEAVE', label: t.actions.leave, variant: 'danger' as const },
                ].map((action) => ({ ...action, assets: this.button(ACTION_LOOK[action.id as ActionId]) ?? {} })),
                visible: [],
            }),
        };
    }

    /** One seat per player: initials, name, score, online dot. */
    createSeat(player: PlayerView): PlayerSeat {
        return this.create(PlayerSeat, {
            texts: { name: player.name, status: '' },
            avatarSize: 46,
            score: player.score,
            online: player.connected,
            formatScore: this.config.texts.points,
            assets: { avatarDisc: this.picture('avatarDisc') },
        });
    }

    /** The table of points per round, one column per player. */
    createScore(names: string[]): ScoreBoard {
        const t = this.config.texts.score;
        return this.create(ScoreBoard, { players: names, width: 344, visibleRounds: Math.min(6, Math.max(3, names.length)), texts: { title: t.title, total: t.total } });
    }

    private plate(width: number, height: number, fontScale: number, align: 'left' | 'center' = 'center'): TextPlate {
        return this.create(TextPlate, { width, height, fontScale, align, texts: { text: '' }, assets: { background: this.plateLook(), icon: null } });
    }

    /** Asset name of an optional picture of the design, or null when the pack lacks it. */
    private picture(role: string): string | null {
        return this.hasRole(role) ? this.asset(role) : null;
    }

    /** The plate picture (plates, room rows, the banner; `tint` colours it), or null = drawn. */
    private plateLook(tint?: number) {
        return this.hasRole('plate') ? picturePlate(this.asset('plate'), PLATE_SLICE, { tint }) : null;
    }

    /**
     * A button: glass (AT-62) – the main one (amber before) the selected glass with gold text, the others the plain
     * glass, leaving with rose text; without the glass, the pack's picture (amber / indigo / rose); null = the theme's button.
     */
    private button(role: 'button' | 'buttonDark' | 'buttonDanger') {
        if (GLASS_KEYS.every((k) => this.hasRole(GLASS_ROLES[k]))) {
            const pictures = Object.fromEntries(GLASS_KEYS.map((k) => [k, this.asset(GLASS_ROLES[k])])) as GlassPictures;
            return glassButton(pictures, role === 'button', role === 'button' ? ON_GLASS.main : role === 'buttonDanger' ? ON_GLASS.danger : LIGHT, ON_GLASS.muted, LIGHT);
        }
        return this.hasRole(role) ? pictureButton(this.asset(role), BUTTON_SLICE, role === 'button' ? ON_AMBER : LIGHT, LIGHT) : null;
    }

    /** The text-field picture in every state, or null = the theme's box. */
    private field() {
        return this.hasRole('field') ? pictureField(this.asset('field'), FIELD_SLICE, LIGHT, MUTED) : null;
    }

    /** The banner on the plate picture, tinted per tone; {} = the theme's banner. */
    private bannerLooks() {
        const plate = this.plateLook();
        if (!plate) return {};
        return { assets: { info: plate, warning: this.plateLook(0xffe2b0)!, success: this.plateLook(0xbff0d0)!, danger: this.plateLook(0xffb8b8)! }, textColor: LIGHT };
    }
}
