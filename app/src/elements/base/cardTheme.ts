import type { Texture } from 'pixi.js';

const groups = [
    { ids: ['santase','bridge','358','hearts','spades'], light: '#158065', mid: '#08604f', dark: '#021c1a', panel: 0x052f2a },
    { ids: ['war','svara','rummy','macao','canasta','black-peter','runes'], light: '#87506b', mid: '#672c49', dark: '#240e20', panel: 0x381529 },
    { ids: ['klondike','spider','freecell','pyramid'], light: '#246f97', mid: '#15466d', dark: '#05172e', panel: 0x092841 },
    { ids: ['holdem','omaha','poker','video-poker','caribbean-poker'], light: '#664d91', mid: '#413069', dark: '#160e2b', panel: 0x281b44 },
    { ids: ['baccarat','blackjack','hi-lo'], light: '#9a4244', mid: '#6f232f', dark: '#260b18', panel: 0x411121 },
];
export const groupFor = (id: string) => groups.find(g => g.ids.includes(id));
export type Palette = typeof groups[number];

// Populated once on a play page, before any game elements are created.
export interface CardTheme {
    palette: Palette;
    felt: Texture;
    deck: Map<string, Texture>;
    portraits: Map<string, Texture>;
    title: HTMLCanvasElement;
}
export let cardTheme: CardTheme | undefined;
export function installCardTheme(theme: CardTheme) { cardTheme = theme; }
