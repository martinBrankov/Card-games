import type { FillGradient, Texture } from 'pixi.js';

const groups = [
    { ids: ['santase','bridge','358','hearts','spades'], light: '#158065', mid: '#08604f', dark: '#021c1a', dialog: [0x144a40, 0x062925, 0x06211e], panel: 0x052f2a },
    { ids: ['war','svara','rummy','macao','canasta','black-peter','runes'], light: '#87506b', mid: '#672c49', dark: '#240e20', dialog: [0x55243e, 0x311326, 0x260f20], panel: 0x381529 },
    { ids: ['klondike','spider','freecell','pyramid'], light: '#246f97', mid: '#15466d', dark: '#05172e', dialog: [0x164469, 0x082640, 0x061c33], panel: 0x092841 },
    { ids: ['holdem','omaha','poker','video-poker','caribbean-poker'], light: '#664d91', mid: '#413069', dark: '#160e2b', dialog: [0x3d2c61, 0x21163d, 0x190f31], panel: 0x281b44 },
    { ids: ['baccarat','blackjack','hi-lo'], light: '#9a4244', mid: '#6f232f', dark: '#260b18', dialog: [0x63212d, 0x39101f, 0x2b0d1a], panel: 0x411121 },
    // Board games (the lobby's „Настолни“): walnut for the classic strategy games, olive for the stone and line games,
    // terracotta for the race and dice games, steel for the word and guessing games. They take only the interface
    // (header, plates, menus, dialogs, portraits) and keep their own backgrounds (`ownBackground`).
    { ids: ['chess','dama','xiangqi','shogi','morris','halma'], ownBackground: true, light: '#8b6338', mid: '#5f3f22', dark: '#1f120a', dialog: [0x5a3d22, 0x332112, 0x28190d], panel: 0x3a2615 },
    { ids: ['go','reversi','gomoku','connect-four','tic-tac-toe','dots'], ownBackground: true, light: '#5f7f3d', mid: '#3f5a26', dark: '#141d0b', dialog: [0x3f5626, 0x223214, 0x1a270f], panel: 0x26361a },
    { ids: ['tabla','ludo','ladders','mancala','dominoes','estates'], ownBackground: true, light: '#a8683a', mid: '#7a4422', dark: '#2b150a', dialog: [0x744224, 0x432413, 0x341c0f], panel: 0x4a2a16 },
    { ids: ['bulls-cows','word-board','battleship'], ownBackground: true, light: '#5a7088', mid: '#384b61', dark: '#111a26', dialog: [0x364a60, 0x1e2b3a, 0x16212e], panel: 0x223142 },
];
export const groupFor = (id: string) => groups.find(g => g.ids.includes(id));
export type Palette = typeof groups[number];
/** The games of this palette keep their own background pictures under the theme (the board games). */
export const keepsBackground = (palette: Palette) => 'ownBackground' in palette && palette.ownBackground === true;

// Populated once on a play page, before any game elements are created.
export interface CardTheme {
    palette: Palette;
    felt: Texture;
    deck: Map<string, Texture>;
    portraits: Map<string, Texture>;
    title: HTMLCanvasElement;
    mark: Texture;
    icons: Map<string, Texture>;
    navigation?: {
        fullscreenLabel: () => string;
        fullscreen: () => void;
        home: () => void;
    };
    dialog: FillGradient;
}
export let cardTheme: CardTheme | undefined;
export function installCardTheme(theme: CardTheme) { cardTheme = theme; }
