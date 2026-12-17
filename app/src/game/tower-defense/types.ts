/** A point on the map, in map units (the pixels of the board picture). */
export interface Point {
    x: number;
    y: number;
}

/** What a tower does at one of its levels. Times are in ms. */
export interface TowerLevel {
    /** What this level costs: building the tower (level 1) or the upgrade to it (levels 2, 3…). */
    cost: number;
    damage: number;
    /** Time between two shots. */
    intervalMs: number;
    /** Reach, in map units, from the centre of the pad. */
    radius: number;
    /** Optional slowing: the target's speed drops by `amount` (0.35 = 35 %) for `durationMs`; a new hit renews it. */
    slow?: { amount: number; durationMs: number };
    /** Durability of the building: enemies with `EnemySpec.breaker` knock it down (0 = the tower is gone). Missing = it can not be broken. */
    hp?: number;
    /** Soldiers inside at most: enemies with `EnemySpec.attack` kill them, and with none left the enemy takes the tower. Missing = no garrison (it can not be taken). */
    troops?: number;
}

/** One kind of tower: its first level (what is built) and its upgrades (levels 2, 3…, built by a builder). */
export interface TowerSpec extends TowerLevel {
    upgrades?: readonly TowerLevel[];
}

/** What one kind of enemy is. */
export interface EnemySpec {
    /** Durability (hit points). */
    hp: number;
    /** Map units per second. */
    speed: number;
    /** Supplies for destroying it. */
    reward: number;
    /** Points of the base it takes when it reaches the exit (1 when missing). */
    harm?: number;
    /** It throws at the player's people and at tower garrisons within `radius` while it walks: `damage` every `intervalMs`. */
    attack?: { damage: number; intervalMs: number; radius: number };
    /**
     * A breaker: it leaves the road for a tower whose pad is within `seek` of it, stops `reach` from the pad,
     * hits the building (`damage` every `intervalMs`) until it falls, then goes back to the road and on.
     */
    breaker?: { damage: number; intervalMs: number; seek: number; reach: number };
}

/** One wave: who comes, in this order, one every `spacingMs`. */
export interface WaveSpec {
    enemies: readonly string[];
    spacingMs: number;
}

/** The player's people: builders (repair, upgrade) and squads of reinforcements, sent from the camp. */
export interface CrewRules {
    builders?: number;
    squads?: number;
    /** Where they set out from, map units. */
    camp: Point;
    /** Join the road at this vertex and follow it back to the turn for the given pad. */
    road?: { join: number; exits: readonly number[] };
    combat?: { range: number; contact: number; intervalMs: number; ranged: number; melee: number };
    /** Map units per second. */
    speed: number;
    /** Hit points of one soldier (in a garrison or a squad). */
    soldierHp: number;
    /** Hit points of a builder. */
    builderHp: number;
    /** A squad of reinforcements: how many soldiers and what it costs. */
    squad: { soldiers: number; cost: number };
    /** A repair: what it costs and how much of the building a builder puts back per second. */
    repair: { cost: number; perSecond: number };
    /** How long a builder works on an upgrade, ms. */
    upgradeMs: number;
    /** How close to a pad (map units) a builder works and a squad goes in. */
    reach: number;
}

/** Everything that defines one tower-defense game (the map, the prices, the waves). Data only – no rules. */
export interface TowerDefenseRules {
    /** Road endpoint defended by a tower of this kind. */
    gate?: { kind: string; contact: number };
    /** One combat profile for the two rival spellcasters. */
    heroes?: { ally: string; rival: string; hp: number; speed: number; range: number; damage: number; intervalMs: number; blast: number; spellMs: number; splash: number; post: number };
    /** Width and foreshortening of a circular ground radius in illustrated map units. */
    /** Map the centre and target into the same plane as the displayed ellipse. */
    reachPlane?: (point: Point) => Point;
    reachWidth?: number;
    reachDepth?: number;
    /** The fixed route from the entrance to the exit, corner by corner. */
    route: readonly Point[];
    /** Centres of the places where a tower may stand. */
    pads: readonly Point[];
    village?: {
        sites: readonly Point[];
        buildings: Record<string, { cost: number; upgrades: number[]; bonuses: number[] }>;
    };
    towers: Record<string, TowerSpec>;
    enemies: Record<string, EnemySpec>;
    waves: readonly WaveSpec[];
    startBase: number;
    startSupplies: number;
    /** The fixed step of the simulation, ms (one `TICK` event = one step). */
    stepMs: number;
    /** After a wave is cleared the next one starts by itself this long later, ms, unless the player starts it first; missing = it waits for the player. */
    waveBreakMs?: number;
    /** The part of what a tower cost (with its upgrades) that the player gets back for pulling it down. */
    refund: number;
    /** Builders and reinforcements; missing = towers are only built and pulled down. */
    crew?: CrewRules;
    /**
     * A tower the enemy took shoots at the player's people in its reach (builders, squads) with this part of its
     * damage, at its own pace; missing or 0 = a taken tower is silent.
     */
    takenFire?: number;
}

/** Who holds a tower: the player, or the enemy who killed its garrison. */
export type Owner = 'player' | 'enemy';

export interface Tower {
    pad: number;
    kind: string;
    /** 1 = as built; every upgrade adds one. */
    level: number;
    /** Time until the next shot, ms. */
    cooldownMs: number;
    /** Durability of the building left (0 when its kind has none). */
    hp: number;
    /** Hit points of the garrison (soldiers × `crew.soldierHp`; 0 when its kind has none). */
    guard: number;
    owner: Owner;
    /** What the player paid for it (the building and its upgrades); the refund is a part of it. */
    paid: number;
}

