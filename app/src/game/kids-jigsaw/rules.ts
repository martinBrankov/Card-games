/**
 * Rules of „Пъзел от 4–9 парчета“ (a jigsaw for small children): a bright picture cut into 2 × 2 or 3 × 3 pieces
 * with tabs (the cut of Пъзел с парчета). The child drags each piece into the frame; on its own place it stays.
 * The small ones get 4 pieces and the faint picture in the frame, the middle ones 9 with it, the big ones 9 without
 * it. A picture done gives „Браво!“, stars (fewer for pieces put on a wrong place) and the next picture.
 */
export { edgesFit, makeEdges, type Edges } from '../jigsaw/rules';

export interface Level {
    /** Pieces across and down. */
    size: number;
    /** The faint picture in the frame. */
    ghost: boolean;
}

export const LEVELS: Record<string, Level> = {
    easy: { size: 2, ghost: true },
    medium: { size: 3, ghost: true },
    hard: { size: 3, ghost: false },
};

/** The pictures (roles `kidsJigsawPicture1` …), in turn. */
export const PICTURES = 6;
export const pictureRole = (index: number): string => `kidsJigsawPicture${(index % PICTURES) + 1}`;

/** Stars of a picture: three for at most two pieces put on a wrong place, two for at most five, else one. */
export const starsFor = (misses: number): number => (misses <= 2 ? 3 : misses <= 5 ? 2 : 1);

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}
