import { cardCode } from '@app/elements';
import { deckCards, type Buildable } from '@app/components';
import { ASSOCIATION_CARDS, GoldSkin, associationCardRole, cardFaceRole, faceRole, packAsset } from '@app/game';
import type { Injector } from '@app/core/di/Injector';
import { ContainerGameHost } from '@app/core/game/ContainerGameHost';
import { GOLD_BOARD_SAMPLE_ROLES, MAHJONG_SAMPLE_FACES, RUNE_SAMPLE_ROLES } from './components';
import type { GoldKit } from './types';

const CHESS_PIECES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];

/** Load the gold pack once: its pictures, card faces and theme, for the gold-skin samples. */
export async function loadGold(injector: Injector): Promise<GoldKit> {
    const host = new ContainerGameHost(injector);
    const deck = deckCards('full');
    await host.loadPack({ pack: 'gold', roles: [...GoldSkin.roles], optional: ['cardBack', ...deck.map(cardFaceRole), ...GOLD_BOARD_SAMPLE_ROLES] });
    // the chess pack's board and pieces, for the chess components' samples (aliases chess/<role>)
    await new ContainerGameHost(injector).loadPack({ pack: 'chess', roles: [], optional: ['chessBoard', 'title', ...CHESS_PIECES.map((p) => `piece${p[0].toUpperCase()}${p[1]}`)] }).catch((e) => console.warn('chess pack', e));
    await new ContainerGameHost(injector).loadPack({ pack: 'mahjong', roles: [], optional: ['tile', ...MAHJONG_SAMPLE_FACES.map(faceRole)] }).catch((e) => console.warn('mahjong pack', e));
    // „Съзвучия“ illustrations for the AssociationGrid samples (no theme change: a fresh host scope)
    await new ContainerGameHost(injector).loadPack({ pack: 'associations', roles: [], optional: ASSOCIATION_CARDS.map(associationCardRole) }).catch((e) => console.warn('associations pack', e));
    // „Руни“ faces and back for the PictureCard / PictureHand / PicturePile samples (aliases runes/<role>)
    await new ContainerGameHost(injector).loadPack({ pack: 'runes', roles: [], optional: ['cardBack', ...RUNE_SAMPLE_ROLES] }).catch((e) => console.warn('runes pack', e));
    await new ContainerGameHost(injector).loadPack({ pack: 'battleship', roles: [], optional: ['ocean', 'boardFrame', 'hit', 'miss', 'target', 'ship2', 'ship3', 'ship4', 'ship5'] }).catch((e) => console.warn('battleship pack', e));
    await new ContainerGameHost(injector).loadPack({ pack: 'tabla', roles: [], optional: ['tablaBoard', 'checkerWhite', 'checkerBlack', 'die1', 'die2', 'die3', 'die4', 'die5', 'die6'] }).catch((e) => console.warn('tabla pack', e));
    const asset = (role: string) => packAsset('gold', role);
    return {
        skin: new GoldSkin(asset),
        create: <T extends object>(type: Buildable<T>, settings?: object) => host.create(type as never, settings as never) as T,
        cards: { back: asset('cardBack'), faces: Object.fromEntries(deck.map((card) => [cardCode(card), asset(cardFaceRole(card))])), style: 'classic' },
    };
}
