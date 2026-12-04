import { ActionBar, AssociationGrid, Backdrop, Banner, ConnectionStatus, Lobby, PlayerSeat, ScoreBoard, TextFields, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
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

/**
 * Creates the components of „Съзвучия“ and its (client) logic, and names the pack roles:
 * the indigo background and the 12 illustrations of the `associations` pack.
 * Seats and the score table depend on who plays, so the game asks for them when the players are known.
 */
export class AssociationsFactory extends GameFactory<AssociationsConfig, AssociationsComponents, AssociationsLogic> {
    protected readonly assetRoles = ['background', ...CARDS.map(cardRole)];

    createLogic(): AssociationsLogic {
        return new AssociationsLogic();
    }

    createComponents(): AssociationsComponents {
        const t = this.config.texts;
        return {
            backdrop: this.create(Backdrop, { texts: { title: t.title, subtitle: t.subtitle }, textY: 0.115, textAlpha: 0.9, assets: { background: { texture: this.asset('background') } } }),
            status: this.create(ConnectionStatus, { texts: t.connection, kind: '' }),
            name: this.create(TextFields, { width: 340, fields: [{ label: t.name.label, placeholder: t.name.placeholder, maxLength: DEFAULT_RULES.nameMax }] }),
            lobby: this.create(Lobby, {
                width: 360,
                height: 420,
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
            }),
            clue1: this.plate(344, 38, 0.5, 'left'),
            clue2: this.plate(344, 38, 0.5, 'left'),
            grid: this.create(AssociationGrid, {
                cardWidth: 108,
                assets: { cards: Object.fromEntries(CARDS.map((c) => [c, this.asset(cardRole(c))])) },
            }),
            banner: this.create(Banner, { width: 340, height: 76 }),
            actions: this.create(ActionBar, {
                maxWidth: 360,
                buttonHeight: 50,
                fontSize: 17,
                actions: [
                    { id: 'JOIN', label: t.actions.join },
                    { id: 'START', label: t.actions.start },
                    { id: 'BOT', label: t.actions.bot, variant: 'secondary' },
                    { id: 'INVITE', label: t.actions.invite, variant: 'secondary' },
                    { id: 'CONFIRM', label: t.actions.confirm, icon: 'check' },
                    { id: 'LEAVE', label: t.actions.leave, variant: 'danger' },
                ],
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
        });
    }

    /** The table of points per round, one column per player. */
    createScore(names: string[]): ScoreBoard {
        const t = this.config.texts.score;
        return this.create(ScoreBoard, { players: names, width: 344, visibleRounds: Math.min(6, Math.max(3, names.length)), texts: { title: t.title, total: t.total } });
    }

    private plate(width: number, height: number, fontScale: number, align: 'left' | 'center' = 'center'): TextPlate {
        return this.create(TextPlate, { width, height, fontScale, align, texts: { text: '' }, assets: { background: null, icon: null } });
    }
}
