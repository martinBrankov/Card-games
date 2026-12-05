import { Container, Graphics, Sprite, Ticker, type Texture } from 'pixi.js';
import { BuildPad, DurabilityMeter, Label, type BuildPadStatus, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface DefensePoint {
    x: number;
    y: number;
}

export interface DefenseTowerView {
    /** Pad index the tower stands on. */
    pad: number;
    kind: string;
}

export interface DefenseEnemyView {
    id: number;
    kind: string;
    /** Map position. */
    x: number;
    y: number;
    /** 0…1 of its durability left. */
    ratio: number;
    slowed: boolean;
}

/** A drawn map of square tiles (when there is no map picture): the route's cells are the path. Colours 0xRRGGBB. */
export interface DefenseTiles {
    /** Side of a cell in map units. */
    cell: number;
    ground: number;
    groundAlt: number;
    path: number;
    pathEdge: number;
    /** Small pixel decorations on the ground (stones, sparks); 0 cells get them when null. */
    deco: number[] | null;
}

/** How a shot of one tower kind looks. */
export interface DefenseShotLook {
    color: number;
    width: number;
}

export interface DefenseFieldConfig {
    /** Width on screen, px; the height follows the map's shape. */
    width: number;
    /** Size of the map picture in map units. */
    map: { width: number; height: number };
    /** Centres of the pads, in map units. */
    pads: DefensePoint[];
    /** The route, corner by corner (map units); used to draw the path of a tiled map. */
    route: DefensePoint[];
    /** Draw the ground as tiles (null = the map picture or a plain ground). */
    tiles: DefenseTiles | null;
    /** Cut everything at the map's edge (enemies walk in from outside). */
    clip: boolean;
    /** Pictures are pixel art: nearest-neighbour scaling keeps them crisp. */
    pixelArt: boolean;
    /** Kind (tower or enemy) → vertical anchor of its picture: 0.5 = centred on its point, 1 = standing on it. */
    anchors: Record<string, number>;
    /** Tower kind → look of its shot (missing = gold, the second kind blue). */
    shots: Record<string, DefenseShotLook>;
    /** Colour of the ring under the base (null = theme accent). */
    baseRing: number | null;
    /** Where the captions stand (map units; null = next to the entrance / left of the base). */
    captions: { entry: DefensePoint | null; base: DefensePoint | null };
    /** Where the enemies come in and where the base stands, in map units. */
    entry: DefensePoint;
    base: DefensePoint;
    /** Sizes in map units. */
    padSize: number;
    hitSize: number;
    towerSize: number;
    enemySize: number;
    baseSize: number;
    texts: { entry: string; base: string };
    assets: {
        /** The map picture (asset alias); null = a plain drawn ground. */
        board: string | null;
        base: string | null;
        /** Tower kind → picture alias. */
        towers: Record<string, string>;
        /** Enemy kind → picture alias. */
        enemies: Record<string, string>;
    };
}

export interface DefenseFieldCommands {
    /** The status of every pad, in pad order. */
    setPads: BuildPadStatus[];
    setTowers: DefenseTowerView[];
    setEnemies: DefenseEnemyView[];
    /** A reach circle around a pad (map units); null hides it. */
    showRange: { pad: number; radius: number } | null;
    /** A flash from a tower to its target; `splash` (map units) draws the ring of the area damage. */
    shoot: { from: DefensePoint; to: DefensePoint; kind: string; splash?: number };
    /** The pad the player looks at (accent ring), or null. */
    setSelected: number | null;
    /** New width on screen (the height follows the map). */
    setWidth: number;
    /** The base was hit: it flashes. */
    hitBase: void;
    /** The keyboard cursor stands on this pad (null = nowhere). */
    setCursor: number | null;
}

export interface DefenseFieldOutput {
    /** A pad was tapped (its index). */
    tapPad: number;
    /** The pointer is over a pad (its index), or left (null). */
    pointPad: number | null;
}

const DEFAULTS: DefenseFieldConfig = {
    width: 400,
    map: { width: 600, height: 720 },
    pads: [],
    route: [],
    tiles: null,
    clip: false,
    pixelArt: false,
    anchors: {},
    shots: {},
    baseRing: null,
    captions: { entry: null, base: null },
    entry: { x: 64, y: 40 },
    base: { x: 502, y: 668 },
    padSize: 88,
    hitSize: 72,
    towerSize: 84,
    enemySize: 62,
    baseSize: 88,
    texts: { entry: 'ВХОД', base: 'БАЗА' },
    assets: { board: null, base: null, towers: {}, enemies: {} },
};

const BEAM_MS = 160;
const FLASH_MS = 360;
const FALLBACK_COLORS = [0xe0b552, 0x3fa7a0, 0xc65a3c, 0x7f6bd1];

interface EnemyPart {
    box: Container;
    sprite: Sprite;
    shape: Graphics;
    meter: DurabilityMeter;
}

/**
 * The battlefield of a tower-defense game: the map picture with the route, the build pads, the towers on
 * them, the enemies walking along the route (each with a durability meter), the entrance and the base,
 * a reach circle and the flashes of the shots. It draws what it is told and reports taps on pads; the
 * game decides what a tap means. Works in map units inside, scaled to `width`. Origin = top-left.
 */
export class DefenseField extends Component<DefenseFieldConfig, DefenseFieldCommands, DefenseFieldOutput> {
    private readonly world = new Container({ label: 'map' });
    private readonly clipMask = new Graphics();
    private readonly ground = new Graphics();
    private readonly boardSprite = new Sprite();
    private readonly marks = new Graphics();
    private readonly baseSprite = new Sprite();
    private readonly range = new Graphics();
    private readonly towerLayer = new Container({ label: 'towers' });
    private readonly enemyLayer = new Container({ label: 'enemies' });
    private readonly beamLayer = new Container({ label: 'shots' });
    private readonly padLayer = new Container({ label: 'pads' });
    private readonly pads: BuildPad[] = [];
    private readonly enemies = new Map<number, EnemyPart>();
    private readonly beams: { g: Graphics; life: number }[] = [];
    private flash = 0;

    constructor(settings?: Settings<DefenseFieldConfig>, context?: ComponentContext) {
        super('DefenseField', DEFAULTS, settings, context);
        this.baseSprite.anchor.set(0.5);
        this.world.addChild(this.ground, this.boardSprite, this.marks, this.baseSprite, this.range, this.padLayer, this.towerLayer, this.enemyLayer, this.beamLayer);
        this.addChild(this.world, this.clipMask);
        // Pictures above the pads must not take their taps (a non-interactive sprite still hides what is under it).
        for (const layer of [this.towerLayer, this.enemyLayer, this.beamLayer, this.range, this.baseSprite, this.marks]) layer.eventMode = 'none';
        this.buildPads();
        this.buildCaptions();

        this.onCommand('setPads', (statuses) => statuses.forEach((status, i) => this.pads[i] && this.tell(this.pads[i], 'setStatus', status)));
        this.onCommand('setTowers', (towers) => this.setTowers(towers));
        this.onCommand('setEnemies', (enemies) => this.setEnemies(enemies));
        this.onCommand('showRange', (range) => this.showRange(range));
        this.onCommand('shoot', (shot) => this.shoot(shot));
        this.onCommand('hitBase', () => {
            this.flash = FLASH_MS;
        });
        this.onCommand('setCursor', (cursor) => this.pads.forEach((pad, i) => this.tell(pad, 'setFocused', i === cursor)));
        this.onCommand('setWidth', (width) => {
            if (width !== this.config.width) this.configure({ width });
        });
        this.onCommand('setSelected', (selected) => this.pads.forEach((pad, i) => this.tell(pad, 'setSelected', i === selected)));
        Ticker.shared.add(this.tick, this);
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return (this.config.width * this.config.map.height) / this.config.map.width;
    }

    /** Pixels per map unit. */
    get unit(): number {
        return this.config.width / this.config.map.width;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        Ticker.shared.remove(this.tick, this);
        super.destroy(options);
    }

    // ---------------------------------------------------------------- parts

    private buildPads(): void {
        this.config.pads.forEach((p, i) => {
            const pad = this.make(BuildPad, { size: this.config.padSize, hitSize: this.config.hitSize });
            pad.position.set(p.x, p.y);
            this.listen(pad.output.on('tap'), () => this.notify('tapPad', i));
            this.listen(pad.output.on('stateChange'), (state) => {
                if (state === 'hover') this.notify('pointPad', i);
                else if (state === 'normal') this.notify('pointPad', null);
            });
            this.pads.push(pad);
            this.padLayer.addChild(pad);
        });
    }

    private buildCaptions(): void {
        const { entry, base, texts, captions } = this.config;
        const entryLabel = this.make(Label, { texts: { text: texts.entry }, size: 19, weight: '800', font: 'serif', anchorX: captions.entry ? 0.5 : 0, anchorY: 0.5, color: 0xf6ead0 });
        entryLabel.position.set(captions.entry?.x ?? entry.x + 38, captions.entry?.y ?? entry.y);
        const baseLabel = this.make(Label, { texts: { text: texts.base }, size: 19, weight: '800', font: 'serif', anchorX: captions.base ? 0.5 : 1, anchorY: 0.5, color: 0xf6ead0 });
        baseLabel.position.set(captions.base?.x ?? base.x - 52, captions.base?.y ?? base.y);
        entryLabel.eventMode = 'none';
        baseLabel.eventMode = 'none';
        this.world.addChildAt(entryLabel, this.world.getChildIndex(this.baseSprite));
        this.world.addChildAt(baseLabel, this.world.getChildIndex(this.baseSprite));
    }

    private textureOf(alias: string | undefined): Texture | null {
        const texture = alias ? this.context.assets.texture(alias) : null;
        if (texture && this.config.pixelArt) texture.source.scaleMode = 'nearest';
        return texture;
    }

    /** A picture of the kind (`size` wide, in proportion, anchored per `anchors`), or a drawn disc when the pack has none. */
    private figure(alias: string | undefined, size: number, index: number, kind: string): { sprite: Sprite; shape: Graphics } {
        const sprite = new Sprite();
        sprite.anchor.set(0.5, this.config.anchors[kind] ?? 0.5);
        const shape = new Graphics();
        const texture = this.textureOf(alias);
        if (texture) {
            sprite.texture = texture;
            sprite.setSize(size, (size * texture.height) / texture.width);
        } else {
            sprite.visible = false;
            shape.circle(0, 0, size * 0.4).fill(FALLBACK_COLORS[index % FALLBACK_COLORS.length]).stroke({ width: 3, color: 0x2a1f17 });
        }
        return { sprite, shape };
    }

    private setTowers(towers: DefenseTowerView[]): void {
        this.towerLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
        const kinds = Object.keys(this.config.assets.towers);
        for (const tower of towers) {
            const p = this.config.pads[tower.pad];
            if (!p) continue;
            const { sprite, shape } = this.figure(this.config.assets.towers[tower.kind], this.config.towerSize, Math.max(0, kinds.indexOf(tower.kind)), tower.kind);
            const box = new Container();
            box.addChild(sprite, shape);
            // a standing tower puts its foot a little below the pad's centre
            const foot = (this.config.anchors[tower.kind] ?? 0.5) > 0.5 ? this.config.padSize * 0.36 : -4;
            box.position.set(p.x, p.y + foot);
            this.towerLayer.addChild(box);
        }
    }

    private setEnemies(views: DefenseEnemyView[]): void {
        const alive = new Set(views.map((v) => v.id));
        for (const [id, part] of this.enemies) {
            if (alive.has(id)) continue;
            part.box.destroy({ children: true });
            this.enemies.delete(id);
        }
        const kinds = Object.keys(this.config.assets.enemies);
        const size = this.config.enemySize;
        for (const view of views) {
            let part = this.enemies.get(view.id);
            if (!part) {
                const { sprite, shape } = this.figure(this.config.assets.enemies[view.kind], size, Math.max(0, kinds.indexOf(view.kind)), view.kind);
                const meter = this.make(DurabilityMeter, { width: 40, height: 8, hideWhenFull: true });
                const top = sprite.texture && sprite.visible ? -sprite.height * sprite.anchor.y : -size / 2;
                meter.position.set(-20, top - 8);
                const box = new Container();
                box.addChild(sprite, shape, meter);
                this.enemyLayer.addChild(box);
                part = { box, sprite, shape, meter };
                this.enemies.set(view.id, part);
            }
            part.box.position.set(view.x, view.y);
            this.tell(part.meter, 'setValue', view.ratio);
            part.sprite.tint = view.slowed ? 0x8fd6ff : 0xffffff;
            part.shape.tint = view.slowed ? 0x8fd6ff : 0xffffff;
        }
        this.enemyLayer.children.sort((a, b) => a.y - b.y);
    }

    private showRange(range: { pad: number; radius: number } | null): void {
        const g = this.range.clear();
        const p = range ? this.config.pads[range.pad] : null;
        if (!range || !p) return;
        const theme = this.context.theme;
        g.circle(p.x, p.y, range.radius).fill({ color: theme.accent, alpha: 0.16 }).stroke({ width: 3, color: theme.accent, alpha: 0.9 });
    }

    private shoot({ from, to, kind, splash }: { from: DefensePoint; to: DefensePoint; kind: string; splash?: number }): void {
        const slowing = Object.keys(this.config.assets.towers).indexOf(kind) === 1;
        const look = this.config.shots[kind] ?? { color: slowing ? 0x6fd6ff : 0xffe08a, width: slowing ? 7 : 4 };
        const color = look.color;
        const g = new Graphics();
        const top = (this.config.anchors[kind] ?? 0.5) > 0.5 ? from.y - this.config.towerSize * 0.6 : from.y - 4;
        g.moveTo(from.x, top).lineTo(to.x, to.y).stroke({ width: look.width, color, cap: 'round' });
        g.circle(to.x, to.y, look.width * 2.4).fill({ color, alpha: 0.7 });
        if (splash) g.circle(to.x, to.y, splash).fill({ color, alpha: 0.18 }).stroke({ width: 3, color, alpha: 0.9 });
        this.beamLayer.addChild(g);
        this.beams.push({ g, life: BEAM_MS });
    }

    private tick(ticker: Ticker): void {
        for (let i = this.beams.length - 1; i >= 0; i--) {
            const beam = this.beams[i];
            beam.life -= ticker.deltaMS;
            beam.g.alpha = Math.max(0, beam.life / BEAM_MS);
            if (beam.life <= 0) {
                beam.g.destroy();
                this.beams.splice(i, 1);
            }
        }
        if (this.flash > 0) {
            this.flash = Math.max(0, this.flash - ticker.deltaMS);
            this.baseSprite.tint = this.flash > 0 && Math.floor(this.flash / 90) % 2 === 0 ? 0xff6a55 : 0xffffff;
        }
    }

    // ---------------------------------------------------------------- drawing

    protected render(): void {
        const { map, assets, entry, base, baseSize, tiles, clip } = this.config;
        this.world.scale.set(this.unit);
        this.clipMask.clear();
        if (clip) this.clipMask.rect(0, 0, this.layoutWidth, this.layoutHeight).fill(0xffffff);
        this.world.mask = clip ? this.clipMask : null;
        this.clipMask.visible = clip;
        const theme = this.context.theme;
        const texture = this.textureOf(assets.board ?? undefined);
        this.boardSprite.visible = Boolean(texture);
        this.ground.clear();
        if (texture) {
            this.boardSprite.texture = texture;
            this.boardSprite.setSize(map.width, map.height);
        } else if (tiles) {
            this.drawTiles(tiles);
        } else {
            this.ground.roundRect(0, 0, map.width, map.height, 24).fill(0xd9a877).stroke({ width: 6, color: 0x3a2b1f });
        }
        const baseTexture = this.textureOf(assets.base ?? undefined);
        this.baseSprite.position.set(base.x, base.y);
        if (baseTexture) {
            this.baseSprite.texture = baseTexture;
            this.baseSprite.setSize(baseSize, baseSize);
        }
        this.baseSprite.visible = Boolean(baseTexture);
        // Different signs: the entrance is a row of arrows pointing into the field, the base stands in a ring.
        const g = this.marks.clear();
        for (let i = 0; i < 3; i++) {
            const y = entry.y - 22 + i * 16;
            g.moveTo(entry.x - 16, y).lineTo(entry.x, y + 11).lineTo(entry.x + 16, y).stroke({ width: 6, color: theme.info, cap: 'round', join: 'round' });
        }
        const ring = this.config.baseRing ?? theme.accent;
        g.circle(base.x, base.y, baseSize * 0.62).fill({ color: ring, alpha: 0.25 }).stroke({ width: 5, color: ring });
        if (!baseTexture) g.roundRect(base.x - 26, base.y - 26, 52, 52, 8).fill(theme.danger);
    }

    /** The cells the route runs through (`col,row` keys), walked in half-cell steps. */
    private pathCells(cell: number): Set<string> {
        const cells = new Set<string>();
        const { route, map } = this.config;
        const cols = Math.round(map.width / cell);
        const rows = Math.round(map.height / cell);
        for (let i = 1; i < route.length; i++) {
            const a = route[i - 1];
            const b = route[i];
            const steps = Math.max(1, Math.ceil((Math.hypot(b.x - a.x, b.y - a.y) / cell) * 2));
            for (let k = 0; k <= steps; k++) {
                const col = Math.floor((a.x + ((b.x - a.x) * k) / steps) / cell);
                const row = Math.floor((a.y + ((b.y - a.y) * k) / steps) / cell);
                if (col >= 0 && row >= 0 && col < cols && row < rows) cells.add(`${col},${row}`);
            }
        }
        return cells;
    }

    /** A tiled ground with the path (pixel style): checkered cells, a light path with darker edges, small decorations. */
    private drawTiles(tiles: DefenseTiles): void {
        const { map } = this.config;
        const c = tiles.cell;
        const cols = Math.round(map.width / c);
        const rows = Math.round(map.height / c);
        const path = this.pathCells(c);
        const on = (col: number, row: number) => path.has(`${col},${row}`);
        const g = this.ground;
        const px = c / 16;
        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                const x = col * c;
                const y = row * c;
                if (!on(col, row)) {
                    g.rect(x, y, c, c).fill((col + row) % 2 ? tiles.groundAlt : tiles.ground);
                    const hash = (col * 73 + row * 151) % 17;
                    if (tiles.deco && hash < tiles.deco.length * 2) {
                        const color = tiles.deco[hash % tiles.deco.length];
                        const dx = x + (2 + ((col * 5 + row * 3) % 11)) * px;
                        const dy = y + (2 + ((col * 7 + row * 11) % 11)) * px;
                        g.rect(dx, dy, px * 2, px * 2).fill(color).rect(dx + px * 3, dy + px * 2, px, px).fill(color);
                    }
                    continue;
                }
                g.rect(x, y, c, c).fill(tiles.path);
                const e = px * 2;
                if (!on(col, row - 1)) g.rect(x, y, c, e).fill(tiles.pathEdge);
                if (!on(col, row + 1)) g.rect(x, y + c - e, c, e).fill(tiles.pathEdge);
                if (!on(col - 1, row)) g.rect(x, y, e, c).fill(tiles.pathEdge);
                if (!on(col + 1, row)) g.rect(x + c - e, y, e, c).fill(tiles.pathEdge);
                // pebbles
                g.rect(x + px * (4 + ((col + row * 3) % 6)), y + px * (5 + ((col * 3 + row) % 6)), px * 2, px).fill({ color: tiles.pathEdge, alpha: 0.6 });
            }
        }
        g.rect(0, 0, map.width, map.height).stroke({ width: px * 2, color: tiles.pathEdge, alpha: 0.8 });
    }
}
