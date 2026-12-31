/** The squares inside the wooden board of Шах and Шашки (board@2x.webp, 1254 px), as parts of the picture. */
const PICTURE = 1254;
const part = (px: number) => px / PICTURE;

export const BOARD_INNER = { x: part(74), y: part(71), size: part(1108) };

/** The painted squares are not quite even: the nine lines each way, measured from the pixels. */
export const BOARD_LINES = {
    x: [76, 218, 356, 493, 632, 771, 909, 1049, 1183].map(part),
    y: [73, 217, 355, 492, 628, 765, 900, 1037, 1174].map(part),
};
