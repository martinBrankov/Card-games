/**
 * What a pure rule gives back (`moves.ts`): the new data of the game and what to announce. The machine decides when
 * it happens and puts it into effect with `commit`.
 */
export interface StepOf<Context, Emitted> {
    context: Context;
    events: readonly Emitted[];
}

/** The part of XState's `enqueue` (in `enqueueActions`) a step needs. */
export interface Enqueue<Context, Emitted> {
    assign(assigner: () => Context): void;
    emit(event: Emitted): void;
}

/**
 * Puts a step into effect: its data, then its announcements, in order. Null = a rule refused, nothing changes.
 * The data goes in as a function: as an object XState would call the functions in it (a shuffle, a random number).
 */
export function commit<Context, Emitted>(enqueue: Enqueue<NoInfer<Context>, NoInfer<Emitted>>, step: StepOf<Context, Emitted> | null): void {
    if (!step) return;
    enqueue.assign(() => step.context);
    for (const event of step.events) enqueue.emit(event);
}
