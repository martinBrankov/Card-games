/**
 * Rules and flight of „Тенис на маса“ (seen from above): the table, the net, the ball's height (it flies in an arc
 * and bounces on the table), where a hit sends it, and the score – a game to 11, two points clear, the serve
 * changing every two points (every point from 10 : 10). All in field px.
 */

export const FIELD = { width: 360, height: 540 };
export const TABLE = { left: 40, right: 320, top: 50, bottom: 490 };
export const NET_Y = (TABLE.top + TABLE.bottom) / 2;
export const NET_HEIGHT = 16;
export const BALL_R = 6;
export const PADDLE_R = 24;
/** The paddle reaches a ball this close (centre to centre), px, below this height. */
export const REACH = PADDLE_R + BALL_R + 4;
export const REACH_HEIGHT = 85;
/** The fall of the ball, px/s²; the bounce keeps this share of its speed up. */
export const GRAVITY = 900;
export const BOUNCE = 0.65;
/** Where each side's paddle may go. */
export const ZONES = { player: { top: NET_Y + 30, bottom: FIELD.height - 6 }, bot: { top: 6, bottom: NET_Y - 30 } };
export const POINTS_TO_WIN = 11;

export type Side = 'player' | 'bot';
export const other = (side: Side): Side => (side === 'player' ? 'bot' : 'player');

export interface Level {
    /** The opponent's top speed, px/s, the miss of his aim, px, and his flight time, s. */
    botSpeed: number;
    botError: number;
    botFlight: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { botSpeed: 230, botError: 70, botFlight: 1.05 },
    medium: { botSpeed: 320, botError: 45, botFlight: 0.9 },
    hard: { botSpeed: 430, botError: 28, botFlight: 0.75 },
};

export interface Ball {
    x: number;
    y: number;
    /** Height above the table. */
    z: number;
    vx: number;
    vy: number;
    vz: number;
}

/** The side of the table a point is on (by the net). */
export const sideOf = (y: number): Side => (y < NET_Y ? 'bot' : 'player');
export const onTable = (x: number, y: number): boolean => x >= TABLE.left && x <= TABLE.right && y >= TABLE.top && y <= TABLE.bottom;

/** A flight from the ball's place to land at (tx, ty) after `time` s, high enough over the net. */
export function flight(from: { x: number; y: number; z: number }, tx: number, ty: number, time: number): Ball {
    const vx = (tx - from.x) / time;
    const vy = (ty - from.y) / time;
    let vz = (GRAVITY * time * time) / 2 / time - from.z / time;
    // over the net: at the moment it crosses, it must be higher than the net (plus the ball)
    const tNet = Math.abs(vy) > 1e-6 ? (NET_Y - from.y) / vy : -1;
    if (tNet > 0 && tNet < time) {
        const zNet = from.z + vz * tNet - (GRAVITY * tNet * tNet) / 2;
        if (zNet < NET_HEIGHT + BALL_R + 4) vz += (NET_HEIGHT + BALL_R + 4 - zNet) / tNet;
    }
    return { x: from.x, y: from.y, z: from.z, vx, vy, vz };
}

/** Who serves after `points` points have been played (the first server `first`). */
export function serverAfter(points: number, first: Side, score: [number, number]): Side {
    const deuce = score[0] >= POINTS_TO_WIN - 1 && score[1] >= POINTS_TO_WIN - 1;
    const turns = deuce ? points - 2 * (POINTS_TO_WIN - 1) + (POINTS_TO_WIN - 1) : Math.floor(points / 2);
    return turns % 2 === 0 ? first : other(first);
}

/** The game's winner, if any: 11 points and two clear. */
export function winnerOf(score: [number, number]): Side | null {
    const [p, b] = score;
    if (p >= POINTS_TO_WIN && p - b >= 2) return 'player';
    if (b >= POINTS_TO_WIN && b - p >= 2) return 'bot';
    return null;
}

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

/** Where the player's hit lands: the place on the paddle aims across, the paddle's move adds to it and sends it deep. */
export function playerTarget(ball: { x: number }, paddle: { x: number; vx: number; vy: number }): { x: number; y: number } {
    const off = Math.max(-1, Math.min(1, (ball.x - paddle.x) / REACH));
    const centre = (TABLE.left + TABLE.right) / 2;
    const x = centre + off * 150 + paddle.vx * 0.1;
    const deep = Math.max(0, Math.min(1, -paddle.vy / 900));
    const y = NET_Y - 70 - deep * 120;
    return { x, y };
}

/** The flight time of the player's hit: quicker as the rally goes on. */
export const playerFlight = (rally: number): number => Math.max(0.55, 1.0 - rally * 0.025);
