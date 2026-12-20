import { glass as frosted } from '../../../shared/gameSkin';
import { ink } from '../elements/base/glass';
import { Subject, switchMap, timer } from 'rxjs';
import { fadeHint, shadeHint } from './base/hint';
import { Graphics, Sprite } from 'pixi.js';
import { Button, DurabilityMeter, Label, Panel, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface DefenseHudConfig {
    icons?: string[];
    reserves?: { builders: string; squads: string };
    width: number;
    height: number;
    /** `speed` = the speed button's label ({n} = the factor, e.g. „×2“). */
    texts: { base: string; supplies: string; wave: string; pause: string; speed: string };
    /** Base hit points when full (the meter has one cell for each). */
    baseMax: number;
    /** Show a speed button under the pause button (a tap reports `speed`; the game decides the factor). */
    speedButton: boolean;
}

export interface DefenseHudCommands {
    setReserves: { builders: number; squads: number };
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
    private readonly dismiss = new Subject<void>();
    private tipIndex = -1;
    private tip?: Graphics;
    private tipText?: Label;
    private readonly icons: Sprite[] = [];
    private readonly cells: { panel: Panel; caption: Label; value: Label }[] = [];
    private readonly meter: DurabilityMeter;
    private readonly pauseButton: Button;
    private readonly speedButton: Button | null = null;
    private base: number;
    private reserves = { builders: 0, squads: 0 };
    private supplies = 0;
    private wave = { current: 0, total: 0 };

    constructor(settings?: Settings<DefenseHudConfig>, context?: ComponentContext) {
        super('DefenseHud', DEFAULTS, settings, context);
        this.base = this.config.baseMax;
        const { texts, reserves } = this.config;
        const captions = [texts.base, texts.supplies, texts.wave];
        if (reserves) captions.push(reserves.builders, reserves.squads);
        for (const caption of captions) {
            const panel = this.make(Panel, { width: 100, height: this.config.height, control: !!this.config.icons, blocksInput: !!this.config.icons,
                background: this.config.icons ? { fill: 0x191c23, fillAlpha: 0.94, border: 0x878991, borderWidth: 1.2, radius: this.config.width / 4 } : null });
            if (this.config.icons) {
                const index = this.cells.length;
                panel.cursor = 'pointer';
                panel.on('pointertap', () => {
                    this.tipIndex = this.tipIndex === index ? -1 : index;
                    if (this.tip && this.tipText) {
                        fadeHint(this.tip, 2800);
                        fadeHint(this.tipText, 2800);
                    }
                    this.dismiss.next();
                    this.render();
                });
            }
            const captionLabel = this.make(Label, { texts: { text: caption }, size: reserves ? 10 : 11, weight: '700', font: 'serif', anchorX: 0.5, anchorY: 0, color: this.context.theme.muted });
            const value = this.make(Label, { color: frosted && this.config.icons ? ink : null, texts: { text: '' }, size: reserves ? 18 : 22, weight: '800', font: 'serif', anchorX: 0.5, anchorY: 0.5 });
            value.eventMode = 'none';
            this.cells.push({ panel, caption: captionLabel, value });
            this.addChild(panel, captionLabel, value);
        }
        for (const alias of this.config.icons ?? []) {
            const icon = new Sprite(this.context.assets.texture(alias)!);
            icon.eventMode = 'none';
            icon.anchor.set(0.5);
            icon.setSize(29, 29);
            this.icons.push(icon);
            this.addChild(icon);
        }
        if (this.icons.length) {
            this.tip = new Graphics();
            this.tipText = this.make(Label, { texts: { text: '' }, size: 15, weight: '700', anchorX: 0.5, anchorY: 0.5, color: 0xffedc4 });
            this.tip.eventMode = this.tipText.eventMode = 'none';
            this.addChild(this.tip, this.tipText);
            this.listen(this.dismiss.pipe(switchMap(() => timer(2800))), () => {
                this.tipIndex = -1;
                this.render();
            });
        }
        this.meter = this.make(DurabilityMeter, { width: reserves ? 48 : 60, height: 7, segments: Math.min(10, this.config.baseMax), value: 1 });
        this.pauseButton = this.make(Button, { texts: { label: '' }, icon: 'pause', variant: 'secondary', width: PAUSE_SIDE, height: PAUSE_SIDE });
        this.addChild(this.meter, this.pauseButton);
        this.listen(this.pauseButton.output.on('press'), () => this.notify('pause'));
        if (this.config.speedButton) {
            this.speedButton = this.make(Button, { texts: { label: this.config.texts.speed.replace('{n}', '1') }, variant: 'primary', font: 'ui', width: PAUSE_SIDE, height: SPEED_HEIGHT });
            this.addChild(this.speedButton);
            this.listen(this.speedButton.output.on('press'), () => this.notify('speed'));
        }

        this.onCommand('setReserves', (r) => { this.reserves = r; this.render(); });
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
        return this.icons.length ? this.cells.length * (this.config.height + 3) + SPEED_HEIGHT : this.config.height;
    }

    protected render(): void {
        const { width, height, baseMax } = this.config;
        const n = this.cells.length;
        const cellW = Math.floor((width - PAUSE_SIDE - GAP * n) / n);
        const values = [`${this.base}`, `${this.supplies}`, `${this.wave.current}/${this.wave.total}`];
        values.push(String(this.reserves.builders), String(this.reserves.squads));
        if (this.icons.length) {
            this.meter.visible = this.pauseButton.visible = false;
            this.cells.forEach((cell, i) => {
                const y = i * (height + 3);
                this.tell(cell.panel, 'setSize', { width, height });
                cell.panel.position.set(0, y);
                cell.caption.visible = false;
                this.icons[i].position.set(width / 2, y + 16);
                this.tell(cell.value, 'setText', values[i]);
                cell.value.position.set(width / 2, y + height - 12);
            });
            if (this.tip && this.tipText) {
                const i = this.tipIndex;
                this.tip.visible = this.tipText.visible = i >= 0;
                if (i >= 0) {
                    const { texts, reserves } = this.config;
                    const name = [texts.base, texts.supplies, texts.wave, reserves?.builders, reserves?.squads][i];
                    this.tell(this.tipText, 'setText', `${name}  ·  ${values[i]}`);
                    const w = Math.ceil(this.tipText.width + 32);
                    shadeHint(this.tip, w / 2, 22, this.tipText.width, this.tipText.height);
                    const y = i * (height + 3) + height / 2;
                    this.tip.position.set(-w - 8, y - 22);
                    this.tipText.position.set(-w / 2 - 8, y);
                }
            }
            this.speedButton?.position.set((width - PAUSE_SIDE) / 2, n * (height + 3));
            return;
        }
        this.cells.forEach((cell, i) => {
            const x = i * (cellW + GAP);
            this.tell(cell.panel, 'setSize', { width: cellW, height });
            cell.panel.position.set(x, 0);
            cell.caption.position.set(x + cellW / 2, 4);
            this.tell(cell.value, 'setText', values[i]);
            cell.value.position.set(x + cellW / 2, i === 0 ? height * 0.5 : height * 0.62);
        });
        this.tell(this.meter, 'setValue', this.base / baseMax);
        this.meter.position.set(cellW / 2 - (this.config.reserves ? 24 : 30), height - 10);
        this.cells[0].value.y = height * 0.51;
        if (this.config.reserves && this.speedButton) {
            this.pauseButton.visible = false;
            this.speedButton.position.set(width - PAUSE_SIDE, (height - SPEED_HEIGHT) / 2);
            return;
        }
        this.pauseButton.position.set(width - PAUSE_SIDE, (height - PAUSE_SIDE) / 2);
        this.speedButton?.position.set(width - PAUSE_SIDE, height + GAP);
    }
}
