/**
 * Which presses end one round of a game and begin the next: the natural breaks at which Google may show an ad
 * (`App.wireAds`). The buttons have the same ids in all games, so no game has to know about ads.
 */

/** Values of a dialog's buttons: „Нова игра“, „Отначало“, „Напред“, the next stage of a run. */
const DIALOG = new Set(['new', 'restart', 'next', 'continue']);
/** … and a level chosen in the menu: `level:3`. */
const DIALOG_LEVEL = 'level:';
/** Ids of buttons on the scene: the next level / hand / round, a new game. Not „Отново“ (RETRY): it is pressed in the middle of a try. */
const BUTTONS = new Set(['NEXT', 'NEXT_HAND', 'NEXT_ROUND', 'NEXT_GAME', 'NEW', 'NEW_GAME', 'NEW_MATCH', 'AGAIN']);
/** Games whose NEXT goes on within the same game: the next arrows or darts, the next word. */
const NEXT_WITHIN_GAME = new Set(['archery', 'darts', 'crossword']);

/** A dialog closed with `value`. */
export function dialogBreak(value: string): boolean {
    return DIALOG.has(value) || value.startsWith(DIALOG_LEVEL);
}

/** The `action` output of a part of the scene: a button's id, or `{ type: 'next' }` of a scene that draws its own buttons. */
export function actionBreak(gameId: string, action: unknown): boolean {
    if (typeof action === 'string') return BUTTONS.has(action) && !(action === 'NEXT' && NEXT_WITHIN_GAME.has(gameId));
    return typeof action === 'object' && action !== null && (action as { type?: unknown }).type === 'next';
}

/** The page plays at a server with other people (`?server=wss://…`), who would wait for the ad. */
export function atServer(search: string): boolean {
    return /^wss?:/i.test(new URLSearchParams(search).get('server') ?? '');
}
