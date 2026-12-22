/** The data `DefenseField` takes and gives: its config, commands, output and the views of towers, enemies and people. */
import type { BuildPadStatus } from '../elements';
import type { RoadSection } from './DefenseRoad';
import type { WaterScene } from './DefenseWater';

export interface FieldAttack {
    source: string;
    target: string;
    from: DefensePoint;
    to: DefensePoint;
    style: 'spell' | 'throw' | 'volley' | 'smash' | 'melee' | 'bolt' | 'pulse' | 'hostile';
}

export interface DefensePoint {
    x: number;
    y: number;
}

export interface DefenseTowerView {
    /** Pad index the tower stands on. */
    pad: number;
    kind: string;
    /** 1 = as built (no badge); 2, 3… get a Roman numeral and a slightly bigger picture. */
    level?: number;
    /** Held by the enemy: the picture is dimmed and carries the enemy's sign; no garrison shown. */
    taken?: boolean;
    /** The part of the building left (0…1), shown as a meter when below 1; null / missing = it can not be broken. */
    building?: number | null;
    /** Soldiers in it now and at most (a plate at its foot); null / missing = no garrison. */
    soldiers?: { now: number; max: number } | null;
    /** A builder upgrades it: how far (0…1); null / missing = nobody works on it. */
    work?: number | null;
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
    /** It stands and hits (a breaker at a tower): the picture swings instead of walking. */
    acting?: boolean;
}

/** One of the player's people (a builder, a squad) walking on the map or working at a tower. */
export interface DefenseUnitView {
    soldiers?: number;
    pad?: number;
    id: number;
    kind: string;
    x: number;
    y: number;
    /** 0…1 of its hit points left. */
    ratio: number;
    /** At work (a builder at its tower): it bobs in place. */
    working: boolean;
}

/** A walk cycle in one picture: `frames` equal frames in one row, played at `fps`. */
export interface DefenseSheet {
    texture: string;
    frames: number;
    fps: number;
}

/** How an enemy kind walks: `front` = towards the viewer (used while it goes down the map), `side` = to the right (mirrored while it goes left). */
export interface DefenseMotion {
    front?: DefenseSheet;
    side?: DefenseSheet;
}

export interface DefenseFieldConfig {
    /** Width on screen, px; the height follows the map's shape. */
    width: number;
    /** The pack's address for the 3D troops and towers (`host.packUrl`); '' = sprites only. */
    models: string;
    /** Size of the map picture in map units. */
    map: { width: number; height: number };
    /** Centres of the pads, in map units. */
    pads: DefensePoint[];
    /** Where the enemies come in and where the base stands, in map units. */
    entry: DefensePoint;
    base: DefensePoint;
    /** Sizes in map units (pictures keep their shape inside a square of that side; a pad picture is `padSize` wide). */
    padSize: number;
    hitSize: number;
    towerSize: number;
    enemySize: number;
    /** Enemy kind → its size as a part of `enemySize` (a heavy one bigger); 1 when missing. */
    enemyScale: Record<string, number>;
    /** Enemy kind → a tint of its picture (a chief in gold); none when missing. */
    enemyTint: Record<string, number>;
    /** Size of one figure of the player's people, map units. */
    unitSize: number;
    /** Unit kind → how many figures stand for it (a squad shows three); 1 when missing. */
    unitCrowd: Record<string, number>;
    baseSize: number;
    /** Pictures stand on their point (a tower's foot on its pad, an enemy's feet on the route) instead of being centred on it. */
    standing: boolean;
    /** 3D troops with a reserve squad near this camp, or the legacy sprites when absent. */
    camp: DefensePoint | null;
    /** Draw the entrance arrows, the base ring and their captions (off when the map picture shows them). */
    marks: boolean;
    /**
     * Running water: `assets.water` (a picture of the water over `area`, map units, transparent where nothing may
     * move) is laid on the map and rippled by `assets.flow` (a tileable displacement map) scrolling down at `speed`
     * map units a second; `strength` = how far it moves, px. Off without an area or the two pictures.
     */
    water: {
        area: { x: number; y: number; width: number; height: number } | null;
        speed: number;
        strength: number;
        /** Optional flow paths and splash zones for each board, independent of the displacement map. */
        currents?: { portrait: WaterScene; wide: WaterScene };
    };
    verges?: { portrait: RoadSection[]; wide: RoadSection[] };
    texts: { entry: string; base: string };
    assets: {
        /** The map picture (asset alias); null = a plain drawn ground. */
        board: string | null;
        wideBoard?: string | null;
        roadside?: string | null;
        base: string | null;
        /** Tower kind → picture alias. */
        towers: Record<string, string>;
        /** Enemy kind → picture alias (a still picture; with `motion` it is not needed). */
        enemies: Record<string, string>;
        /** Enemy kind → walk cycles; kinds without one walk as a still picture that sways. */
        motion: Record<string, DefenseMotion>;
        /** Unit kind → picture alias of the player's people (a still picture that sways while it walks). */
        units: Record<string, string>;
        /** The enemy's sign on a tower it took (null = the tower is only dimmed). */
        taken: string | null;
        /** Picture of a build pad (null = drawn squares). */
        pad: string | null;
        village?: { first: number; empty: string; buildings: Record<string, string> };
        /** The running water over `water.area`, and the map that moves it (see `water`). */
        water: string | null;
        flow: string | null;
    };
}

/** How the map is cut and scaled to the screen (set by the game on every layout). */
export interface FieldViewport {
    width: number;
    height: number;
    scale: number;
    wide: boolean;
    project: (point: DefensePoint) => DefensePoint;
}

export interface DefenseFieldCommands {
    setViewport: FieldViewport;
    /** The status of every pad, in pad order. */
    setFacilities: Record<number, string>;
    setPads: BuildPadStatus[];
    setTowers: DefenseTowerView[];
    setEnemies: DefenseEnemyView[];
    setUnits: DefenseUnitView[];
    /** A reach circle around a pad (map units); null hides it. */
    showRange: { pad: number; radius: number; depth?: number } | null;
    /** A flash from a tower to its target; `hostile` = a tower the enemy took shoots at one of the player's people (red). */
    shoot: { from: DefensePoint; to: DefensePoint; kind: string; hostile?: boolean };
    /** An enemy's throw (a spear) at one of the player's people or at a tower's garrison. */
    strike: { from: DefensePoint; to: DefensePoint; target: 'unit' | 'tower' };
    /** A blow on the tower on this pad: it shakes, dust flies. */
    smash: number;
    /** The tower on this pad fell: a cloud of dust and stones. */
    fall: number;
    /** The base was hit: it flashes. */
    hitBase: void;
    dropGate: void;
    /** The keyboard cursor stands on this pad (null = nowhere). */
    setCursor: number | null;
    /** How fast the game runs (1, 2, 4…): walk cycles, sways and blows follow it. */
    setSpeed: number;
    freeze: boolean;
    attack: FieldAttack;
    casualty: string;
    resetActors: void;
}

export interface DefenseFieldOutput {
    /** A pad or the tower on it was tapped (its index). */
    tapPad: number;
    /** The pointer is over a pad or its tower (its index), or left (null). */
    pointPad: number | null;
    /** The map was tapped away from the pads and towers. */
    tapGround: void;
}