/** Where a breaker is while it is off the road. */
export interface EnemyAway {
    /** The pad of the tower it goes for. */
    pad: number;
    /** Going there, hitting it, coming back to the road (to the point it left). */
    phase: 'go' | 'hit' | 'back';
    rejoin?: number;
    at: Point;
}

export interface Enemy {
    spellMs?: number;
    besieging?: boolean;
    lane?: number;
    id: number;
    kind: string;
    hp: number;
    /** Distance walked along the route (a breaker off the road keeps the point it left). */
    dist: number;
    /** Time the slowing still lasts, ms (0 = not slowed). */
    slowMs: number;
    /** The part of the speed the slowing takes off (0.35 = 35 %). */
    slowBy: number;
    /** Time until its next throw or blow, ms. */
    cooldownMs: number;
    /** Off the road (a breaker), or null. */
    away: EnemyAway | null;
}

/** What one of the player's people was sent for. */
export type Job = 'reinforce' | 'repair' | 'upgrade';

/** One of the player's people on the map: a squad going to a tower, or a builder going to / working at it. */
export interface Unit {
    spellMs?: number;
    id: number;
    /** A squad brings soldiers (`reinforce`); a builder repairs or upgrades. */
    kind: 'squad' | 'builder' | 'legatus';
    job: Job;
    initialHp?: number;
    pad: number;
    at: Point;
    hp: number;
    /** A builder at its tower, working. */
    working: boolean;
    /** Time worked on an upgrade so far, ms. */
    workedMs: number;
    /** Distance along the dispatch route from the camp. */
    travelled: number;
    cooldownMs: number;
}

/** The running wave. */
export interface WaveState {
    concurrent?: { queue: string[]; nextInMs: number; spacingMs: number; lane: number }[];
    spacingMs?: number;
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
    gateCooldown: number;
    builders: number;
    squads: number;
    supplies: number;
    /** Waves started so far. */
    wave: number;
    running: WaveState | null;
    /** Time left until the next wave starts by itself, ms (between waves, after the first one); null = no countdown. */
    nextWaveInMs: number | null;
    towers: Tower[];
    facilities: Record<number, string>;
    facilityLevels: Record<number, number>;
    /** Fractional bonuses in hundredths, carried between individual awards. */
    recruitmentCarry: number;
    recoveryCarry: number;
    incomeCarry: number;
    recovered: number;
    enemies: Enemy[];
    nextEnemyId: number;
    /** The player's people on the map. */
    units: Unit[];
    nextUnitId: number;
    /** The tower kind chosen for building, or null. */
    selected: string | null;
    /** Where the machine was paused (to go back to). */
    pausedIn: 'ready' | 'wave' | null;
    outcome: Outcome;
    /** Simulated time, ms. */
    time: number;
}

/**
 * Why an order was refused: nothing chosen / no such pad / the pad is taken / not enough supplies (building);
 * no tower there / the enemy holds it / nothing to do (garrison or building whole) / the last level / someone is
 * already on the way / no crew in these rules (orders).
 */
export type DeniedReason = 'noForge' | 'noTower' | 'occupied' | 'funds' | 'noPad' | 'empty' | 'enemyTower' | 'full' | 'maxLevel' | 'busy' | 'noCrew' | 'noBuilder' | 'noSquad';

/** What the logic announces; the game turns it into pictures and sounds. */
export type TowerDefenseEmitted =
    | { type: 'started' }
    | { type: 'selected'; kind: string | null }
    | { type: 'built'; pad: number; kind: string }
    | { type: 'denied'; reason: DeniedReason; need?: number }
    | { type: 'sold'; pad: number; kind: string; refund: number }
    | { type: 'ordered'; pad: number; job: Job; unit: number; cost: number }
    | { type: 'waveStarted'; wave: number; count: number; auto: boolean }
    | { type: 'shot'; pad: number; kind: string; enemy: number; from: Point; to: Point; killed: boolean }
    | { type: 'killed'; id: number; kind: string; reward: number; at: Point }
    | { type: 'volley'; unit: number; enemy: number; from: Point; to: Point; melee: boolean }
    | { type: 'thrown'; enemy: number; unit?: number; melee?: boolean; from: Point; to: Point; target: 'unit' | 'tower' }
    | { type: 'fired'; pad: number; kind: string; unit: number; from: Point; to: Point; killed: boolean }
    | { type: 'smashed'; pad: number; enemy: number }
    | { type: 'captured'; pad: number; kind: string }
    | { type: 'destroyed'; pad: number; kind: string }
    | { type: 'unitLost'; unit: number; kind: Unit['kind']; job: Job; pad: number; at: Point }
    | { type: 'recalled'; unit: number; job: Job; pad: number }
    | { type: 'reinforced'; pad: number; retaken: boolean }
    | { type: 'repaired'; pad: number }
    | { type: 'upgraded'; pad: number; level: number }
    | { type: 'duel'; source: string; target: string; from: Point; to: Point; magic: boolean }
    | { type: 'gateHit'; id: number; from: Point; to: Point }
    | { type: 'leaked'; id: number }
    | { type: 'waveCleared'; wave: number }
    | { type: 'won'; base: number }
    | { type: 'lost' };

export type TowerDefenseEvent =
    | { type: 'PROJECT_REACH'; project: (point: Point) => Point }
    | { type: 'SELECT'; kind: string | null }
    | { type: 'CANCEL' }
    | { type: 'BUILD'; pad: number }
    | { type: 'FACILITY'; pad: number; kind: string }
    | { type: 'SELL'; pad: number }
    | { type: 'ORDER'; pad: number; job: Job }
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
