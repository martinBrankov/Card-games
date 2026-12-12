export interface ColouringContext {
    level: string;
    /** The order of this age's pictures (indices in PICTURES) and where we are in it. */
    deck: number[];
    at: number;
    picture: number;
    /** Each area's paint (an index in PALETTE) or null (not coloured yet). */
    colours: (number | null)[];
    /** The paint in the brush. */
    selected: number;
    /** Paints that differ from the sample (only when colouring like a sample). */
    mistakes: number;
    /** What each paint covered, to take it back. */
    history: { area: number; before: number | null }[];
    wins: number;
    seed: number;
    done: boolean;
}

export type ColouringEvent = { type: 'PICK'; colour: number } | { type: 'PAINT'; area: number } | { type: 'UNDO' } | { type: 'SKIP' } | { type: 'NEXT' } | { type: 'NEW_GAME'; level: string };

export type ColouringEmitted =
    | { type: 'started'; level: string; picture: number; sample: boolean }
    | { type: 'picked'; colour: number }
    | { type: 'painted'; area: number; colour: number | null; wrong: boolean }
    | { type: 'done'; stars: number };

export type ColouringPhase = 'playing' | 'done';
