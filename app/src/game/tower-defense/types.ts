/** A point on the map, in map units (the pixels of the board picture). */
export interface Point {
    x: number;
    y: number;
}

/** What one kind of tower does. Times are in ms. */
export interface TowerSpec {
    cost: number;
    damage: number;
    /** Time between two shots. */
    intervalMs: number;
    /** Reach, in map units, from the centre of the pad. */
    radius: number;
    /** Optional slowing: the target's speed drops by `amount` (0.35 = 35 %) for `durationMs`; a new hit renews it. */
    slow?: { amount: number; durationMs: number };
    /** Optional area damage: every enemy within this many map units of the target (the target too) takes `damage`. */
    splash?: number;
}

/** What one kind of enemy is. */
export interface EnemySpec {
    /** Durability (hit points). */
    hp: number;
    /** Map units per second. */
    speed: number;
    /** Supplies for destroying it. */
    reward: number;
}

/** One wave: who comes, in this order, one every `spacingMs`. */
export interface WaveSpec {
    enemies: readonly string[];
    spacingMs: number;
}

/** Everything that defines one tower-defense game (the map, the prices, the waves). Data only – no rules. */
export interface TowerDefenseRules {
    /** The fixed route from the entrance to the exit, corner by corner. */
    route: readonly Point[];
    /** Centres of the places where a tower may stand. */
    pads: readonly Point[];
    towers: Record<string, TowerSpec>;
    enemies: Record<string, EnemySpec>;
    waves: readonly WaveSpec[];
    startBase: number;
    startSupplies: number;
    /** Supplies for every wave the base survives (given once, when the wave is cleared). Default 0. */
    waveReward?: number;
    /** May towers be built while a wave runs? Default true; false = only in preparation and between waves. */
    buildDuringWave?: boolean;
    /** The fixed step of the simulation, ms (one `TICK` event = one step). */
    stepMs: number;
}

export interface Tower {
    pad: number;
    kind: string;
    /** Time until the next shot, ms. */
    cooldownMs: number;
}

export interface Enemy {
    id: number;
    kind: string;
    hp: number;
    /** Distance walked along the route. */
    dist: number;
    /** Time the slowing still lasts, ms (0 = not slowed). */
    slowMs: number;
    /** The part of the speed the slowing takes off (0.35 = 35 %). */
    slowBy: number;
}

/** The running wave. */
export interface WaveState {
    /** Enemies not yet released. */
    queue: string[];
    /** Time until the next one comes out, ms. */
    nextInMs: number;
}

export type Outcome = 'won' | 'lost' | null;

/** The whole state of the game (the machine's context). */
export interface TowerDefenseContext {
    rules: TowerDefenseRules;
    /** Hit points of the base. */
    base: number;
    supplies: number;
    /** Waves started so far. */
    wave: number;
    running: WaveState | null;
    towers: Tower[];
    enemies: Enemy[];
    nextEnemyId: number;
    /** The tower kind chosen for building, or null. */
    selected: string | null;
    /** Where the machine was paused (to go back to). */
    pausedIn: 'ready' | 'wave' | null;
    outcome: Outcome;
    /** Simulated time, ms. */
    time: number;
}

export type DeniedReason = 'noTower' | 'occupied' | 'funds' | 'noPad' | 'busy';

/** What the logic announces; the game turns it into pictures and sounds. */
export type TowerDefenseEmitted =
    | { type: 'started' }
    | { type: 'selected'; kind: string | null }
    | { type: 'built'; pad: number; kind: string }
    | { type: 'denied'; reason: DeniedReason; need?: number }
    | { type: 'waveStarted'; wave: number; count: number }
    | { type: 'shot'; pad: number; kind: string; enemy: number; from: Point; to: Point; killed: boolean; splash?: number }
    | { type: 'killed'; id: number; kind: string; reward: number; at: Point }
    | { type: 'leaked'; id: number }
    | { type: 'waveCleared'; wave: number; reward: number }
    | { type: 'won' }
    | { type: 'lost' };

export type TowerDefenseEvent =
    | { type: 'SELECT'; kind: string | null }
    | { type: 'CANCEL' }
    | { type: 'BUILD'; pad: number }
    | { type: 'START_WAVE' }
    | { type: 'TICK' }
    | { type: 'PAUSE' }
    | { type: 'RESUME' }
    | { type: 'RESTART' };

/** The states the game shows (machine tags). */
export type TowerDefensePhase = 'ready' | 'wave' | 'paused' | 'won' | 'lost';

export interface TowerDefenseInput {
    rules: TowerDefenseRules;
}
