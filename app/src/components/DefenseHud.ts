import { Button, DurabilityMeter, Label, Panel, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface DefenseHudConfig {
    width: number;
    height: number;
    texts: { base: string; supplies: string; wave: string; pause: string };
    /** Base hit points when full (the meter has one cell for each). */
    baseMax: number;
    /** Show the pause button at the right end (false = the game has its own; the three cells take the width). */
    showPause: boolean;
}

export interface DefenseHudCommands {
    setBase: number;
    setSupplies: number;
    setWave: { current: number; total: number };
    setWidth: number;
    setPauseEnabled: boolean;
}

export interface DefenseHudOutput {
    /** The pause button was pressed. */
    pause: void;
}

const DEFAULTS: DefenseHudConfig = {
    width: 400,
    height: 52,
    texts: { base: 'БАЗА', supplies: 'ЗАПАС', wave: 'ВЪЛНА', pause: 'Пауза' },
    baseMax: 10,
    showPause: true,
};

const GAP = 6;
const PAUSE_SIDE = 48;

/**
 * The status line of a tower-defense game: „База · Запас · Вълна“ (the base with a durability meter, the
 * supplies, the wave number) and a pause button. Origin = top-left.
 */
export class DefenseHud extends Component<DefenseHudConfig, DefenseHudCommands, DefenseHudOutput> {
    private readonly cells: { panel: Panel; caption: Label; value: Label }[] = [];
    private readonly meter: DurabilityMeter;
    private readonly pauseButton: Button;
    private base: number;
    private supplies = 0;
    private wave = { current: 0, total: 0 };

    constructor(settings?: Settings<DefenseHudConfig>, context?: ComponentContext) {
        super('DefenseHud', DEFAULTS, settings, context);
        this.base = this.config.baseMax;
        for (const caption of [this.config.texts.base, this.config.texts.supplies, this.config.texts.wave]) {
            const panel = this.make(Panel, { width: 100, height: this.config.height });
            const captionLabel = this.make(Label, { texts: { text: caption }, size: 11, weight: '700', font: 'serif', anchorX: 0.5, anchorY: 0, color: this.context.theme.muted });
            const value = this.make(Label, { texts: { text: '' }, size: 22, weight: '800', font: 'serif', anchorX: 0.5, anchorY: 0.5 });
            this.cells.push({ panel, caption: captionLabel, value });
            this.addChild(panel, captionLabel, value);
        }
        this.meter = this.make(DurabilityMeter, { width: 60, height: 9, segments: this.config.baseMax, value: 1 });
        this.pauseButton = this.make(Button, { texts: { label: '' }, icon: 'pause', variant: 'secondary', width: PAUSE_SIDE, height: PAUSE_SIDE });
        this.addChild(this.meter, this.pauseButton);
        this.listen(this.pauseButton.output.on('press'), () => this.notify('pause'));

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
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected render(): void {
        const { width, height, baseMax, showPause } = this.config;
        const cellW = Math.floor((width - (showPause ? PAUSE_SIDE + GAP : 0) - GAP * 2) / 3);
        const values = [`${this.base}`, `${this.supplies}`, `${this.wave.current}/${this.wave.total}`];
        this.cells.forEach((cell, i) => {
            const x = i * (cellW + GAP);
            this.tell(cell.panel, 'setSize', { width: cellW, height });
            cell.panel.position.set(x, 0);
            cell.caption.position.set(x + cellW / 2, 4);
            this.tell(cell.value, 'setText', values[i]);
            cell.value.position.set(x + cellW / 2, i === 0 ? height * 0.5 : height * 0.62);
        });
        this.tell(this.meter, 'setValue', this.base / baseMax);
        this.meter.position.set(cellW / 2 - 30, height - 13);
        this.cells[0].value.y = height * 0.5;
        this.pauseButton.position.set(width - PAUSE_SIDE, (height - PAUSE_SIDE) / 2);
        this.pauseButton.visible = showPause;
    }
}
