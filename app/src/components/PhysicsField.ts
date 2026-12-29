import { Container, DOMAdapter, Graphics, Mesh, RopeGeometry, Point, Rectangle, Sprite, Text, Texture, TilingSprite, type FederatedPointerEvent, type FederatedWheelEvent, type PointData } from 'pixi.js';
import { Label, ease, paintFrom, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** The shape of a body on the field (the same as the physics world's). */
export type FieldShape = { type: 'circle'; radius: number } | { type: 'box'; width: number; height: number } | { type: 'capsule'; length: number; radius: number };

export interface FieldPoint {
    x: number;
    y: number;
}

/** A body to show: its shape, where it is and how it looks. */
export interface FieldBody {
    id: number;
    shape: FieldShape;
    x: number;
    y: number;
    angle?: number;
    /** Its picture (asset alias); null / missing = drawn with `color` / `edge`. */
    picture?: string | null;
    /** The picture is this much bigger than the shape (a shadow or a glow around it). */
    pictureScale?: number;
    /** Bend the texture along a local centre line. Keep its sample count fixed between poses. */
    spine?: FieldPoint[];
    /** Clip a square texture to the circular body. */
    roundPicture?: boolean;
    /** Optional contrast ring around a small moving ball on a busy field. */
    ballRim?: number;
    /** The picture's own size, px, instead of the shape's box (a windmill's square cross on one long sail). */
    pictureSize?: { width: number; height: number };
    /** Relative position of the physical centre in asymmetric artwork. */
    pictureAnchor?: { x: number; y: number };
    /** Mirror the picture left ↔ right (a right kicker). */
    mirror?: boolean;
    /** Mirror the picture top ↔ bottom (the right flipper: turned half round it would stand on its head). */
    flip?: boolean;
    /** Turn the picture by this inside the body (radians; π/2 = a lying plank's picture on a standing one). */
    pictureTurn?: number;
    color?: number;
    edge?: number;
    /** A striped ball: a band of `color` on white. */
    striped?: boolean;
    /**
     * A ball that rolls (a circle): its `skin` (a square picture that repeats both ways – one repeat is half the
     * ball's way round) runs under a round mask as the ball moves, as far as it moves, and its `shade` (the
     * sphere's light and dark rim) stays on top; its turn (`angle`) is not shown. Without a skin: `picture`.
     */
    roll?: { skin: string | null; shade?: string | null };
    /** Text on it (a ball's number, a slot's prize). */
    label?: string;
    labelColor?: number;
    /** Lower layers are drawn first: 0 floor marks, 1 fixed things (default), 2 moving things, 3 on top. */
    layer?: number;
    /** Fixed clipping rectangle in field coordinates, independent of the body pose. */
    clipRect?: { x: number; y: number; width: number; height: number };
    alpha?: number;
}

/** Where a body is now (every frame). */
export interface FieldPose {
    /** Replace the green material of a strip, preserving highlights and other colours. */
    greenTint?: number;
    spine?: FieldPoint[];
    id: number;
    x: number;
    y: number;
    angle?: number;
}

/**
 * A strip of a picture along a floor area's edges, softening them (a grassy lip on rock, a ragged cliff face):
 * `up` = the edges whose outside faces up, `side` = the steep ones. The picture's top edge faces out of the
 * area; it is `height` px tall, `sink` px of it inside the area, and repeats along the edge in its own proportions.
 */
export interface FieldTrim {
    picture: string | null;
    faces: 'up' | 'side';
    height: number;
    sink: number;
}

/** A filled area of the floor: a texture repeated inside the polygon (grass, sand, water), or a colour. */
export interface FieldArea {
    points: FieldPoint[];
    picture?: string | null;
    color: number;
    /** Repeat size of the texture, px. */
    tile?: number;
    edge?: number;
    alpha?: number;
    /** Strips along its edges (a missing picture = none). */
    trims?: FieldTrim[];
}

/**
 * A picture standing on the field that is not a body – a bush, a tuft of grass, a pile of bricks: it keeps its
 * proportions, `width` px wide, its foot (the middle of its bottom edge) at `x`, `y`. `depth`: `under` = behind
 * the floor areas (a tree behind the road), `back` = over them and behind the bodies (default), `front` = over
 * everything (a tuft in front of the wheels). A missing picture = nothing.
 */
export interface FieldDecor {
    picture: string | null;
    x: number;
    y: number;
    width: number;
    depth?: 'under' | 'back' | 'front';
    mirror?: boolean;
    alpha?: number;
    /** Turned by this round its foot, radians (a tuft on a slope). */
    angle?: number;
}

/**
 * The world shown beyond the field's edges, px (`x` left and right, `top`, `bottom`), melting into the screen's
 * background over the outer `fade` px.
 */
export interface FieldBleed {
    x: number;
    top: number;
    bottom: number;
    fade: number;
}

/** A line or a circle drawn over the field (aim, path, ghost ball). */
export interface FieldGuide {
    points?: FieldPoint[];
    circle?: { x: number; y: number; radius: number };
    color: number;
    width?: number;
    alpha?: number;
    dashed?: boolean;
}

export interface PhysicsFieldConfig {
    /** Size of the field, px (= the physics world's units). */
    width: number;
    height: number;
    /** Corner radius of the drawn background. */
    radius: number;
    /** Nothing is drawn outside the field (a long cue, sparks at the edge). */
    clip: boolean;
    /**
     * The world also shown around the field, fading out (`FieldBleed`): the rock and the road of a building game
     * reach the screen's edges and melt into the landscape instead of ending in a straight line; presses still
     * count on the field only. null = the field only (cut at its edge if `clip`).
     */
    bleed: FieldBleed | null;
    /**
     * The most the player may zoom in, × (two fingers pinch and move the view, the mouse wheel zooms at the
     * pointer; the view stays on the field): the building games, for precise building. 1 = no zoom.
     */
    zoom: number;
    /**
     * Whether the field draws its own surface (the picture, or the colour with its edge); false = clear, the
     * screen's background shows through (the building games: one landscape from the title to the buttons).
     */
    surface: boolean;
    /** Draw route markings over floor tiles but below the vehicles and scenery. */
    guidesOnFloor: boolean;
    assets: {
        /** The surface (asset alias), stretched to the field; null = drawn. */
        background: string | null;
        /** Drawn surface and its edge. */
        color: number;
        edge: number;
        /** Default drawn colours of bodies. */
        body: number;
        bodyEdge: number;
        label: number;
    };
}

export interface PhysicsFieldCommands {
    /** All bodies anew. */
    setBodies: FieldBody[];
    addBody: FieldBody;
    removeBody: number;
    /** New places of moving bodies. */
    moveBodies: FieldPose[];
    /** New text on a body. */
    setLabel: { id: number; label: string };
    /** The floor areas anew. */
    setAreas: FieldArea[];
    /** The pictures standing around anew (bushes, piles; [] = none). */
    setDecor: FieldDecor[];
    /** The lines and circles over the field anew ([] = none). */
    setGuides: FieldGuide[];
    /** Sparks flying out of a point. */
    burst: { x: number; y: number; color: number; count?: number; size?: number };
    /** A body swells and settles (a bumper that was hit). */
    pulse: number;
    floatText: FieldPoint & { text: string; color: number };
    /** Whether presses are reported. */
    setInteractive: boolean;
    /** Tints of bodies (white = none): a beam reddening under load. */
    tintBodies: { id: number; tint: number }[];
    /**
     * The part of the world shown (a camera following a truck): `x`, `y` = the world point at the field's
     * top-left, `scale` = zoom (default 1). Presses still come out in world px.
     */
    setView: { x: number; y: number; scale?: number };
}

export interface PhysicsFieldOutput {
    /** A finger / the mouse went down on the field (field px). */
    press: FieldPoint;
    /** It moved while down. */
    drag: FieldPoint;
    /** It came up (also outside the field). */
    release: FieldPoint;
    /** The press turned into a pinch (a second finger came down): forget it, nothing was released. */
    cancel: void;
}

const DEFAULTS: PhysicsFieldConfig = {
    width: 360,
    height: 560,
    radius: 14,
    clip: true,
    bleed: null,
    zoom: 1,
    surface: true,
    guidesOnFloor: false,
    assets: {
        background: null,
        color: 0x10241a,
        edge: 0xc9a24b,
        body: 0xe2b85a,
        bodyEdge: 0x7a5a20,
        label: 0x1a1208,
    },
};

/** How long sparks fly and a pulse lasts, ms. */
const BURST_MS = 520;
const PULSE_MS = 260;
/** The soft mask of a bleeding field is drawn at 1 pixel per this many px (smooth anyway: it is a gradient). */
const BLEED_STEP = 4;
/** Trim strips reach this far past both ends of their edge (no gaps at the corners), px. */
const TRIM_OVERLAP = 3;
/**
 * The top of a trim's picture left out (part of its clear top): a repeating texture sampled right at its edge
 * wraps round to its solid bottom row and drew a thin line along the strip's outer edge.
 */
const TRIM_TOP_CUT = 0.06;
/** The mouse wheel zooms by e^(−deltaY × this). */
const WHEEL_ZOOM = 0.0015;

interface BodyView {
    clip?: Graphics;
    data: FieldBody;
    view: Container;
    /** A rolling ball's skin (it runs as the ball moves). */
    skin?: TilingSprite;
    strip?: RopeGeometry;
    material?: Mesh;
}

/**
 * The field of a game with physics (Билярд, Плинко, Аерохокей, Мини голф, Прашка, Сливане, Пинбол) and of the
 * building games (Мостостроител, Земетресение, Рампа, Камион с товар, Кран, Начертай пътя, Верижна машина, Релси): a
 * surface (or none: `surface: false`, the screen's background shows through; with `bleed` the world goes on around
 * the field and melts into it), textured floor areas (grass, sand, water) with trims along their edges, standing
 * pictures (`setDecor`: bushes, tufts) and the bodies – each its picture, or drawn when the pack has none yet (a
 * glossy ball with its number or band, a box, a rail) – that the game moves every frame from its physics world
 * (`moveBodies`). Over them: guides (aim line, path, ghost ball), sparks and a pulse on hits; tints (a beam
 * reddening under load). Presses, drags and releases come out in field px (the world's units), so the game aims,
 * pulls and flicks. The view can follow a part of a larger world (`setView`: a truck driving on), or the player
 * zooms it (`zoom`: two fingers or the wheel; a press cut short by a pinch comes out as `cancel`). Origin =
 * top-left; `width` × `height` px.
 */
export class PhysicsField extends Component<PhysicsFieldConfig, PhysicsFieldCommands, PhysicsFieldOutput> {
    private readonly surface = new Graphics();
    private readonly picture = new Sprite();
    private readonly areaLayer = new Container({ label: 'areas' });
    private readonly decor = { under: new Container({ label: 'decorUnder' }), back: new Container({ label: 'decorBack' }), front: new Container({ label: 'decorFront' }) };
    private readonly layers = [0, 1, 2, 3].map((i) => new Container({ label: `layer${i}` }));
    private readonly guides = new Graphics();
    private readonly sparks = new Container({ label: 'sparks' });
    private readonly bodies = new Map<number, BodyView>();
    private readonly clipMask = new Graphics();
    /** The soft mask of a bleeding field (a grey gradient: white = shown). */
    private readonly softMask = new Sprite();
    /** Everything that lives in the world (moves with the view). */
    private readonly world = new Container({ label: 'world' });
    private pressable = true;
    private down = false;
    /** The finger (pointer) that pressed. */
    private downId = -1;
    /** The world point at the field's top-left and the zoom. */
    private view = { x: 0, y: 0, scale: 1 };
    /** Fingers down on the field (screen points), for pinching. */
    private readonly fingers = new Map<number, Point>();
    /** A pinch going on: the fingers' distance and the zoom when it began, the world point under their middle. */
    private pinch: { distance: number; scale: number; anchor: FieldPoint } | null = null;

    constructor(settings?: Settings<PhysicsFieldConfig>, context?: ComponentContext) {
        super('PhysicsField', DEFAULTS, settings, context);
        this.world.addChild(this.decor.under, this.areaLayer, this.decor.back, ...this.layers, this.decor.front, this.guides, this.sparks);
        if (this.config.guidesOnFloor) this.world.setChildIndex(this.guides, this.world.getChildIndex(this.layers[1]));
        this.addChild(this.surface, this.picture, this.world, this.clipMask, this.softMask);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.press(e));
        this.on('globalpointermove', (e: FederatedPointerEvent) => this.pointerMove(e));
        this.on('pointerup', (e: FederatedPointerEvent) => this.release(e));
        this.on('pointerupoutside', (e: FederatedPointerEvent) => this.release(e));
        this.on('pointercancel', (e: FederatedPointerEvent) => this.lost(e));
        this.on('wheel', (e: FederatedWheelEvent) => this.wheel(e));
        this.onCommand('setBodies', (list) => {
            for (const id of [...this.bodies.keys()]) this.dropBody(id);
            for (const body of list) this.addBody(body);
        });
        this.onCommand('addBody', (body) => this.addBody(body));
        this.onCommand('removeBody', (id) => this.dropBody(id));
        this.onCommand('moveBodies', (poses) => this.move(poses));
        this.onCommand('setLabel', ({ id, label }) => {
            const body = this.bodies.get(id);
            if (!body) return;
            this.dropBody(id);
            this.addBody({ ...body.data, label });
        });
        this.onCommand('setAreas', (areas) => this.drawAreas(areas));
        this.onCommand('setDecor', (decor) => this.drawDecor(decor));
        this.onCommand('setGuides', (guides) => this.drawGuides(guides));
        this.onCommand('burst', (b) => this.burst(b.x, b.y, b.color, b.count ?? 10, b.size ?? 3));
        this.onCommand('floatText', (data) => this.floatText(data));
        this.onCommand('pulse', (id) => this.pulse(id));
        this.onCommand('setInteractive', (on) => {
            this.pressable = on;
            this.down = false;
        });
        this.onCommand('tintBodies', (tints) => {
            for (const { id, tint } of tints) {
                const body = this.bodies.get(id);
                if (body) body.view.tint = tint;
            }
        });
        this.onCommand('setView', ({ x, y, scale = 1 }) => this.look(x, y, scale));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected render(): void {
        const { width, height, radius, assets } = this.config;
        this.hitArea = new Rectangle(0, 0, width, height);
        const bleed = this.config.bleed;
        this.softMask.visible = !!bleed;
        if (bleed) {
            this.clipMask.clear();
            this.clipMask.visible = false;
            this.drawSoftMask(bleed);
            this.mask = this.softMask;
        } else {
            this.clipMask.clear().rect(0, 0, width, height).fill(0xffffff);
            this.mask = this.config.clip ? this.clipMask : null;
            this.clipMask.visible = this.config.clip;
        }
        const texture = this.config.surface ? this.loadedTexture(assets.background) : null;
        this.surface.clear();
        if (!this.config.surface) {
            this.picture.visible = false;
        } else if (texture) {
            this.picture.texture = texture;
            this.picture.width = width;
            this.picture.height = height;
            this.picture.visible = true;
        } else {
            this.picture.visible = false;
            this.surface.roundRect(0, 0, width, height, radius).fill(assets.color).stroke({ color: assets.edge, width: 2, alpha: 0.8 });
        }
    }

    /** The mask of a bleeding field: white over the field and the bleed, fading to black over the outer `fade` px. */
    private drawSoftMask({ x, top, bottom, fade }: FieldBleed): void {
        const { width, height } = this.config;
        const w = width + 2 * x;
        const h = height + top + bottom;
        const cols = Math.ceil(w / BLEED_STEP);
        const rows = Math.ceil(h / BLEED_STEP);
        const canvas = DOMAdapter.get().createCanvas(cols, rows);
        const ctx = canvas.getContext('2d')!;
        const image = ctx.createImageData(cols, rows);
        // smoothstep from the outer edge inwards, along each axis
        const ramp = (d: number) => {
            const t = Math.max(0, Math.min(1, d / Math.max(1, fade)));
            return t * t * (3 - 2 * t);
        };
        for (let r = 0; r < rows; r++) {
            const py = (r + 0.5) * BLEED_STEP;
            const ay = ramp(Math.min(py, h - py));
            for (let c = 0; c < cols; c++) {
                const px = (c + 0.5) * BLEED_STEP;
                const v = Math.round(255 * ay * ramp(Math.min(px, w - px)));
                const i = (r * cols + c) * 4;
                image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
                image.data[i + 3] = 255;
            }
        }
        ctx.putImageData(image, 0, 0);
        const old = this.softMask.texture;
        this.softMask.texture = Texture.from(canvas as unknown as HTMLCanvasElement);
        if (old !== Texture.EMPTY) old.destroy(true);
        this.softMask.position.set(-x, -top);
        this.softMask.width = w;
        this.softMask.height = h;
    }

    // ---------------------------------------------------------------- bodies

    private addBody(body: FieldBody): void {
        this.dropBody(body.id);
        const view = new Container({ label: `body${body.id}` });
        const texture = this.loadedTexture(body.picture);
        const rolling = this.rollingBall(body);
        let strip: RopeGeometry | undefined;
        let material: Mesh | undefined;
        if (rolling) {
            view.addChild(rolling.ball);
        } else if (texture && body.spine) {
            strip = new RopeGeometry({ width: this.boxOf(body.shape)[1], points: body.spine });
            material = view.addChild(new Mesh({ texture, geometry: strip }));
        } else if (texture) {
            if (body.ballRim !== undefined && body.shape.type === 'circle') {
                const radius = body.shape.radius * (body.pictureScale ?? 1);
                view.addChild(new Graphics().circle(0, 0, radius + 1.8).fill(0x08051c).circle(0, 0, radius + 0.6).fill(body.ballRim));
            }
            const sprite = new Sprite(texture);
            sprite.anchor.set(body.pictureAnchor?.x ?? 0.5, body.pictureAnchor?.y ?? 0.5);
            const [w, h] = body.pictureSize ? [body.pictureSize.width, body.pictureSize.height] : this.boxOf(body.shape);
            const k = body.pictureScale ?? 1;
            const turn = body.pictureTurn ?? 0;
            const across = Math.abs(Math.sin(turn)) > 0.7;
            sprite.width = (across ? h : w) * k;
            sprite.height = (across ? w : h) * k;
            sprite.rotation = turn;
            if (body.mirror) sprite.scale.x *= -1;
            if (body.flip) sprite.scale.y *= -1;
            view.addChild(sprite);
            if (body.roundPicture && body.shape.type === 'circle') {
                sprite.mask = view.addChild(new Graphics().circle(0, 0, body.shape.radius).fill(0xffffff));
            }
        } else {
            view.addChild(this.drawn(body));
        }
        if (body.label) {
            // as big as fits: a ball's number fills it, a box's text fits its width
            const [w, h] = this.boxOf(body.shape);
            const fit = (w * 1.55) / Math.max(1, body.label.length);
            const size = body.shape.type === 'circle' ? Math.min(body.shape.radius * 0.95, fit) : Math.min(h * 0.5, fit, 16);
            view.addChild(this.make(Label, { texts: { text: body.label }, size, weight: '800', font: 'serif', color: body.labelColor ?? this.config.assets.label, anchorX: 0.5, anchorY: 0.5 }));
        }
        view.position.set(body.x, body.y);
        view.rotation = rolling ? 0 : (body.angle ?? 0);
        view.alpha = body.alpha ?? 1;
        const layer = this.layers[Math.max(0, Math.min(3, body.layer ?? 1))];
        layer.addChild(view);
        let clip: Graphics | undefined;
        if (body.clipRect) {
            const { x, y, width, height } = body.clipRect;
            clip = layer.addChild(new Graphics().rect(x, y, width, height).fill(0xffffff));
            view.mask = clip;
        }
        this.bodies.set(body.id, { data: body, view, clip, strip, material, skin: rolling?.skin });
    }

    /** A rolling ball: its skin under a round mask (a repeat's middle on top), its shade over it; null without a skin. */
    private rollingBall(body: FieldBody): { ball: Container; skin: TilingSprite } | null {
        const texture = this.loadedTexture(body.roll?.skin);
        if (!texture || body.shape.type !== 'circle') return null;
        const r = body.shape.radius * (body.pictureScale ?? 1);
        const ball = new Container();
        const skin = new TilingSprite({ texture, width: 2 * r, height: 2 * r });
        skin.position.set(-r, -r);
        const k = (Math.PI * body.shape.radius) / texture.width;
        skin.tileScale.set(k);
        skin.tilePosition.set(r - (texture.width * k) / 2, r - (texture.height * k) / 2);
        const mask = new Graphics().circle(0, 0, r).fill(0xffffff);
        skin.mask = mask;
        ball.addChild(skin, mask);
        const shade = this.loadedTexture(body.roll?.shade);
        if (shade) {
            const light = new Sprite(shade);
            light.anchor.set(0.5);
            light.width = light.height = 2 * r;
            ball.addChild(light);
        }
        return { ball, skin };
    }

    private dropBody(id: number): void {
        const body = this.bodies.get(id);
        if (!body) return;
        this.bodies.delete(id);
        body.view.destroy({ children: true });
        body.strip?.destroy();
        body.clip?.destroy();
    }

    /** A finite palette of strip materials shared for the lifetime of this field. */
    private readonly tints = new Map<string, Texture>();

    private stripTint(source: Texture, colour: number): Texture {
        const key = source.uid + '/' + colour;
        const cached = this.tints.get(key);
        if (cached) return cached;
        const { width, height } = source;
        const canvas = DOMAdapter.get().createCanvas(width, height) as HTMLCanvasElement;
        const ctx = canvas.getContext('2d')!;
        const texture = Texture.from(canvas, true);
        paintFrom(source, texture, (image) => {
            ctx.drawImage(image, 0, 0, width, height);
            const pixels = ctx.getImageData(0, 0, width, height);
            const rgba = pixels.data;
            const rgb = [colour >> 16, (colour >> 8) & 255, colour & 255];
            const peak = Math.max(1, ...rgb);
            for (let i = 0; i < rgba.length; i += 4) {
                const green = rgba[i + 1];
                const strength = Math.min(1, (green - Math.max(rgba[i], rgba[i + 2])) / 24);
                if (strength <= 0) continue;
                for (let c = 0; c < 3; c++) {
                    rgba[i + c] += strength * (green * rgb[c] / peak - rgba[i + c]);
                }
            }
            ctx.putImageData(pixels, 0, 0);
        });
        this.tints.set(key, texture);
        this.once('destroyed', () => texture.destroy(true));
        return texture;
    }

    private move(poses: FieldPose[]): void {
        for (const pose of poses) {
            const body = this.bodies.get(pose.id);
            if (!body) continue;
            if (body.strip && pose.spine) {
                body.strip.points = pose.spine;
                body.strip.update();
                if (body.material && pose.greenTint !== undefined) {
                    const source = this.loadedTexture(body.data.picture);
                    if (source) body.material.texture = this.stripTint(source, pose.greenTint);
                }
            }
            if (body.skin) {
                // rolling: the skin runs as far as the ball went (its top moves forward round its middle)
                body.skin.tilePosition.x += pose.x - body.view.x;
                body.skin.tilePosition.y += pose.y - body.view.y;
            } else if (pose.angle !== undefined) body.view.rotation = pose.angle;
            body.view.position.set(pose.x, pose.y);
        }
    }

    /** Width and height of the box around a shape. */
    private boxOf(shape: FieldShape): [number, number] {
        if (shape.type === 'circle') return [shape.radius * 2, shape.radius * 2];
        if (shape.type === 'box') return [shape.width, shape.height];
        return [shape.length + shape.radius * 2, shape.radius * 2];
    }

    /** A body without a picture: a glossy ball (with a band when striped), a box, a rail. */
    private drawn(body: FieldBody): Graphics {
        const g = new Graphics();
        const color = body.color ?? this.config.assets.body;
        const edge = body.edge ?? this.config.assets.bodyEdge;
        const s = body.shape;
        if (s.type === 'circle') {
            const r = s.radius;
            g.circle(0, 0, r).fill(color);
            if (body.striped) {
                // white caps above and below the band (|y| > h)
                const h = r * 0.52;
                const a = Math.asin(h / r);
                g.moveTo(-Math.cos(a) * r, -h).arc(0, 0, r, Math.PI + a, 2 * Math.PI - a).closePath().fill(0xf4efe2);
                g.moveTo(Math.cos(a) * r, h).arc(0, 0, r, a, Math.PI - a).closePath().fill(0xf4efe2);
            }
            if (body.label) g.circle(0, 0, r * 0.5).fill(0xf8f4ea);
            g.circle(0, 0, r).stroke({ color: edge, width: Math.max(1, r * 0.12), alpha: 0.9 });
            g.ellipse(-r * 0.32, -r * 0.38, r * 0.34, r * 0.22).fill({ color: 0xffffff, alpha: 0.38 });
            return g;
        }
        const [w, h] = this.boxOf(s);
        const radius = s.type === 'capsule' ? s.radius : Math.min(4, w / 6, h / 6);
        g.roundRect(-w / 2, -h / 2, w, h, radius).fill(color).stroke({ color: edge, width: Math.max(1, Math.min(w, h) * 0.08) });
        g.roundRect(-w / 2 + 2, -h / 2 + 1.5, w - 4, Math.max(1, h * 0.18), radius / 2).fill({ color: 0xffffff, alpha: 0.18 });
        return g;
    }

    // ---------------------------------------------------------------- floor, guides, effects

    private drawAreas(areas: FieldArea[]): void {
        for (const child of this.areaLayer.removeChildren()) child.destroy({ children: true });
        for (const area of areas) {
            const shape = new Graphics().poly(area.points.flatMap((p) => [p.x, p.y]));
            const texture = this.loadedTexture(area.picture);
            if (texture) {
                const xs = area.points.map((p) => p.x);
                const ys = area.points.map((p) => p.y);
                const left = Math.min(...xs);
                const top = Math.min(...ys);
                const tiling = new TilingSprite({ texture, width: Math.max(...xs) - left, height: Math.max(...ys) - top });
                tiling.position.set(left, top);
                const k = (area.tile ?? 128) / texture.width;
                tiling.tileScale.set(k);
                tiling.tilePosition.set(-left, -top);
                const mask = shape.fill(0xffffff);
                tiling.mask = mask;
                tiling.alpha = area.alpha ?? 1;
                this.areaLayer.addChild(tiling, mask);
            } else {
                shape.fill({ color: area.color, alpha: area.alpha ?? 1 });
                this.areaLayer.addChild(shape);
            }
            if (area.edge !== undefined) this.areaLayer.addChild(new Graphics().poly(area.points.flatMap((p) => [p.x, p.y])).stroke({ color: area.edge, width: 2, alpha: 0.7 }));
            for (const trim of area.trims ?? []) this.drawTrim(area.points, trim);
        }
    }

    /** A trim's strips on the area's edges that face its way (the picture's top edge out of the area). */
    private drawTrim(points: FieldPoint[], trim: FieldTrim): void {
        const texture = this.loadedTexture(trim.picture);
        if (!texture || points.length < 3) return;
        // the outward normal of an edge a → b depends on which way round the polygon goes
        let area2 = 0;
        for (let i = 0; i < points.length; i++) {
            const a = points[i];
            const b = points[(i + 1) % points.length];
            area2 += a.x * b.y - b.x * a.y;
        }
        const turn = area2 > 0 ? 1 : -1;
        const k = trim.height / texture.height;
        for (let i = 0; i < points.length; i++) {
            const a = points[i];
            const b = points[(i + 1) % points.length];
            const length = Math.hypot(b.x - a.x, b.y - a.y);
            if (length < 2) continue;
            const n = { x: (turn * (b.y - a.y)) / length, y: (turn * -(b.x - a.x)) / length };
            const up = n.y < -0.6;
            const side = Math.abs(n.y) <= 0.6;
            if ((trim.faces === 'up' && !up) || (trim.faces === 'side' && !side)) continue;
            // along the edge so that the picture's top faces out: t = n turned a quarter back
            const t = { x: -n.y, y: n.x };
            const start = a.x * t.x + a.y * t.y <= b.x * t.x + b.y * t.y ? a : b;
            const along = start.x * t.x + start.y * t.y - TRIM_OVERLAP;
            const cut = trim.height * TRIM_TOP_CUT;
            const out = trim.height - trim.sink - cut;
            const strip = new TilingSprite({ texture, width: length + 2 * TRIM_OVERLAP, height: trim.height - cut });
            strip.tileScale.set(k);
            strip.tilePosition.set(-along, -cut);
            strip.rotation = Math.atan2(n.x, -n.y);
            strip.position.set(start.x + n.x * out - t.x * TRIM_OVERLAP, start.y + n.y * out - t.y * TRIM_OVERLAP);
            this.areaLayer.addChild(strip);
        }
    }

    /** The standing pictures anew, each in its proportions with its foot on its point. */
    private drawDecor(list: FieldDecor[]): void {
        for (const layer of Object.values(this.decor)) for (const child of layer.removeChildren()) child.destroy();
        for (const item of list) {
            const texture = this.loadedTexture(item.picture);
            if (!texture) continue;
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5, 1);
            sprite.width = item.width;
            sprite.height = (item.width * texture.height) / texture.width;
            if (item.mirror) sprite.scale.x *= -1;
            sprite.position.set(item.x, item.y);
            sprite.rotation = item.angle ?? 0;
            sprite.alpha = item.alpha ?? 1;
            this.decor[item.depth ?? 'back'].addChild(sprite);
        }
    }

    private drawGuides(guides: FieldGuide[]): void {
        const g = this.guides;
        g.clear();
        for (const guide of guides) {
            const style = { color: guide.color, width: guide.width ?? 2, alpha: guide.alpha ?? 0.85 };
            if (guide.circle) g.circle(guide.circle.x, guide.circle.y, guide.circle.radius).stroke(style);
            const pts = guide.points ?? [];
            if (pts.length < 2) continue;
            if (!guide.dashed) {
                g.moveTo(pts[0].x, pts[0].y);
                for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
                g.stroke({ ...style, cap: 'round', join: 'round' });
                continue;
            }
            // dashes of 7 px with gaps of 6 px along the whole polyline
            let on = true;
            let left = 7;
            for (let i = 1; i < pts.length; i++) {
                let a = pts[i - 1];
                const b = pts[i];
                let length = Math.hypot(b.x - a.x, b.y - a.y);
                while (length > 0) {
                    const d = Math.min(left, length);
                    const t = d / length;
                    const c = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
                    if (on) g.moveTo(a.x, a.y).lineTo(c.x, c.y);
                    length -= d;
                    left -= d;
                    a = c;
                    if (left <= 0) {
                        on = !on;
                        left = on ? 7 : 6;
                    }
                }
            }
            g.stroke({ ...style, cap: 'round' });
        }
    }

    private burst(x: number, y: number, color: number, count: number, size: number): void {
        for (let i = 0; i < count; i++) {
            const spark = new Graphics().circle(0, 0, size * (0.6 + Math.random() * 0.6)).fill(color);
            spark.position.set(x, y);
            this.sparks.addChild(spark);
            const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
            const reach = 18 + Math.random() * 22;
            tween(spark.position, { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach }, BURST_MS, ease.outQuad);
            tween(spark, { alpha: 0 }, BURST_MS, ease.inQuad).done.then(() => spark.destroy());
        }
    }

    private floatText({ x, y, text, color }: PhysicsFieldCommands['floatText']): void {
        const label = new Text({ label: 'score', text, style: {
            fontFamily: 'Arial, sans-serif', fontWeight: '900', fontSize: 17, fill: color,
            stroke: { color: 0x080520, width: 4, join: 'round' },
        } });
        label.anchor.set(0.5);
        const margin = label.width / 2 + 4;
        label.x = Math.min(this.config.width - margin, Math.max(margin, x));
        label.y = y - 18;
        // Stack quick successive hits without hiding the newest score.
        for (const old of this.sparks.children) {
            if (old.label === 'score' && Math.abs(old.x - label.x) < label.width && Math.abs(old.y - label.y) < 20) {
                label.y = old.y + 21;
            }
        }
        this.sparks.addChild(label);
        tween(label, { y: label.y - 52 }, 850, ease.outQuad);
        void tween(label, { alpha: 0 }, 850, ease.inQuad).done.then(() => {
            if (!label.destroyed) label.destroy();
        });
    }

    private pulse(id: number): void {
        const view = this.bodies.get(id)?.view;
        if (!view) return;
        view.scale.set(1.18);
        tween(view.scale, { x: 1, y: 1 }, PULSE_MS, ease.outQuad);
    }

    // ---------------------------------------------------------------- pointer

    private point(e: FederatedPointerEvent): FieldPoint {
        const p = e.getLocalPosition(this.world);
        return { x: p.x, y: p.y };
    }

    private press(e: FederatedPointerEvent): void {
        // a mouse has one pointer: nothing of an earlier press can still be down
        if (e.pointerType === 'mouse') this.fingers.clear();
        this.fingers.set(e.pointerId, e.global.clone());
        if (this.config.zoom > 1 && this.fingers.size === 2) {
            // a second finger: the press becomes a pinch
            if (this.down) {
                this.down = false;
                this.notify('cancel');
            }
            this.startPinch();
            return;
        }
        if (this.fingers.size > 1 || !this.pressable) return;
        this.down = true;
        this.downId = e.pointerId;
        this.notify('press', this.point(e));
    }

    private pointerMove(e: FederatedPointerEvent): void {
        if (this.fingers.has(e.pointerId)) this.fingers.set(e.pointerId, e.global.clone());
        if (this.pinch) this.movePinch();
        else if (this.down && e.pointerId === this.downId) this.notify('drag', this.point(e));
    }

    private release(e: FederatedPointerEvent): void {
        this.fingers.delete(e.pointerId);
        if (this.pinch) {
            // the pinch ends with its first finger up; the other one does nothing until it is lifted
            if (this.fingers.size < 2) this.pinch = null;
            return;
        }
        if (!this.down || e.pointerId !== this.downId) return;
        this.down = false;
        this.notify('release', this.point(e));
    }

    /** The browser took a finger away (a system gesture): it is forgotten, and a press it made is cancelled. */
    private lost(e: FederatedPointerEvent): void {
        this.fingers.delete(e.pointerId);
        if (this.fingers.size < 2) this.pinch = null;
        if (this.down && e.pointerId === this.downId) {
            this.down = false;
            this.notify('cancel');
        }
    }

    // ---------------------------------------------------------------- the view and zooming

    /** Shows the world from `x`, `y` (its point at the field's top-left) at `scale`; a zoomable field keeps the view on itself. */
    private look(x: number, y: number, scale: number): void {
        if (this.config.zoom > 1) {
            const { width, height } = this.config;
            x = Math.max(0, Math.min(width - width / scale, x));
            y = Math.max(0, Math.min(height - height / scale, y));
        }
        this.view = { x, y, scale };
        this.world.scale.set(scale);
        this.world.position.set(-x * scale, -y * scale);
    }

    /** The world point under a point of the field. */
    private worldAt(local: PointData): FieldPoint {
        return { x: this.view.x + local.x / this.view.scale, y: this.view.y + local.y / this.view.scale };
    }

    /** Zooms to `scale` keeping the world point `anchor` under the field point `local`. */
    private zoomAt(anchor: FieldPoint, local: PointData, scale: number): void {
        const k = Math.max(1, Math.min(this.config.zoom, scale));
        this.look(anchor.x - local.x / k, anchor.y - local.y / k, k);
    }

    private middle(): { local: Point; distance: number } {
        const [a, b] = [...this.fingers.values()];
        return { local: this.toLocal({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)) };
    }

    private startPinch(): void {
        const { local, distance } = this.middle();
        this.pinch = { distance, scale: this.view.scale, anchor: this.worldAt(local) };
    }

    /** The fingers' distance zooms, their middle moves the view. */
    private movePinch(): void {
        const pinch = this.pinch!;
        const { local, distance } = this.middle();
        this.zoomAt(pinch.anchor, local, (pinch.scale * distance) / pinch.distance);
    }

    private wheel(e: FederatedWheelEvent): void {
        if (this.config.zoom <= 1) return;
        const local = this.toLocal(e.global);
        this.zoomAt(this.worldAt(local), local, this.view.scale * Math.exp(-e.deltaY * WHEEL_ZOOM));
    }
}
