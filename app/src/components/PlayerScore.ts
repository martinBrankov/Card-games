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
    texts: { name: string; score: string };
    /** Colour of the name (the player's pieces); null = the text's. */
    color: number | null;
    textColor: number;
    font: FontKind;
    glow: number;
}

export interface PlayerScoreCommands {
    setName: string;
    setScore: string;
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
    color: null,
    textColor: 0xf3e6c4,
    font: 'serif',
    glow: 0xffd36a,
};

/** Room round the portrait for its glow and the ring of the time left. */
const EDGE = 5;
const GAP = 10;
const NAME_SIZE = 16;
const SCORE_SIZE = 27;

/** A player of a game for two: the portrait and, beside it, the name over the score. Origin = top-left. */
export class PlayerScore extends Component<PlayerScoreConfig, PlayerScoreCommands, PlayerScoreOutput> {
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
        this.addChild(this.portrait, this.nameLabel, this.score);
        this.onCommand('setName', (name) => this.configure({ texts: { name } }));
        this.onCommand('setScore', (score) => this.configure({ texts: { score } }));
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
        this.nameLabel.scale.set(1);
        this.nameLabel.scale.set(Math.min(1, (width - left - EDGE) / Math.max(1, this.nameLabel.width)));
        this.nameLabel.position.set(at(left), middle - 14);
        this.score.position.set(at(left), middle + 11);
    }
}
