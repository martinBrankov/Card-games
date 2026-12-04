import type { Pair, RoomView } from './engine';

/** What the client machine remembers: the last view from the session and the local, unconfirmed choice. */
export interface AssociationsContext {
    view: RoomView | null;
    /** Card keys chosen for hint 1 and hint 2 (0, 1 or 2 entries). */
    picks: string[];
    /** The leader's hint texts as typed. */
    hints: [string, string];
    link: 'connecting' | 'open' | 'reconnecting' | 'lost';
    /** Why the seat was lost (shown with a way back to the lobby). */
    lostReason: string | null;
}

export type AssociationsEvent =
    | { type: 'VIEW'; view: RoomView }
    | { type: 'PICK'; key: string }
    | { type: 'HINT_TEXT'; index: 0 | 1; text: string }
    | { type: 'LINK'; link: AssociationsContext['link'] }
    | { type: 'LOST'; reason: string }
    | { type: 'RESET' };

/** Phases of the screen: `entry` before a room, `lost` after the seat was lost, otherwise the room phase. */
export type AssociationsPhase = 'entry' | 'lost' | 'lobby' | 'hints' | 'guess' | 'reveal' | 'final';

export type { Pair };
