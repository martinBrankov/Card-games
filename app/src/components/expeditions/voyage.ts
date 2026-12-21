/** World coordinates shared by the sea shader, landings and collision detection. */
export const islands = [
    [5, -29, 7.8],
    [-31, -58, 9],
    [-64, -20, 8.5],
    [-29, 19, 9],
    [24, -47, 13],
    [25, 4, 10],
    [-40, -6, 6],
    [-71, -69, 14],
    [-90, 15, 16],
    [1, 51, 13],
    [64, -1, 18],
    [18, -88, 15],
    [-56, 49, 12],
    [-59, -102, 11],
    [-92, -39, 8],
    [-18, -106, 12],
];
export const beaches = [
    [0, -24],
    [-27, -51],
    [-57, -23],
    [-31, 11],
];
export const voyageLimit = 101;
export const dockingRange = 6;
export type VoyageText = {
    title: string;
    hint: string;
    back: string;
    failure: string;
    goal: string;
    course: string;
    drop: string;
    raise: string;
    anchored: string;
    collected: string;
};
