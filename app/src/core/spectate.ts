import { Button } from '../elements';
import { ActionBar, Modal, PowerMeter, RadioGroup, SpinPicker, Stepper } from '../components';

/** The online games with a server of their own that has no links for watching. */
const NOT_WATCHED = new Set(['associations', 'flight']);
/** A dialog of the game (a score, the end of a hand) is read this long: nobody presses its buttons. */
const READ_MS = 5_000;
/** What the player plays with. */
const CONTROLS = [Button, ActionBar, Stepper, SpinPicker, PowerMeter, RadioGroup];

export const canBeWatched = (game: { id: string; online?: number } | null | undefined): boolean => Boolean(game?.online) && !NOT_WATCHED.has(game!.id);

/** For somebody who only watches: the parts of the game without the player's controls, and dialogs that go away alone. */
export function withoutControls(part: object): void {
    if (CONTROLS.some((type) => part instanceof type)) (part as Button).renderable = false;
    if (!(part instanceof Modal)) return;
    setTimeout(() => !part.destroyed && part.commands.emit('close', 'seen'), READ_MS);
}
