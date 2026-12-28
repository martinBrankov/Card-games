import type { Colours, Palette } from '../elements/base/look';

/** „Оникс“: black with gold (Martin, 25.12.2026: one black colour for absolutely all games). */
const ONYX: Colours = {
    light: '#3b3a40', mid: '#1f1e23', dark: '#070709', dialog: [0x2b2a30, 0x151418, 0x0d0d10], panel: 0x19181c,
    world: [0x151418, 0xffda8b, 0x47444c, 0x1c1b20],
};

/** The colour of every game, Belot's own table too. null = each group in its own colours below, Belot in Santase's. */
const ALL_GAMES: Colours | null = ONYX;

/** The look of the 3D adventures (Martin, 25.12.2026: „всички игри да получат скин като на 3D игрите“) for every game. */
const ADVENTURE_LOOK = true;

/**
 * The Emerald table's palette per game: one per group of the lobby (Martin, 20.–21.12.2026). Core decides it for
 * a play page (`pageLook`); the parts only see the palette in `theme.look.table`.
 */
const groups: (Palette & { ids: string[] })[] = [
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
    // Every other game (Martin, 21.12.2026: „Имплементирай новия дизайн за всички игри“): one palette per lobby kind,
    // the interface only, each game keeps its own background like the board games.
    // Casino without cards (the lobby's „Казино“): the wine red of the casino card tables (baccarat, blackjack).
    { ids: ['flight','roulette','samurai','slots','mines','craps','sic-bo','lotto','wheel-of-fortune','keno','bingo','scratch','plinko'], ownBackground: true, light: '#9a4244', mid: '#6f232f', dark: '#260b18', dialog: [0x63212d, 0x39101f, 0x2b0d1a], panel: 0x411121 },
    // Puzzles („Пъзели“): teal.
    { ids: ['arrow-cube','sudoku','killer-sudoku','kakuro','lights-out','word-search','nonogram','crossword','five-letters','crates','connect-colours','liquid-sort','jigsaw','colour-square','tangram','islands','falling-blocks','block-puzzle','bubbles','minesweeper','jewels','fifteen','slide-merge','pearl-snake','hangman','mahjong'], ownBackground: true, light: '#2a8585', mid: '#145f60', dark: '#052322', dialog: [0x0e4445, 0x082626, 0x061d1e], panel: 0x092d2d },
    // 3D adventures („3D приключения“): deep blue and gold.
    { ids: ['dragon-rider','dino-valley','reef-hunter','lost-island','pirate-seas','my-kingdom','ridge-rally','eagle-flight','last-light','star-voyage','wild-west','savanna','sky-bridges','super-rabbit'], pauses: true, ownBackground: true, light: '#305f82', mid: '#133754', dark: '#061527', dialog: [0x123956, 0x09233b, 0x061929], panel: 0x0b263e },
    // Physics and sports („Физика“): brick red.
    { ids: ['billiards','snooker','air-hockey','pinball','mini-golf','merge','slingshot','cannons','snake','bricks','table-tennis','bowling','darts','basketball','penalties','curling','archery','fishing','flappy','tank-guard','space-shooter','forest-sprint','wild','runner'], ownBackground: true, light: '#b4553a', mid: '#873524', dark: '#2e100a', dialog: [0x61261a, 0x36150e, 0x2a100b], panel: 0x3f1911 },
    // Building and machines („Строене“): slate cyan.
    { ids: ['bridge-builder','cargo-truck','crane','quake','ramp','rails','draw-path','contraption'], ownBackground: true, light: '#3d7f99', mid: '#245a70', dark: '#0a1e28', dialog: [0x1a4151, 0x0e242d, 0x0b1c23], panel: 0x112a35 },
    // Children's games („Деца“): rose.
    { ids: ['balloons','pairs','shapes','colouring','alphabet','counting','maze','animal-sounds','kids-jigsaw'], ownBackground: true, light: '#a34d7f', mid: '#7a2d5c', dark: '#2a0d20', dialog: [0x582042, 0x311225, 0x260e1d], panel: 0x39152b },
    // The rest („Още“): jade.
    { ids: ['laurel-pass','associations'], ownBackground: true, light: '#3a8a63', mid: '#22603f', dark: '#08241a', dialog: [0x18452d, 0x0e2619, 0x0b1e14], panel: 0x102d1e },
];

/** The palette of a game, or undefined (a game without the Emerald table). */
export const groupFor = (id: string): Palette | undefined => {
    const group = groups.find(g => g.ids.includes(id));
    return group && { ...group, ...ALL_GAMES, adventure: ADVENTURE_LOOK || !!group.pauses };
};

/** The colours of Belot's own HTML table (core/belotEmerald). */
export const belotColours = (): Colours => ALL_GAMES ?? groups[0];
