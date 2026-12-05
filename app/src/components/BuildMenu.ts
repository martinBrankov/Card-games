import { BuildOption, type FontKind, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** One thing the menu offers. */
export interface BuildMenuItem {
    id: string;
    /** Ready texts: name, price, what it does, reach. */
    texts: { name: string; cost: string; effect: string; range: string };
    /** Picture (asset alias) or null. */
    picture: string | null;
}

export interface BuildMenuConfig {
    items: BuildMenuItem[];
    /** Width the options share, px. */
    width: number;
    height: number;
    gap: number;
    font: FontKind;
    /** Pictures are pixel art (nearest-neighbour scaling). */
    pixelArt: boolean;
}

export interface BuildMenuCommands {
    /** Mark the chosen item (null = none). */
    setSelected: string | null;
    /** The items the player can not pay for now. */
    setShort: string[];
    /** All options on / off (e.g. building is closed while a wave runs). */
    setEnabled: boolean;
    setWidth: number;
}

export interface BuildMenuOutput {
    /** An item was tapped (its id); the game decides what that means (choose, or let go on a second tap). */
    pick: string;
}

const DEFAULTS: BuildMenuConfig = { items: [], width: 384, height: 112, gap: 8, font: 'serif', pixelArt: false };

/**
 * The build menu of a tower-defense game: one `BuildOption` card per tower (picture, name, effect, price,
 * reach) in a row of equal widths. It shows which one is chosen and which are too expensive, and reports
 * taps; choosing is the game's job. Origin = top-left.
 */
export class BuildMenu extends Component<BuildMenuConfig, BuildMenuCommands, BuildMenuOutput> {
    private readonly options: BuildOption[] = [];

    constructor(settings?: Settings<BuildMenuConfig>, context?: ComponentContext) {
        super('BuildMenu', DEFAULTS, settings, context);
        for (const item of this.config.items) {
            const option = this.make(BuildOption, { texts: item.texts, assets: { picture: item.picture }, font: this.config.font, pixelArt: this.config.pixelArt });
            this.listen(option.output.on('tap'), () => this.notify('pick', item.id));
            this.options.push(option);
            this.addChild(option);
        }
        this.onCommand('setSelected', (id) => this.each((option, item) => this.tell(option, 'setSelected', item.id === id)));
        this.onCommand('setShort', (ids) => this.each((option, item) => this.tell(option, 'setShort', ids.includes(item.id))));
        this.onCommand('setEnabled', (enabled) => this.each((option) => this.tell(option, 'setDisabled', !enabled)));
        this.onCommand('setWidth', (width) => this.configure({ width }));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    private each(fn: (option: BuildOption, item: BuildMenuItem) => void): void {
        this.options.forEach((option, i) => fn(option, this.config.items[i]));
    }

    protected render(): void {
        const { width, height, gap } = this.config;
        const n = Math.max(1, this.options.length);
        const w = (width - gap * (n - 1)) / n;
        this.options.forEach((option, i) => {
            this.tell(option, 'setSize', { width: w, height });
            option.position.set(i * (w + gap), 0);
        });
    }
}
