import { type Subscription } from 'rxjs';
import type { FieldBody, PhysicsField, SignalMap } from '../../components';
import type { AnyGameLogic } from '../base/ScreenGame';
import { PuzzleGame, type PuzzleConfig, type PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import type { Body, StepEvents, World } from './World';

/** How a body looks on the field (everything but where it is and its shape, which come from the body). */
export type BodyLook = Omit<FieldBody, 'id' | 'shape' | 'x' | 'y' | 'angle'>;

/** A frame longer than this counts as this long (a hidden tab, a slow phone), s. */
const MAX_FRAME = 0.05;
/** At a table of the server the world moves in frames of this length, s (`cue-kit/online`, `curling/sheet`). */
const TABLE_FRAME = 1 / 60;
const MAX_LATE = 0.25;

/**
 * What every game with physics shares, on top of the puzzle screen (title, counters, menu, levels,
 * banner): a physics `World` stepped every animation frame, and its bodies shown on the game's
 * `PhysicsField` – a body shown with `show()` follows its body in the world every frame; `forget()`
 * takes it out of both. A game builds its world, reacts to each step (`afterStep`: contacts, sensors,
 * bodies at rest) and starts / stops the loop. The rules stay in the game's XState logic.
 */
export abstract class PhysicsGame<C extends PuzzleConfig, Cmd extends SignalMap & { restart: void }, Out extends SignalMap, Parts extends PuzzleScreen = PuzzleScreen, Logic extends AnyGameLogic = AnyGameLogic> extends PuzzleGame<C, Cmd, Out, Parts, Logic> {
    protected world!: World;
    private readonly shown = new Set<Body>();
    private loop: Subscription | null = null;
    /** Time not played yet (at a table of the server). */
    private late = 0;

    /** The field the bodies are shown on. */
    protected abstract get field(): PhysicsField;

    /** Runs the world every animation frame. */
    protected startLoop(): void {
        this.loop?.unsubscribe();
        let last: number | null = null;
        this.loop = this.sceneFrames().subscribe(({ timestamp }) => {
            const dt = last === null ? 0 : Math.min(MAX_FRAME, Math.max(0, (timestamp - last) / 1000));
            last = timestamp;
            this.frame(dt);
        });
    }

    protected stopLoop(): void {
        this.loop?.unsubscribe();
        this.loop = null;
    }

    /** One frame: step the world, let the game react, move the shown bodies. */
    protected frame(dt: number): void {
        if (this.onlineTable) {
            // the same frames as on the server and on the other screen, whatever the display
            this.late = Math.min(this.late + dt, MAX_LATE);
            for (; this.late >= TABLE_FRAME; this.late -= TABLE_FRAME) this.advance(TABLE_FRAME);
        } else this.advance(dt);
        this.syncPoses();
    }

    /** Moves the world on by `dt`, then the game's own rules look at it. */
    protected advance(dt: number): void {
        const events = this.onlineTable ? this.world.run(Math.round(this.world.hz * dt)) : this.world.step(dt);
        this.afterStep(events, dt);
    }

    /** What the game does after each frame's steps (contacts that began, sensors, rest). */
    protected afterStep(events: StepEvents, dt: number): void {
        void events;
        void dt;
    }

    /** Shows a body of the world on the field (it follows the body from now on). */
    protected show(body: Body, look: BodyLook = {}): Body {
        this.shown.add(body);
        this.field.commands.emit('addBody', { ...look, id: body.id, shape: body.shape, x: body.x, y: body.y, angle: body.angle });
        return body;
    }

    /** Shows it again with another look (or a new shape). */
    protected restyle(body: Body, look: BodyLook): void {
        if (this.shown.has(body)) this.field.commands.emit('addBody', { ...look, id: body.id, shape: body.shape, x: body.x, y: body.y, angle: body.angle });
    }

    /** Takes a body out of the world and off the field. */
    protected forget(body: Body): void {
        this.world.remove(body);
        this.shown.delete(body);
        this.field.commands.emit('removeBody', body.id);
    }

    /** Empties the world and the field. */
    protected clearWorld(): void {
        for (const body of this.shown) this.field.commands.emit('removeBody', body.id);
        this.shown.clear();
        this.world?.clear();
    }

    protected override teardown(): void {
        this.stopLoop();
        super.teardown();
    }

    private syncPoses(): void {
        const poses = [];
        for (const body of this.shown) if (body.kind !== 'static') poses.push({ id: body.id, x: body.x, y: body.y, angle: body.angle });
        if (poses.length) this.field.commands.emit('moveBodies', poses);
    }
}
