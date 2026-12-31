import { Graphics } from 'pixi.js';
import { Label, type FontKind, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { Portrait } from './Portrait';

export interface PlayerScoreConfig {
    width: number;
    /** Diameter of the portrait. */
    size: number;
    /** The portrait's side of the row; the texts are beside it, towards the middle of the screen. */
    side: 'left' | 'right';
    /** Portrait picture (asset alias); initials without one. */
    image: string | null;
    /** Without a `score` the name stands alone. */
    texts: { name: string; score: string };
    /** The colour of the player's stones: one is drawn before the name, or under it without a `score`. */
    stone: number | null;
    /** Colour of the name (the player's pieces); null = the text's. */
    color: number | null;
    textColor: number;
    font: FontKind;
    glow: number;
}

export interface PlayerScoreCommands {
    setName: string;
    setScore: string;
    setStone: number | null;
    /** The length of the row (two players are equally long). */
    setWidth: number;
    setColor: number | null;
    /** Whose turn it is: the portrait glows. */
    setActive: boolean;
}

export type PlayerScoreOutput = object;

const DEFAULTS: PlayerScoreConfig = {
    width: 192,
    size: 56,
    side: 'left',
    image: null,
    texts: { name: '', score: '' },
    stone: null,
    color: null,
    textColor: 0xf3e6c4,
    font: 'serif',
    glow: 0xffd36a,
};

/** Room round the portrait for its glow and the ring of the time left. */
const EDGE = 5;
const GAP = 10;
const NAME_SIZE = 16;
const STONE_RADIUS = 7;
const SCORE_SIZE = 25;
/** The dark band behind the texts: they are read on any background. From under the portrait to the end of the row. */
const BAND = { height: 50, end: 12, color: 0x101418, alpha: 0.74 };

/** A player of a game for two: the portrait and, beside it, the name over the score. Origin = top-left. */
export class PlayerScore extends Component<PlayerScoreConfig, PlayerScoreCommands, PlayerScoreOutput> {
    private readonly band = new Graphics();
    private readonly stone = new Graphics();
    private readonly portrait: Portrait;
    private readonly nameLabel: Label;
    private readonly score: Label;

    constructor(settings?: Settings<PlayerScoreConfig>, context?: ComponentContext) {
        super('PlayerScore', DEFAULTS, settings, context);
        const { size, image, texts, font, side, glow } = this.config;
        const anchorX = side === 'left' ? 0 : 1;
        this.portrait = this.make(Portrait, { size, image, showLabel: false, texts: { name: texts.name }, assets: { glow } });
        this.nameLabel = this.make(Label, { size: NAME_SIZE, weight: '700', font, anchorX, anchorY: 0.5 });
        this.score = this.make(Label, { size: SCORE_SIZE, weight: '700', font, anchorX, anchorY: 0.5 });
        this.addChild(this.band, this.stone, this.portrait, this.nameLabel, this.score);
        this.onCommand('setName', (name) => this.configure({ texts: { name } }));
        this.onCommand('setScore', (score) => this.configure({ texts: { score } }));
        this.onCommand('setStone', (stone) => this.configure({ stone }));
        this.onCommand('setWidth', (width) => {
            if (width !== this.config.width) this.configure({ width });
        });
        this.onCommand('setColor', (color) => this.configure({ color }));
        this.onCommand('setActive', (active) => this.tell(this.portrait, 'setActive', active));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.size + EDGE * 2;
    }

    protected render(): void {
        const { width, size, side, texts, color, textColor } = this.config;
        const middle = EDGE + size / 2;
        const at = (x: number) => (side === 'left' ? x : width - x);
        this.portrait.position.set(at(middle), middle);
        this.tell(this.portrait, 'setName', texts.name);
        const left = EDGE * 2 + size + GAP - EDGE;
        this.nameLabel.configure({ texts: { text: texts.name }, color: color ?? textColor });
        this.score.configure({ texts: { text: texts.score }, color: textColor });
        const { stone } = this.config;
        const twoLines = texts.score !== '' || stone !== null;
        const nameLeft = left + (stone === null || !texts.score ? 0 : STONE_RADIUS * 2 + 6);
        for (const [label, from] of [[this.nameLabel, nameLeft], [this.score, left]] as const) {
            label.scale.set(1);
            label.scale.set(Math.min(1, (width - from - BAND.end) / Math.max(1, label.width)));
        }
        const height = twoLines ? BAND.height : BAND.height * 0.68;
        const table = this.uiLook.table?.palette.panel;
        this.band.clear().roundRect(side === 'left' ? middle : 0, middle - height / 2, width - middle, height, 14)
            .fill({ color: table ?? BAND.color, alpha: BAND.alpha })
            .stroke({ color: 0xefbb5f, alpha: 0.35, width: 1.2 });
        const nameY = twoLines ? middle - 12 : middle;
        this.nameLabel.position.set(at(nameLeft), nameY);
        this.stone.clear();
        if (stone !== null) {
            // before the name; without a score larger, in its place
            const r = texts.score ? STONE_RADIUS : STONE_RADIUS + 3;
            const x = at(left + r);
            const y = texts.score ? nameY : middle + 10;
            this.stone.circle(x, y, r).fill(stone).stroke({ color: 0xb9a57a, width: 1.2 })
                .ellipse(x - r * 0.3, y - r * 0.38, r * 0.36, r * 0.24).fill({ color: 0xffffff, alpha: 0.6 });
        }
        this.score.position.set(at(left), middle + 9);
    }
}
