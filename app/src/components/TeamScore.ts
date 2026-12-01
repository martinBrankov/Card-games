import { Label, Panel, type FontKind, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface TeamScoreConfig {
    width: number;
    height: number;
    texts: { left: string; right: string; detail: string };
    assets: { background: SkinAsset };
    font: FontKind;
    labelColor: number;
    valueColor: number;
}

export interface TeamScoreCommands {
    setScore: { left: number; right: number };
    /** Small line under the plate (e.g. the contract). */
    setDetail: string;
}

export type TeamScoreOutput = object;

/** Label and score text size as a part of the plate's height. */
const LABEL_RATIO = 13 / 40;
const VALUE_RATIO = 21 / 40;
/** Room kept between the score and НИЕ / ТЕ. */
const VALUE_GAP = 4;

const DEFAULTS: TeamScoreConfig = {
    width: 150,
    height: 40,
    texts: { left: 'НИЕ', right: 'ТЕ', detail: '' },
    assets: { background: { fill: 0x10241a, border: 0xc9a24b, borderWidth: 2, radius: 12 } },
    font: 'serif',
    labelColor: 0xe9dcc0,
    valueColor: 0xf0c060,
};

/** Two-team score plate: “НИЕ 72 : 58 ТЕ”, with an optional line under it. Origin = top-left. */
export class TeamScore extends Component<TeamScoreConfig, TeamScoreCommands, TeamScoreOutput> {
    private readonly plate: Panel;
    private readonly left: Label;
    private readonly right: Label;
    private readonly value: Label;
    private readonly detail: Label;
    private score = { left: 0, right: 0 };

    constructor(settings?: Settings<TeamScoreConfig>, context?: ComponentContext) {
        super('TeamScore', DEFAULTS, settings, context);
        const { font, labelColor, valueColor } = this.config;
        this.plate = this.make(Panel, { background: this.config.assets.background, width: this.config.width, height: this.config.height });
        this.left = this.make(Label, { size: 13, weight: '700', font, color: labelColor, anchorX: 0, anchorY: 0.5 });
        this.right = this.make(Label, { size: 13, weight: '700', font, color: labelColor, anchorX: 1, anchorY: 0.5 });
        this.value = this.make(Label, { size: 21, weight: '700', font, color: valueColor, anchorX: 0.5, anchorY: 0.5 });
        this.detail = this.make(Label, { size: 12, weight: '700', font, color: labelColor, anchorX: 0.5, anchorY: 0 });
        this.addChild(this.plate, this.left, this.right, this.value, this.detail);
        this.eventMode = 'none';

        this.onCommand('setScore', (score) => this.setScore(score));
        this.onCommand('setDetail', (detail) => this.configure({ texts: { detail } }));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    private setScore(score: { left: number; right: number }): void {
        this.score = score;
        this.render();
    }

    /** A long score („151 : 148“) on a small plate shrinks to the room between НИЕ and ТЕ. */
    private fitValue(room: number): void {
        this.value.scale.set(1);
        if (room > 0 && this.value.width > room) this.value.scale.set(room / this.value.width);
    }

    protected render(): void {
        const { width, height, texts } = this.config;
        const middle = height / 2;
        const pad = Math.round(height * 0.38);
        this.tell(this.plate, 'setSize', { width, height });
        this.tell(this.left, 'setText', texts.left);
        this.tell(this.right, 'setText', texts.right);
        this.tell(this.value, 'setText', `${this.score.left} : ${this.score.right}`);
        this.tell(this.detail, 'setText', texts.detail);
        // text follows the plate's height (13 / 21 pt on the default 40 pt plate)
        this.tell(this.left, 'setSize', Math.round(height * LABEL_RATIO));
        this.tell(this.right, 'setSize', Math.round(height * LABEL_RATIO));
        this.tell(this.value, 'setSize', Math.round(height * VALUE_RATIO));
        this.left.position.set(pad, middle);
        this.right.position.set(width - pad, middle);
        this.value.position.set(width / 2, middle);
        this.fitValue(width - 2 * pad - this.left.width - this.right.width - VALUE_GAP * 2);
        this.detail.position.set(width / 2, height + 3);
    }
}
