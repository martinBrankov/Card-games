/**
 * The test of „Земетресение“ (pure): the water tank is put on the middle of the tower's top platform (its
 * highest joints share its weight; Martin: „put it in the centre of the built platform“); after a moment of
 * calm the ground sways (stronger and stronger, then calming), then the wind blows. The tower passes when
 * the tank is still at the line at the end; it fails when the tank falls below it.
 */
import type { Truss, TrussNode } from '../truss';
import type { Structure } from '../build-kit/structure';
import type { QuakeLevel } from './levels';

/** The calm, the quake, the wind, and the end, s. */
export const CALM_S = 1;
export const QUAKE_S = 6;
export const WIND_S = 3;
export const END_S = CALM_S + QUAKE_S + WIND_S + 1;
/** The tank may sag this far below the line, px; this far below it the tower has fallen. */
const SAG = 14;
const FALLEN = 60;
/** Joints this close below the highest one are the platform the tank stands on, px. */
const PLATFORM = 3;

export type ShakeStage = 'calm' | 'quake' | 'wind' | 'still';
export type ShakeResult = 'stood' | 'fell' | null;

/** The top joint (the highest; of equal ones the one nearest the middle), or null when there is none. */
export function topJoint(s: Structure, middle: number): TrussNode | null {
    let best: TrussNode | null = null;
    for (const node of s.nodes.values()) {
        if (node.fixed) continue;
        if (!best || node.y < best.y - 0.5 || (Math.abs(node.y - best.y) <= 0.5 && Math.abs(node.x - middle) < Math.abs(best.x - middle))) best = node;
    }
    return best;
}

/** The platform the tank is put on: the highest free joints (within `PLATFORM` px of the top one); none without any. */
export function platform(s: Structure): TrussNode[] {
    const free = [...s.nodes.values()].filter((n) => !n.fixed);
    if (!free.length) return [];
    const top = Math.min(...free.map((n) => n.y));
    return free.filter((n) => n.y <= top + PLATFORM);
}

/** Where a tank on these joints stands: their middle, and how the line from the left one to the right one leans. */
export function standOn(nodes: readonly TrussNode[]): { x: number; y: number; angle: number } {
    if (!nodes.length) return { x: 0, y: Infinity, angle: 0 };
    const x = nodes.reduce((sum, n) => sum + n.x, 0) / nodes.length;
    const y = nodes.reduce((sum, n) => sum + n.y, 0) / nodes.length;
    const left = nodes.reduce((a, b) => (b.x < a.x ? b : a));
    const right = nodes.reduce((a, b) => (b.x > a.x ? b : a));
    return { x, y, angle: left === right ? 0 : Math.atan2(right.y - left.y, right.x - left.x) };
}

/** How strong the quake is at test time `t` (0…1): it grows for two thirds of its time, then calms. */
export function quakeStrength(t: number): number {
    const q = (t - CALM_S) / QUAKE_S;
    if (q <= 0 || q >= 1) return 0;
    return q < 0.67 ? q / 0.67 : (1 - q) / 0.33;
}

/** Runs one tower's test: moves the anchors, blows the wind, watches the tank. */
export class Shake {
    /** The joints the tank stands on (they share its weight). */
    private readonly under: TrussNode[];
    private readonly anchors: { node: TrussNode; x: number }[];

    constructor(
        truss: Truss,
        s: Structure,
        private readonly level: QuakeLevel,
    ) {
        this.under = platform(s);
        for (const node of this.under) node.setMass(node.mass + level.weight / this.under.length);
        this.anchors = [...s.nodes.values()].filter((n) => n.fixed).map((node) => ({ node, x: node.x }));
        truss.beforeSubstep = (_h, time) => {
            const dx = level.sway * quakeStrength(time) * Math.sin(2 * Math.PI * level.hz * (time - CALM_S));
            for (const a of this.anchors) a.node.x = a.x + dx;
        };
        truss.forces = (node, h) => {
            const t = truss.time;
            if (t < CALM_S + QUAKE_S || t > CALM_S + QUAKE_S + WIND_S) return;
            // gusts: the wind rises and falls twice
            const gust = 0.6 + 0.4 * Math.sin(((t - CALM_S - QUAKE_S) / WIND_S) * Math.PI * 4);
            node.vx += level.wind * gust * h;
        };
    }

    /** Where the tank is now: the middle of its platform. */
    get tank(): { x: number; y: number; angle: number } {
        return standOn(this.under);
    }

    stage(t: number): ShakeStage {
        return t < CALM_S ? 'calm' : t < CALM_S + QUAKE_S ? 'quake' : t < CALM_S + QUAKE_S + WIND_S ? 'wind' : 'still';
    }

    /** After a frame at test time `t`: stood (at the end, the tank at the line), fell, or null. */
    update(t: number): ShakeResult {
        const y = this.tank.y;
        if (y > this.level.mark + FALLEN) return 'fell';
        if (t < END_S) return null;
        return y <= this.level.mark + SAG ? 'stood' : 'fell';
    }
}
