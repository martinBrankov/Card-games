export interface Fish {
    id: number;
    kind: number;
    x: number;
    y: number;
    /** −1 swims left, 1 right. */
    dir: number;
    /** Its depth line and a phase for the gentle wobble. */
    baseY: number;
    phase: number;
    /** Seconds it keeps away from hooks (after a scare or a miss). */
    shy: number;
}

export type HookState = 'none' | 'sinking' | 'waiting' | 'hooked';

export interface Fight {
    fish: number;
    /** Line out from the tip, px; the tension (0–1). */
    line: number;
    tension: number;
    /** The fish pulls now, for so many more seconds; seconds till its next pull. */
    pulling: number;
    rest: number;
    slack: number;
    /** Seconds of the fight (the fish tires). */
    time: number;
}

export interface FishingContext {
    level: string;
    time: number;
    fish: Fish[];
    nextId: number;
    hook: { x: number; y: number; target: number; state: HookState };
    /** A fish at the hook: nibbling, then biting (the window to strike). */
    bite: { fish: number; nibble: number; window: number } | null;
    fight: Fight | null;
    score: number;
    caught: number[];
    seed: number;
    over: boolean;
}

export type FishingEvent =
    | { type: 'CAST'; x: number; y: number }
    | { type: 'STRIKE' }
    | { type: 'TICK'; dt: number; holding: boolean }
    | { type: 'NEW_GAME'; level: string };

export type FishingEmitted =
    | { type: 'started'; level: string }
    | { type: 'cast' }
    | { type: 'nibble' }
    | { type: 'bite' }
    | { type: 'hooked'; kind: number }
    | { type: 'missed'; early: boolean }
    | { type: 'caught'; kind: number; points: number }
    | { type: 'lost'; kind: number; snapped: boolean }
    | { type: 'over'; score: number; caught: number[] };

export type FishingPhase = 'playing' | 'over';
