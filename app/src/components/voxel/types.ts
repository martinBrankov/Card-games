/**
 * What `VoxelView` shows: a world of blocks (a grid of block ids), the player, the cells the buttons act on and a
 * goal block, plus the numbers of the HUD. The game builds one `VoxelFrame` per state; the view knows nothing of its
 * rules.
 */

export interface VoxelSize {
    w: number;
    h: number;
    d: number;
}

export interface VoxelCell {
    x: number;
    y: number;
    z: number;
}

/** The look of one block id: tiles of the atlas (index = row × columns + column) and a colour without the atlas. */
export interface VoxelBlockLook {
    top: number;
    side: number;
    bottom: number;
    color: number;
}

/** The atlas of block pictures (a grid of square tiles) and the look of every block id (0 is air). */
export interface VoxelPalette {
    columns: number;
    rows: number;
    blocks: Record<number, VoxelBlockLook>;
}

/** The player's figure: feet position, facing, stride phase, how far into a swing of the arm (0 = none). */
export interface VoxelFigure extends VoxelCell {
    yaw: number;
    walk: number;
    swing: number;
}

export interface VoxelResult {
    title: string;
    lines: string[];
    stars: number;
}

export interface VoxelHud {
    crystals: number;
    goal: number;
    blocks: number;
    /** Share of the daylight that has passed (0 morning … 1 sunset). */
    day: number;
    notice: string | null;
    result: VoxelResult | null;
}

export interface VoxelFrame {
    size: VoxelSize;
    grid: Uint8Array;
    player: VoxelFigure;
    /** Camera direction (radians; forward is (sin, −cos)). */
    view: number;
    dig: VoxelCell | null;
    /** Digging progress of `dig` (0…1). */
    digProgress: number;
    place: VoxelCell | null;
    goal: VoxelCell;
    goalLit: boolean;
    hud: VoxelHud;
}

/** The controls of one frame: stick relative to the camera (−1…1), camera turn (radians), buttons held. */
export interface VoxelInput {
    forward: number;
    side: number;
    turn: number;
    dig: boolean;
    place: boolean;
}
