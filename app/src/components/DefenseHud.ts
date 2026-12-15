import { Sprite } from 'pixi.js';
import { type ButtonAssets, type DeepPartial, type SkinAsset, Button, DurabilityMeter, Label, Panel, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface DefenseHudConfig {
    width: number;
    height: number;
    /** `speed` = the speed button's label ({n} = the factor, e.g. „×2“). */
    texts: { base: string; supplies: string; wave: string; pause: string; speed: string };
    /** Base hit points when full (the meter has one cell for each). */
    baseMax: number;
    /** Show a speed button under the pause button (a tap reports `speed`; the game decides the factor). */
    speedButton: boolean;
    art?: {
        plate: SkinAsset;
        icons: string[];
        pause: DeepPartial<ButtonAssets>;
        speed: DeepPartial<ButtonAssets>;
    };
}

export interface DefenseHudCommands {
    setBase: number;
    setSupplies: number;
    setWave: { current: number; total: number };
    setWidth: number;
    setPauseEnabled: boolean;
    /** The game speed the speed button shows (1, 2, 4…). */
    setSpeed: number;
}

export interface DefenseHudOutput {
    /** The pause button was pressed. */
    pause: void;
    /** The speed button was pressed. */
    speed: void;
}

const DEFAULTS: DefenseHudConfig = {
    width: 400,
    height: 52,
    texts: { base: 'БАЗА', supplies: 'ЗАПАС', wave: 'ВЪЛНА', pause: 'Пауза', speed: '×{n}' },
    baseMax: 10,
    speedButton: false,
};

const GAP = 6;
const PAUSE_SIDE = 48;
const SPEED_HEIGHT = 36;

/**
 * The status line of a tower-defense game: „База · Запас · Вълна“ (the base with a durability meter, the
 * supplies, the wave number) and a pause button; with `speedButton` a speed button („×1“, „×2“…) hangs under the
 * pause button (outside `layoutHeight`). Origin = top-left.
 */
export class DefenseHud extends Component<DefenseHudConfig, DefenseHudCommands, DefenseHudOutput> {
    private readonly cells: { panel: Panel; caption: Label; value: Label; icon: Sprite | null }[] = [];
    private readonly meter: DurabilityMeter;
    private readonly pauseButton: Button;
    private readonly speedButton: Button | null = null;
    private base: number;
    private supplies = 0;
    private wave = { current: 0, total: 0 };

    constructor(settings?: Settings<DefenseHudConfig>, context?: ComponentContext) {
        super('DefenseHud', DEFAULTS, settings, context);
        this.base = this.config.baseMax;
        const art = this.config.art;
        for (const caption of [this.config.texts.base, this.config.texts.supplies, this.config.texts.wave]) {
            const ref = art?.icons[this.cells.length];
            const texture = ref && this.context.assets.texture(ref);
            const icon = texture ? new Sprite(texture) : null;
            const panel = this.make(Panel, { width: 100, height: this.config.height, ...(art ? { background: art.plate } : {}) });
            const captionLabel = this.make(Label, { texts: { text: caption }, size: 11, weight: '700', font: 'serif', anchorX: 0.5, anchorY: 0, color: art ? 0xffe6af : this.context.theme.muted });
            const value = this.make(Label, { texts: { text: '' }, size: 22, weight: '800', font: 'serif', anchorX: 0.5, anchorY: 0.5 });
            this.cells.push({ panel, caption: captionLabel, value, icon });
            this.addChild(panel, captionLabel, value);
            if (icon) {
                icon.anchor.set(0.5);
                icon.setSize(17);
                this.addChild(icon);
            }
        }
        this.meter = this.make(DurabilityMeter, { width: 60, height: 9, segments: this.config.baseMax, value: 1 });
        this.pauseButton = this.make(Button, { texts: { label: '' }, icon: art ? null : 'pause', assets: art?.pause ?? {}, variant: 'secondary', width: PAUSE_SIDE, height: PAUSE_SIDE });
        this.addChild(this.meter, this.pauseButton);
        this.listen(this.pauseButton.output.on('press'), () => this.notify('pause'));
        if (this.config.speedButton) {
            this.speedButton = this.make(Button, { texts: { label: this.config.texts.speed.replace('{n}', '1') }, assets: art?.speed ?? {}, paddingX: 4, variant: 'secondary', font: 'serif', width: PAUSE_SIDE, height: SPEED_HEIGHT });
            this.addChild(this.speedButton);
            this.listen(this.speedButton.output.on('press'), () => this.notify('speed'));
        }

        this.onCommand('setBase', (base) => {
            this.base = base;
            this.render();
        });
        this.onCommand('setSupplies', (supplies) => {
            this.supplies = supplies;
            this.render();
        });
        this.onCommand('setWave', (wave) => {
            this.wave = wave;
            this.render();
        });
        this.onCommand('setWidth', (width) => this.configure({ width }));
        this.onCommand('setPauseEnabled', (enabled) => this.tell(this.pauseButton, 'setDisabled', !enabled));
        this.onCommand('setSpeed', (speed) => this.speedButton && this.tell(this.speedButton, 'setLabel', this.config.texts.speed.replace('{n}', String(speed))));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected render(): void {
        const { width, height, baseMax } = this.config;
        const cellW = Math.floor((width - PAUSE_SIDE - GAP * 3) / 3);
        const values = [`${this.base}`, `${this.supplies}`, `${this.wave.current}/${this.wave.total}`];
        this.cells.forEach((cell, i) => {
            const x = i * (cellW + GAP);
            this.tell(cell.panel, 'setSize', { width: cellW, height });
            cell.panel.position.set(x, 0);
            const showIcon = !!cell.icon && cellW >= 84;
            if (cell.icon) {
                cell.icon.visible = showIcon;
                cell.icon.position.set(x + cellW / 2 - 25, 13);
            }
            cell.caption.position.set(x + cellW / 2 + (showIcon ? 9 : 0), cell.icon ? 7 : 4);
            this.tell(cell.value, 'setText', values[i]);
            cell.value.position.set(x + cellW / 2, i === 0 ? height * 0.5 : height * 0.62);
        });
        this.tell(this.meter, 'setValue', this.base / baseMax);
        this.meter.position.set(cellW / 2 - 30, height - 13);
        this.cells[0].value.y = height * 0.53;
        this.pauseButton.position.set(width - PAUSE_SIDE, (height - PAUSE_SIDE) / 2);
        this.speedButton?.position.set(width - PAUSE_SIDE, height + GAP);
    }
}
