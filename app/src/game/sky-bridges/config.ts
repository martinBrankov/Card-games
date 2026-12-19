import type { VoxelPalette } from '../../components';
import { BASALT, BEACON, CRYSTAL, LEAVES, LOG, MOSS, PLANK, SOIL, STONE } from './types';

/** Texts of „Небесни мостове“ (`{name}` is filled in by the game). */
export interface SkyBridgesTexts {
    dig: string;
    place: string;
    again: string;
    unavailable: string;
    notices: {
        start: string;
        crystal: string;
        empty: string;
        need: string;
        lit: string;
        sunset: string;
        fell: string;
    };
    won: string;
    lost: string;
    lines: { crystals: string; time: string; placed: string };
}

export interface SkyBridgesConfig {
    assetPack: string;
    texts: SkyBridgesTexts;
}

export const DEFAULT_CONFIG: SkyBridgesConfig = {
    assetPack: 'gold',
    texts: {
        dig: 'Копай',
        place: 'Сложи',
        again: 'Нова игра',
        unavailable: '3D картината не тръгна на това устройство (нужен е WebGL).',
        notices: {
            start: 'Събери {goal} кристала и запали фара на последния остров преди залез',
            crystal: 'Кристал! {crystals} от {goal}',
            empty: 'Нямаш блокове. Копай пръст или камък.',
            need: 'Фарът иска {goal} кристала. Липсват още {missing}.',
            lit: 'Фарът свети!',
            sunset: 'Слънцето залезе.',
            fell: 'Падна в облаците. Продължаваш от последното място.',
        },
        won: 'Фарът свети!',
        lost: 'Слънцето залезе',
        lines: { crystals: 'Кристали: {crystals} от {goal}', time: 'Време: {time}', placed: 'Блокове в мостовете: {placed}' },
    },
};

/** Atlas tiles (4 × 4 grid of the pack's picture `skyBridgesBlocks`). */
export const TILES = {
    mossTop: 0,
    mossSide: 1,
    soil: 2,
    stone: 3,
    bark: 4,
    rings: 5,
    leaves: 6,
    crystal: 7,
    plank: 8,
    beaconSide: 9,
    beaconTop: 10,
    basalt: 11,
} as const;

const same = (tile: number, color: number) => ({ top: tile, side: tile, bottom: tile, color });

/** The look of every block id. */
export const PALETTE: VoxelPalette = {
    columns: 4,
    rows: 4,
    blocks: {
        [MOSS]: { top: TILES.mossTop, side: TILES.mossSide, bottom: TILES.soil, color: 0x6dbb4a },
        [SOIL]: same(TILES.soil, 0x8a5a33),
        [STONE]: same(TILES.stone, 0x8a8f98),
        [LOG]: { top: TILES.rings, side: TILES.bark, bottom: TILES.rings, color: 0x7a5230 },
        [LEAVES]: same(TILES.leaves, 0x3f9a45),
        [CRYSTAL]: same(TILES.crystal, 0x5fd8e8),
        [PLANK]: same(TILES.plank, 0xc79552),
        [BEACON]: { top: TILES.beaconTop, side: TILES.beaconSide, bottom: TILES.basalt, color: 0xffd34d },
        [BASALT]: same(TILES.basalt, 0x3b3f4a),
    },
};
